import * as XLSX from 'xlsx';
import type { Medicine } from '../types/pharmacy.ts';

export type ExcelMedicineField =
  | 'tradeNameAr'
  | 'tradeNameEn'
  | 'activeIngredient'
  | 'company'
  | 'category'
  | 'dosageForm'
  | 'barcode'
  | 'costSyp'
  | 'priceSyp'
  | 'stock'
  | 'minStock'
  | 'expiryDate'
  | 'batchNumber';

export type ExcelColumnMapping = Record<ExcelMedicineField, string>;

export type ExcelImportMode = 'add_stock' | 'replace_stock' | 'new_only';

export interface ParsedExcelSheet {
  sheetName: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
  mapping: ExcelColumnMapping;
}

export interface PreparedExcelMedicineRow {
  tradeNameAr: string;
  tradeNameEn: string;
  activeIngredient: string;
  company: string;
  category: string;
  dosageForm: string;
  barcode: string;
  costSyp: number;
  priceSyp: number;
  stock: number;
  minStock: number;
  expiryDate: string;
  batchNumber: string;
  matchedMedicineId: string | null;
}

export const EXCEL_FIELD_LABELS: Record<ExcelMedicineField, { ar: string; en: string; required?: boolean }> = {
  tradeNameAr: { ar: 'الاسم التجاري (عربي)', en: 'Trade Name (Arabic)', required: true },
  tradeNameEn: { ar: 'الاسم التجاري (إنجليزي)', en: 'Trade Name (English)' },
  activeIngredient: { ar: 'المادة الفعالة', en: 'Active Ingredient' },
  company: { ar: 'الشركة الصانعة', en: 'Company / Manufacturer' },
  category: { ar: 'التصنيف', en: 'Category' },
  dosageForm: { ar: 'الشكل الصيدلاني', en: 'Dosage Form' },
  barcode: { ar: 'الباركود', en: 'Barcode / SKU' },
  costSyp: { ar: 'سعر التكلفة', en: 'Cost Price' },
  priceSyp: { ar: 'سعر المبيع', en: 'Retail Price' },
  stock: { ar: 'الكمية', en: 'Quantity / Stock' },
  minStock: { ar: 'الحد الأدنى للتنبيه', en: 'Min Stock Alert' },
  expiryDate: { ar: 'تاريخ الصلاحية', en: 'Expiry Date' },
  batchNumber: { ar: 'رقم التشغيلة', en: 'Batch Number' },
};

const HEADER_ALIASES: Record<ExcelMedicineField, string[]> = {
  tradeNameAr: [
    'الاسم التجاري',
    'الاسم بالعربية',
    'اسم الدواء',
    'الدواء',
    'الصنف',
    'اسم الصنف',
    'tradenamear',
    'trade name ar',
    'trade name',
    'medicine',
    'medicine name',
    'item name',
    'drug name',
    'name ar',
    'name',
  ],
  tradeNameEn: [
    'الاسم بالانجليزية',
    'الاسم الانجليزي',
    'الاسم بالإنجليزية',
    'tradenameen',
    'trade name en',
    'english name',
    'name en',
  ],
  activeIngredient: [
    'المادة الفعالة',
    'التركيب',
    'العلمي',
    'الاسم العلمي',
    'activeingredient',
    'active ingredient',
    'generic',
    'generic name',
    'composition',
  ],
  company: [
    'الشركة',
    'الشركة الصانعة',
    'الشركة المصنعة',
    'المعمل',
    'company',
    'manufacturer',
    'brand',
    'supplier',
  ],
  category: ['التصنيف', 'الفئة', 'المجموعة', 'category', 'group', 'class'],
  dosageForm: [
    'الشكل',
    'الشكل الصيدلاني',
    'العبوة',
    'العيار',
    'dosageform',
    'dosage form',
    'form',
    'pack',
  ],
  barcode: ['الباركود', 'باركود', 'الرمز', 'الكود', 'barcode', 'ean', 'ean13', 'sku', 'code'],
  costSyp: [
    'التكلفة',
    'سعر التكلفة',
    'الكلفة',
    'سعر الشراء',
    'كلفة الوحدة',
    'costsyp',
    'cost',
    'unit cost',
    'buy price',
    'purchase price',
    'net price',
  ],
  priceSyp: [
    'السعر',
    'سعر المبيع',
    'سعر البيع',
    'العموم',
    'سعر العموم',
    'pricesyp',
    'price',
    'retail price',
    'sell price',
    'sale price',
    'public price',
  ],
  stock: ['الكمية', 'الرصيد', 'المخزون', 'العدد', 'stock', 'qty', 'quantity', 'balance', 'count'],
  minStock: ['الحد الادنى', 'الحد الأدنى', 'حد التنبيه', 'minstock', 'min stock', 'reorder'],
  expiryDate: [
    'الصلاحية',
    'تاريخ الصلاحية',
    'تاريخ الانتهاء',
    'انتهاء الصلاحية',
    'expirydate',
    'expiry',
    'expiry date',
    'exp',
    'expiration',
  ],
  batchNumber: ['التشغيلة', 'رقم التشغيلة', 'batchnumber', 'batch', 'lot', 'lot number'],
};

