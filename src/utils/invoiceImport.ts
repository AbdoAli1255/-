import type { CurrencyCode, Medicine } from '../types/pharmacy.ts';

export interface ExtractedInvoiceItem {
  tradeName: string;
  activeIngredient?: string;
  company?: string;
  barcode?: string;
  quantity: number;
  unitCost: number;
  suggestedPrice?: number;
  expiryDate?: string;
  batchNumber?: string;
}

export interface ExtractedInvoice {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: CurrencyCode;
  totalAmount: number;
  paidAmount: number;
  notes: string;
  items: ExtractedInvoiceItem[];
}

export interface ImportInvoiceConfirmItem {
  include: boolean;
  medicineId: string | null; // null => create new medicine
  tradeName: string;
  activeIngredient: string;
  company: string;
  barcode: string;
  quantity: number;
  unitCostSyp: number;
  suggestedPriceSyp: number;
  expiryDate: string;
}

export interface ImportInvoiceConfirmPayload {
  supplierId: string | null; // null => create new supplier
  supplierName: string;
  invoiceNumber: string;
  paidSyp: number;
  notes: string;
  items: ImportInvoiceConfirmItem[];
}

export const ALLOWED_INVOICE_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_INVOICE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function cleanNum(val: unknown, fallback = 0, maxVal = 1_000_000_000): number {
  const n = typeof val === 'number' ? val : Number(String(val ?? '').replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(n, maxVal);
}

function cleanIsoDate(val: unknown, fallback = ''): string {
  const s = cleanStr(val, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-28`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const my = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (my) {
    const [, m, y] = my;
    return `${y}-${m.padStart(2, '0')}-28`;
  }
  return fallback;
}

export function sanitizeExtractedInvoice(raw: unknown): ExtractedInvoice {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const today = new Date().toISOString().slice(0, 10);
  const rawCurrency = cleanStr(obj.currency, 8).toUpperCase();
  const currency: CurrencyCode = rawCurrency === 'USD' || rawCurrency === '$' ? 'USD' : 'SYP';

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: ExtractedInvoiceItem[] = rawItems
    .slice(0, 120)
    .map((entry): ExtractedInvoiceItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Record<string, unknown>;
      const tradeName = cleanStr(e.tradeName, 140);
      if (!tradeName) return null;
      const quantity = Math.max(1, Math.round(cleanNum(e.quantity, 1, 100_000)));
      const unitCost = Math.round(cleanNum(e.unitCost, 0, 500_000_000) * 100) / 100;
      const suggestedRaw = cleanNum(e.suggestedPrice, 0, 500_000_000);
      const barcode = cleanStr(e.barcode, 40).replace(/\s+/g, '');
      return {
        tradeName,
        activeIngredient: cleanStr(e.activeIngredient, 140) || undefined,
        company: cleanStr(e.company, 100) || undefined,
        barcode: /^[A-Za-z0-9\-]{4,40}$/.test(barcode) ? barcode : undefined,
        quantity,
        unitCost,
        suggestedPrice: suggestedRaw > 0 ? Math.round(suggestedRaw * 100) / 100 : undefined,
        expiryDate: cleanIsoDate(e.expiryDate, '') || undefined,
        batchNumber: cleanStr(e.batchNumber, 40) || undefined,
      };
    })
    .filter((x): x is ExtractedInvoiceItem => x !== null);

  const computedTotal = items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  const rawTotal = cleanNum(obj.totalAmount, 0, 5_000_000_000);
  const totalAmount = rawTotal > 0 ? Math.round(rawTotal * 100) / 100 : Math.round(computedTotal * 100) / 100;
  const paidAmount = Math.round(cleanNum(obj.paidAmount, 0, Math.max(totalAmount, 5_000_000_000)) * 100) / 100;

  return {
    supplierName: cleanStr(obj.supplierName, 140),
    invoiceNumber: cleanStr(obj.invoiceNumber, 60),
    invoiceDate: cleanIsoDate(obj.invoiceDate, today),
    currency,
    totalAmount,
    paidAmount,
    notes: cleanStr(obj.notes, 300),
    items,
  };
}

function normalizeMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();
}

export function matchExtractedItemToMedicine(
  item: Pick<ExtractedInvoiceItem, 'tradeName' | 'barcode'>,
  medicines: Medicine[]
): Medicine | null {
  if (item.barcode) {
    const cleanCode = item.barcode.trim().toLowerCase();
    const byBarcode = medicines.find((m) => m.barcode && m.barcode.trim().toLowerCase() === cleanCode);
    if (byBarcode) return byBarcode;
  }

  const target = normalizeMatchText(item.tradeName);
  if (!target || target.length < 3) return null;

  // Exact normalized match on Arabic or English name
  const exact = medicines.find(
    (m) =>
      normalizeMatchText(m.tradeNameAr) === target ||
      (m.tradeNameEn && normalizeMatchText(m.tradeNameEn) === target)
  );
  if (exact) return exact;

  // Prefix / contains match when sufficiently specific
  if (target.length >= 5) {
    const partial = medicines.find((m) => {
      const ar = normalizeMatchText(m.tradeNameAr);
      const en = m.tradeNameEn ? normalizeMatchText(m.tradeNameEn) : '';
      return (
        (ar.length >= 5 && (ar.includes(target) || target.includes(ar))) ||
        (en.length >= 5 && (en.includes(target) || target.includes(en)))
      );
    });
    if (partial) return partial;
  }

  return null;
}

export function estimateBase64Bytes(base64: string): number {
  const cleaned = base64.replace(/\s+/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}
