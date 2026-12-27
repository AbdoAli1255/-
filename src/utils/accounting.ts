import type {
  CartItem,
  CurrencyCode,
  Medicine,
  Sale,
} from '../types/pharmacy';

export interface InvoiceTotals {
  subtotalSyp: number;
  discountSyp: number;
  totalSyp: number;
  costTotalSyp: number;
  profitSyp: number;
  insuranceShareSyp: number;
  patientShareSyp: number;
  totalUsd: number;
  patientShareUsd: number;
}

export type ExpiryStatus = 'expired' | 'expiring_soon' | 'ok';
export type StockStatus = 'out' | 'low' | 'ok';

export interface MedicineAlertInfo {
  expiryStatus: ExpiryStatus;
  daysToExpiry: number;
  stockStatus: StockStatus;
  hasAlert: boolean;
}

export function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function convertSypToUsd(amountSyp: number, exchangeRate: number): number {
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) return 0;
  return Math.round((amountSyp / exchangeRate) * 100) / 100;
}

export function convertUsdToSyp(amountUsd: number, exchangeRate: number): number {
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) return 0;
  return Math.round(amountUsd * exchangeRate);
}

export function formatSyp(amount: number, lang: 'ar' | 'en' = 'ar'): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${rounded.toLocaleString('en-US')} ${lang === 'en' ? 'SYP' : 'ل.س'}`;
}

export function formatUsd(amountUsd: number): string {
  const val = Number.isFinite(amountUsd) ? amountUsd : 0;
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatMoney(
  amountSyp: number,
  currency: CurrencyCode,
  exchangeRate: number,
  lang: 'ar' | 'en' = 'ar'
): string {
  return currency === 'USD'
    ? formatUsd(convertSypToUsd(amountSyp, exchangeRate))
    : formatSyp(amountSyp, lang);
}

export function calculateInvoiceTotals(
  cart: CartItem[],
  discountInput: number,
  discountIsPercent: boolean,
  coveragePercent: number,
  isInsurance: boolean,
  exchangeRate: number
): InvoiceTotals {
  const subtotalSyp = cart.reduce(
    (sum, item) => sum + Math.max(0, item.priceSyp) * Math.max(0, item.quantity),
    0
  );
  const costTotalSyp = cart.reduce(
    (sum, item) => sum + Math.max(0, item.costSyp) * Math.max(0, item.quantity),
    0
  );

  const rawDiscount = Number.isFinite(discountInput) ? Math.max(0, discountInput) : 0;
  const computedDiscount = discountIsPercent
    ? Math.round(subtotalSyp * (Math.min(100, rawDiscount) / 100))
    : Math.round(rawDiscount);
  const discountSyp = Math.min(subtotalSyp, computedDiscount);

  const totalSyp = Math.max(0, subtotalSyp - discountSyp);
  const profitSyp = totalSyp - costTotalSyp;

  const clampedCoverage = isInsurance
    ? Math.min(100, Math.max(0, Number.isFinite(coveragePercent) ? coveragePercent : 0))
    : 0;
  const insuranceShareSyp = Math.round(totalSyp * (clampedCoverage / 100));
  const patientShareSyp = totalSyp - insuranceShareSyp;

  return {
    subtotalSyp,
    discountSyp,
    totalSyp,
    costTotalSyp,
    profitSyp,
    insuranceShareSyp,
    patientShareSyp,
    totalUsd: convertSypToUsd(totalSyp, exchangeRate),
    patientShareUsd: convertSypToUsd(patientShareSyp, exchangeRate),
  };
}

export function evaluateMedicineAlerts(
  med: Pick<Medicine, 'expiryDate' | 'stock' | 'minStock'>,
  warningDays = 90,
  todayIso?: string
): MedicineAlertInfo {
  const today = todayIso ? new Date(`${todayIso}T00:00:00Z`) : new Date();
  today.setUTCHours(0, 0, 0, 0);

  let daysToExpiry = 9999;
  let expiryStatus: ExpiryStatus = 'ok';

  if (med.expiryDate) {
    const exp = new Date(`${med.expiryDate.slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(exp.getTime())) {
      daysToExpiry = Math.floor((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysToExpiry < 0) {
        expiryStatus = 'expired';
      } else if (daysToExpiry <= warningDays) {
        expiryStatus = 'expiring_soon';
      }
    }
  }

  let stockStatus: StockStatus = 'ok';
  if (med.stock <= 0) {
    stockStatus = 'out';
  } else if (med.stock <= med.minStock) {
    stockStatus = 'low';
  }

  return {
    expiryStatus,
    daysToExpiry,
    stockStatus,
    hasAlert: expiryStatus !== 'ok' || stockStatus !== 'ok',
  };
}