function normHeader(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[_\-\/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectExcelColumnMapping(headers: string[]): ExcelColumnMapping {
  const mapping: ExcelColumnMapping = {
    tradeNameAr: '',
    tradeNameEn: '',
    activeIngredient: '',
    company: '',
    category: '',
    dosageForm: '',
    barcode: '',
    costSyp: '',
    priceSyp: '',
    stock: '',
    minStock: '',
    expiryDate: '',
    batchNumber: '',
  };

  const normalized = headers.map((h) => ({ raw: h, norm: normHeader(h) }));
  const usedHeaders = new Set<string>();

  const fields = Object.keys(HEADER_ALIASES) as ExcelMedicineField[];

  // Pass 1: exact alias matches
  for (const field of fields) {
    const aliases = HEADER_ALIASES[field].map(normHeader);
    const hit = normalized.find((h) => !usedHeaders.has(h.raw) && aliases.includes(h.norm));
    if (hit) {
      mapping[field] = hit.raw;
      usedHeaders.add(hit.raw);
    }
  }

  // Pass 2: partial/contains matches for unmapped fields
  for (const field of fields) {
    if (mapping[field]) continue;
    const aliases = HEADER_ALIASES[field].map(normHeader);
    const hit = normalized.find(
      (h) =>
        !usedHeaders.has(h.raw) &&
        h.norm.length >= 2 &&
        aliases.some((a) => h.norm.includes(a) || a.includes(h.norm))
    );
    if (hit) {
      mapping[field] = hit.raw;
      usedHeaders.add(hit.raw);
    }
  }

  return mapping;
}

export function parseExcelDate(val: unknown, fallback = '2028-06-01'): string {
  if (val === null || val === undefined || val === '') return fallback;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }

  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 90000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}[\/\-]\d{1,2}$/.test(s)) {
    const [y, m] = s.split(/[\/\-]/);
    return `${y}-${m.padStart(2, '0')}-28`;
  }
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

function cleanCellNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val);
  const str = String(val ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/,/g, '')
    .replace(/[^\d.\-]/g, '')
    .trim();
  const n = Number(str);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function cleanCellText(val: unknown, maxLen = 140): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

export function parseExcelWorkbookBuffer(buffer: ArrayBuffer): ParsedExcelSheet {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { sheetName: '', headers: [], rows: [], mapping: detectExcelColumnMapping([]) };
  }
  const sheet = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    return { sheetName, headers: [], rows: [], mapping: detectExcelColumnMapping([]) };
  }

  // Pick first non-empty row with >= 2 cells (or row 0) as headers
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 5); i++) {
    const nonEmpty = (matrix[i] || []).filter((c) => cleanCellText(c) !== '').length;
    if (nonEmpty >= 2) {
      headerRowIdx = i;
      break;
    }
  }

  const rawHeaderRow = matrix[headerRowIdx] || [];
  const headers: string[] = [];
  rawHeaderRow.forEach((cell, idx) => {
    const label = cleanCellText(cell) || `Column ${idx + 1}`;
    headers.push(headers.includes(label) ? `${label} (${idx + 1})` : label);
  });

  const rows: Array<Record<string, unknown>> = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const arr = matrix[r] || [];
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    headers.forEach((h, c) => {
      const v = arr[c];
      if (v !== null && v !== undefined && cleanCellText(v) !== '') hasValue = true;
      obj[h] = v ?? '';
    });
    if (hasValue) rows.push(obj);
  }

  return {
    sheetName,
    headers,
    rows,
    mapping: detectExcelColumnMapping(headers),
  };
}

function normalizeMatchName(s: string): string {
  return normHeader(s);
}

