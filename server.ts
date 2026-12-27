import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  ALLOWED_INVOICE_MIMES,
  MAX_INVOICE_FILE_BYTES,
  estimateBase64Bytes,
  sanitizeExtractedInvoice,
} from './src/utils/invoiceImport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

const INVOICE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    supplierName: {
      type: 'string',
      description: 'Supplier, warehouse, or pharmaceutical distributor name if visible',
    },
    invoiceNumber: {
      type: 'string',
      description: 'Invoice number or reference ID if visible',
    },
    invoiceDate: {
      type: 'string',
      description: 'Invoice date normalized to YYYY-MM-DD if visible, otherwise empty string',
    },
    currency: {
      type: 'string',
      enum: ['SYP', 'USD'],
      description: 'Invoice currency: SYP for Syrian Pounds (ل.س) or USD for US Dollars ($)',
    },
    totalAmount: {
      type: 'number',
      description: 'Grand total printed on the invoice as a plain number',
    },
    paidAmount: {
      type: 'number',
      description: 'Paid amount if explicitly shown on the invoice, otherwise 0',
    },
    notes: {
      type: 'string',
      description: 'Short relevant note such as payment terms or warehouse details',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tradeName: { type: 'string', description: 'Medicine trade name as shown (Arabic or English)' },
          activeIngredient: { type: 'string', description: 'Active ingredient/generic name if visible' },
          company: { type: 'string', description: 'Manufacturer/pharmaceutical company if visible' },
          barcode: { type: 'string', description: 'Barcode/SKU if visible' },
          quantity: { type: 'number', description: 'Quantity purchased (positive integer)' },
          unitCost: { type: 'number', description: 'Unit purchase cost/price per box as a plain number' },
          suggestedPrice: { type: 'number', description: 'Retail/public price if listed on invoice, otherwise 0' },
          expiryDate: { type: 'string', description: 'Expiry date normalized to YYYY-MM-DD or YYYY-MM if visible' },
          batchNumber: { type: 'string', description: 'Batch/lot number if visible' },
        },
        required: ['tradeName', 'quantity', 'unitCost'],
      },
    },
  },
  required: ['supplierName', 'invoiceNumber', 'currency', 'totalAmount', 'items'],
};

const EXTRACT_PROMPT = [
  'Extract all purchase invoice header fields and every medicine line item from this Syrian pharmacy supplier invoice (PDF or photo).',
  'The invoice may be in Arabic, English, or mixed Arabic/English.',
  'Read quantities, unit costs, retail prices (سعر المبيع / العموم), expiry dates (الصلاحية), batch numbers (التشغيلة), barcodes, and supplier name carefully.',
  'Ignore footer signatures, blank rows, and totals inside the items array.',
  'Use plain numeric values (no currency symbols or thousands separators). Detect whether amounts are in SYP (ل.س / SYP) or USD ($ / USD).',
  'If a field is not visible in the document, return an empty string for text or 0 for numbers. Never invent items.',
].join('\n');

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_INVOICE_MIMES);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/import-invoice', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'خدمة استيراد الفواتير غير مفعّلة حالياً (مفتاح الذكاء غير مضبوط على الخادم).',
          errorEn: 'Invoice import service is unavailable (server API key is not configured).',
        });
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

      if (!ALLOWED_MIME_SET.has(mimeType)) {
        return res.status(400).json({
          error: 'صيغة الملف غير مدعومة. يُسمح فقط بـ PDF أو JPG أو PNG أو WebP.',
          errorEn: 'Unsupported file format. Only PDF, JPG, PNG, or WebP files are allowed.',
        });
      }

      // Strip optional data URL prefix if ever sent
      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
        return res.status(400).json({
          error: 'محتوى الملف غير صالح أو فارغ.',
          errorEn: 'File payload is empty or invalid.',
        });
      }

      const byteSize = estimateBase64Bytes(cleanBase64);
      if (byteSize === 0 || byteSize > MAX_INVOICE_FILE_BYTES) {
        return res.status(413).json({
          error: 'حجم الملف يتجاوز الحد الأقصى المسموح (10 ميغابايت).',
          errorEn: 'File exceeds the maximum allowed size of 10 MB.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const isPdf = mimeType === 'application/pdf';
      const mediaPart = isPdf
        ? { type: 'document' as const, mime_type: 'application/pdf', data: cleanBase64 }
        : { type: 'image' as const, mime_type: mimeType, data: cleanBase64 };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        input: [
          mediaPart,
          { type: 'text' as const, text: EXTRACT_PROMPT },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: INVOICE_JSON_SCHEMA,
        },
      });

      const rawText = interaction.output_text || '';
      if (!rawText.trim()) {
        return res.status(502).json({
          error: 'لم يتمكن النظام من قراءة محتوى الفاتورة. تأكد من وضوح الصورة أو الملف.',
          errorEn: 'Could not read invoice content. Please upload a clearer image or PDF.',
        });
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'تعذر تحليل البيانات المستخرجة من الفاتورة. حاول بصورة أوضح.',
          errorEn: 'Could not parse extracted invoice data. Please try a clearer file.',
        });
      }

      const invoice = sanitizeExtractedInvoice(parsed);
      return res.json({ invoice });
    } catch (err) {
      console.error('[/api/import-invoice] error:', err instanceof Error ? err.message : err);
      return res.status(500).json({
        error: 'حدث خطأ أثناء تحليل الفاتورة. حاول مرة أخرى.',
        errorEn: 'An error occurred while analyzing the invoice. Please try again.',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Saydaliyati server listening on http://${HOST}:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