export interface ProfitSummary {
  invoiceCount: number;
  revenueSyp: number;
  costSyp: number;
  discountSyp: number;
  netProfitSyp: number;
  marginPercent: number;
  cashSyp: number;
  creditSyp: number;
  insuranceSyp: number;
}

export function summarizeSalesProfit(
  sales: Sale[],
  period: 'today' | 'month' | 'all',
  referenceDateIso?: string
): ProfitSummary {
  const ref = referenceDateIso ? new Date(referenceDateIso) : new Date();
  const refDay = ref.toISOString().slice(0, 10);
  const refMonth = ref.toISOString().slice(0, 7);

  const filtered = sales.filter((s) => {
    const d = s.createdAt.slice(0, 10);
    if (period === 'today') return d === refDay;
    if (period === 'month') return d.slice(0, 7) === refMonth;
    return true;
  });

  const revenueSyp = filtered.reduce((sum, s) => sum + s.totalSyp, 0);
  const costSyp = filtered.reduce((sum, s) => sum + s.costTotalSyp, 0);
  const discountSyp = filtered.reduce((sum, s) => sum + s.discountSyp, 0);
  const netProfitSyp = filtered.reduce((sum, s) => sum + s.profitSyp, 0);
  const marginPercent = revenueSyp > 0 ? Math.round((netProfitSyp / revenueSyp) * 1000) / 10 : 0;

  let cashSyp = 0;
  let creditSyp = 0;
  let insuranceSyp = 0;

  for (const s of filtered) {
    if (s.paymentType === 'cash') cashSyp += s.totalSyp;
    else if (s.paymentType === 'credit') creditSyp += s.totalSyp;
    else if (s.paymentType === 'insurance') {
      insuranceSyp += s.insuranceShareSyp ?? 0;
      cashSyp += s.patientShareSyp ?? 0;
    }
  }

  return {
    invoiceCount: filtered.length,
    revenueSyp,
    costSyp,
    discountSyp,
    netProfitSyp,
    marginPercent,
    cashSyp,
    creditSyp,
    insuranceSyp,
  };
}

export function buildInvoiceNumber(sequence: number, branchCode = 'BR1'): string {
  const cleanCode = branchCode.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'BR1';
  return `INV-${cleanCode}-${String(sequence).padStart(4, '0')}`;
}

export function exportMedicinesToCsv(medicines: Medicine[]): string {
  const headers = [
    'tradeNameAr',
    'tradeNameEn',
    'activeIngredient',
    'company',
    'category',
    'dosageForm',
    'barcode',
    'costSyp',
    'priceSyp',
    'stock',
    'minStock',
    'expiryDate',
    'batchNumber',
  ];
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = medicines.map((m) =>
    [
      m.tradeNameAr,
      m.tradeNameEn,
      m.activeIngredient,
      m.company,
      m.category,
      m.dosageForm,
      m.barcode,
      m.costSyp,
      m.priceSyp,
      m.stock,
      m.minStock,
      m.expiryDate,
      m.batchNumber,
    ]
      .map(escapeCell)
      .join(',')
  );
  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseMedicinesCsv(
  csvText: string,
  branchId: string
): { medicines: Medicine[]; skipped: number } {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  if (!clean) return { medicines: [], skipped: 0 };

  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { medicines: [], skipped: 0 };

  const firstRow = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader =
    firstRow.includes('tradenamear') ||
    firstRow.includes('pricesyp') ||
    firstRow.includes('الاسم التجاري');

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const medicines: Medicine[] = [];
  let skipped = 0;
  const nowIso = new Date().toISOString();

  for (const line of dataLines) {
    const cols = splitCsvLine(line);
    const tradeNameAr = cols[0] || '';
    const priceSyp = Number(cols[8] ?? cols[4] ?? 0);
    if (!tradeNameAr || !Number.isFinite(priceSyp) || priceSyp < 0) {
      skipped++;
      continue;
    }
    const costSyp = Number(cols[7] ?? Math.round(priceSyp * 0.78));
    const stock = Number(cols[9] ?? 10);
    const minStock = Number(cols[10] ?? 5);

    medicines.push({
      id: safeId('med'),
      branchId,
      tradeNameAr: tradeNameAr.slice(0, 140),
      tradeNameEn: (cols[1] || '').slice(0, 140),
      activeIngredient: (cols[2] || '').slice(0, 160),
      company: (cols[3] || 'شركة محلية').slice(0, 100),
      category: (cols[4] || 'عام').slice(0, 80),
      dosageForm: (cols[5] || 'أقراص').slice(0, 60),
      barcode: (cols[6] || '').slice(0, 64),
      costSyp: Number.isFinite(costSyp) && costSyp >= 0 ? costSyp : 0,
      priceSyp,
      stock: Number.isFinite(stock) && stock >= 0 ? stock : 0,
      minStock: Number.isFinite(minStock) && minStock >= 0 ? minStock : 5,
      expiryDate: cols[11] || '2027-12-31',
      batchNumber: (cols[12] || 'IMP-01').slice(0, 60),
      updatedAt: nowIso,
    });
  }

  return { medicines, skipped };
}

export function normalizeArabicSearch(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652]/g, '');
}