export function buildPreparedExcelRows(
  rows: Array<Record<string, unknown>>,
  mapping: ExcelColumnMapping,
  existingMedicines: Medicine[]
): PreparedExcelMedicineRow[] {
  const defaultExpiry = new Date();
  defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);
  const fallbackExpiry = defaultExpiry.toISOString().slice(0, 10);

  return rows
    .slice(0, 2000)
    .map((row): PreparedExcelMedicineRow | null => {
      const tradeNameAr = mapping.tradeNameAr ? cleanCellText(row[mapping.tradeNameAr], 140) : '';
      const tradeNameEn = mapping.tradeNameEn ? cleanCellText(row[mapping.tradeNameEn], 140) : '';
      const finalNameAr = tradeNameAr || tradeNameEn;
      if (!finalNameAr) return null;

      const barcodeRaw = mapping.barcode ? cleanCellText(row[mapping.barcode], 40).replace(/\s+/g, '') : '';
      const costSyp = Math.round(mapping.costSyp ? cleanCellNumber(row[mapping.costSyp], 0) : 0);
      const rawPrice = Math.round(mapping.priceSyp ? cleanCellNumber(row[mapping.priceSyp], 0) : 0);
      const priceSyp = rawPrice > 0 ? rawPrice : Math.round(costSyp * 1.25);
      const stock = Math.max(0, Math.round(mapping.stock ? cleanCellNumber(row[mapping.stock], 0) : 0));
      const minStock = Math.max(0, Math.round(mapping.minStock ? cleanCellNumber(row[mapping.minStock], 5) : 5));

      let matched: Medicine | undefined;
      if (barcodeRaw) {
        matched = existingMedicines.find(
          (m) => m.barcode && m.barcode.trim().toLowerCase() === barcodeRaw.toLowerCase()
        );
      }
      if (!matched) {
        const keyAr = normalizeMatchName(finalNameAr);
        matched = existingMedicines.find(
          (m) =>
            normalizeMatchName(m.tradeNameAr) === keyAr ||
            (m.tradeNameEn && normalizeMatchName(m.tradeNameEn) === keyAr)
        );
      }

      return {
        tradeNameAr: finalNameAr,
        tradeNameEn: tradeNameEn || finalNameAr,
        activeIngredient: mapping.activeIngredient ? cleanCellText(row[mapping.activeIngredient], 140) : '',
        company: (mapping.company ? cleanCellText(row[mapping.company], 100) : '') || 'محلي',
        category: (mapping.category ? cleanCellText(row[mapping.category], 100) : '') || 'أدوية عامة',
        dosageForm: mapping.dosageForm ? cleanCellText(row[mapping.dosageForm], 80) : '',
        barcode: barcodeRaw,
        costSyp,
        priceSyp,
        stock,
        minStock,
        expiryDate: mapping.expiryDate ? parseExcelDate(row[mapping.expiryDate], fallbackExpiry) : fallbackExpiry,
        batchNumber: mapping.batchNumber ? cleanCellText(row[mapping.batchNumber], 40) : '',
        matchedMedicineId: matched ? matched.id : null,
      };
    })
    .filter((x): x is PreparedExcelMedicineRow => x !== null);
}

export function downloadExcelTemplate(isEn: boolean) {
  const sampleRows = isEn
    ? [
        {
          'Trade Name (Arabic)': 'سيتامول 500 ملغ',
          'Trade Name (English)': 'Cetamol 500mg',
          'Active Ingredient': 'Paracetamol',
          Company: 'Unipharma',
          Category: 'Analgesics & Antipyretics',
          'Dosage Form': 'Tablets (20)',
          Barcode: '621100001234',
          'Cost Price': 8500,
          'Retail Price': 11000,
          Quantity: 50,
          'Min Stock Alert': 10,
          'Expiry Date': '2028-06-01',
          'Batch Number': 'B-2026-01',
        },
        {
          'Trade Name (Arabic)': 'أموبيوتك 1 غ',
          'Trade Name (English)': 'Amobiotic 1g',
          'Active Ingredient': 'Amoxicillin + Clavulanic Acid',
          Company: 'Avamia',
          Category: 'Antibiotics',
          'Dosage Form': 'Tablets (14)',
          Barcode: '621100005678',
          'Cost Price': 28000,
          'Retail Price': 35000,
          Quantity: 30,
          'Min Stock Alert': 8,
          'Expiry Date': '2027-12-15',
          'Batch Number': 'AV-884',
        },
      ]
    : [
        {
          'الاسم التجاري': 'سيتامول 500 ملغ',
          'الاسم بالانجليزية': 'Cetamol 500mg',
          'المادة الفعالة': 'Paracetamol',
          'الشركة الصانعة': 'يونيفارما',
          'التصنيف': 'مسكنات وخافضات حرارة',
          'الشكل الصيدلاني': 'أقراص (20)',
          'الباركود': '621100001234',
          'سعر التكلفة': 8500,
          'سعر المبيع': 11000,
          'الكمية': 50,
          'الحد الأدنى للتنبيه': 10,
          'تاريخ الصلاحية': '2028-06-01',
          'رقم التشغيلة': 'B-2026-01',
        },
        {
          'الاسم التجاري': 'أموبيوتك 1 غ',
          'الاسم بالانجليزية': 'Amobiotic 1g',
          'المادة الفعالة': 'Amoxicillin + Clavulanic Acid',
          'الشركة الصانعة': 'افاميا',
          'التصنيف': 'مضادات حيوية',
          'الشكل الصيدلاني': 'أقراص (14)',
          'الباركود': '621100005678',
          'سعر التكلفة': 28000,
          'سعر المبيع': 35000,
          'الكمية': 30,
          'الحد الأدنى للتنبيه': 8,
          'تاريخ الصلاحية': '2027-12-15',
          'رقم التشغيلة': 'AV-884',
        },
      ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, isEn ? 'Inventory' : 'المخزون');
  XLSX.writeFile(wb, isEn ? 'pharmacy-inventory-template.xlsx' : 'قالب-استيراد-المخزون.xlsx');
}