export function matchesMedicineQuery(med: Medicine, query: string): boolean {
  const q = normalizeArabicSearch(query);
  if (!q) return true;
  const fields = [
    med.tradeNameAr,
    med.tradeNameEn,
    med.activeIngredient,
    med.company,
    med.category,
    med.barcode,
  ];
  return fields.some((f) => normalizeArabicSearch(f).includes(q));
}

export function normalizeBarcode(raw: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const extendedArabic = '۰۱۲۳۴۵۶۷۸۹';
  // Strip AIM symbology identifiers (e.g. ]d2 for GS1 DataMatrix, ]C1 for GS1-128, ]E0 for EAN)
  const withoutAim = raw.replace(/^\][a-zA-Z]\d/, '');
  // Strip whitespace, zero-width chars, and ASCII GS (FNC1) control characters
  const stripped = withoutAim.replace(/[\s\u200B-\u200F\uFEFF\u001D]/g, '');

  let out = '';
  for (const ch of stripped) {
    const idx1 = arabicIndic.indexOf(ch);
    if (idx1 !== -1) {
      out += String(idx1);
      continue;
    }
    const idx2 = extendedArabic.indexOf(ch);
    if (idx2 !== -1) {
      out += String(idx2);
      continue;
    }
    out += ch;
  }

  // Extract 14-digit GTIN from parenthesized or raw GS1 medicine DataMatrix/GS1-128 payloads
  const gs1ParenMatch = out.match(/^\(01\)(\d{14})/);
  if (gs1ParenMatch) return gs1ParenMatch[1];

  const gs1RawMatch = out.match(/^01(\d{14})(?:10|11|17|21|30)/);
  if (gs1RawMatch) return gs1RawMatch[1];

  return out.trim();
}

export function findMedicineByBarcode(
  medicines: Medicine[],
  rawBarcode: string
): Medicine | undefined {
  const code = normalizeBarcode(rawBarcode);
  if (!code) return undefined;

  // Priority 1: exact normalized match
  const exact = medicines.find((m) => normalizeBarcode(m.barcode) === code);
  if (exact) return exact;

  // Priority 2: leading-zero equivalence for numeric UPC-A / EAN-13 / GTIN-14 codes (>= 8 digits)
  if (/^\d{8,14}$/.test(code)) {
    const strippedCode = code.replace(/^0+/, '');
    if (strippedCode.length >= 8) {
      return medicines.find((m) => {
        const mCode = normalizeBarcode(m.barcode);
        return /^\d{8,14}$/.test(mCode) && mCode.replace(/^0+/, '') === strippedCode;
      });
    }
  }

  return undefined;
}

export function computeProfitMarginPercent(costSyp: number, priceSyp: number): number {
  const cost = Number.isFinite(costSyp) ? Math.max(0, costSyp) : 0;
  const price = Number.isFinite(priceSyp) ? Math.max(0, priceSyp) : 0;
  if (price <= 0) return cost > 0 ? -100 : 0;
  return Math.round(((price - cost) / price) * 1000) / 10;
}

export function isSellingBelowCost(costSyp: number, priceSyp: number): boolean {
  if (!Number.isFinite(costSyp) || !Number.isFinite(priceSyp)) return false;
  return costSyp > 0 && priceSyp < costSyp;
}
