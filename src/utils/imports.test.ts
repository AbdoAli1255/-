import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { formatMoney, formatSyp } from './accounting.ts';
import {
  getMedicineDisplayName,
  translateCategory,
  translateCompany,
} from '../i18n/maps.ts';
import {
  estimateBase64Bytes,
  matchExtractedItemToMedicine,
  sanitizeExtractedInvoice,
} from './invoiceImport.ts';
import {
  buildPreparedExcelRows,
  detectExcelColumnMapping,
  parseExcelDate,
  parseExcelWorkbookBuffer,
} from './excelImport.ts';
import type { Medicine } from '../types/pharmacy.ts';

const SAMPLE_MEDS: Medicine[] = [
  {
    id: 'm1',
    branchId: 'b1',
    tradeNameAr: 'سيتامول 500 ملغ',
    tradeNameEn: 'Cetamol 500mg',
    activeIngredient: 'Paracetamol',
    company: 'يونيفارما',
    category: 'مسكنات وخافضات حرارة',
    dosageForm: 'أقراص (20)',
    barcode: '621100001234',
    costSyp: 8000,
    priceSyp: 10000,
    stock: 25,
    minStock: 5,
    expiryDate: '2028-01-01',
    batchNumber: 'U1',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'm2',
    branchId: 'b1',
    tradeNameAr: 'أموبيوتك 1 غ',
    tradeNameEn: 'Amobiotic 1g',
    activeIngredient: 'Amoxicillin + Clavulanic Acid',
    company: 'افاميا',
    category: 'مضادات حيوية',
    dosageForm: 'أقراص (14)',
    barcode: '621100005678',
    costSyp: 28000,
    priceSyp: 35000,
    stock: 10,
    minStock: 4,
    expiryDate: '2027-11-30',
    batchNumber: 'A2',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

test('formatSyp and formatMoney respect Arabic and English language labels', () => {
  assert.equal(formatSyp(15000, 'ar'), '15,000 ل.س');
  assert.equal(formatSyp(15000, 'en'), '15,000 SYP');
  assert.equal(formatMoney(15000, 'USD', 15000, 'en'), '$1.00');
  assert.equal(formatMoney(15000, 'SYP', 15000, 'ar'), '15,000 ل.س');
  assert.equal(formatMoney(15000, 'SYP', 15000, 'en'), '15,000 SYP');
});

test('i18n maps translate Syrian companies, categories, and medicine display names', () => {
  assert.equal(translateCompany('يونيفارما', 'en'), 'Unipharma');
  assert.equal(translateCompany('يونيفارما', 'ar'), 'يونيفارما');
  assert.equal(translateCategory('مضادات حيوية', 'en'), 'Antibiotics');
  assert.equal(getMedicineDisplayName(SAMPLE_MEDS[0], 'en'), 'Cetamol 500mg');
  assert.equal(getMedicineDisplayName(SAMPLE_MEDS[0], 'ar'), 'سيتامول 500 ملغ');
});

test('sanitizeExtractedInvoice cleans fields, normalizes dates, and computes fallback total', () => {
  const result = sanitizeExtractedInvoice({
    supplierName: '  مستودع الشام\nالأول ',
    invoiceNumber: 'INV-99',
    invoiceDate: '15/03/2026',
    currency: 'usd',
    paidAmount: 10,
    items: [
      {
        tradeName: 'Cetamol 500mg',
        barcode: ' 6211 0000 1234 ',
        quantity: '3',
        unitCost: '4.5',
        expiryDate: '08/2028',
      },
      {
        tradeName: '',
        quantity: 2,
        unitCost: 10,
      },
    ],
  });

  assert.equal(result.supplierName, 'مستودع الشام الأول');
  assert.equal(result.invoiceDate, '2026-03-15');
  assert.equal(result.currency, 'USD');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].barcode, '621100001234');
  assert.equal(result.items[0].expiryDate, '2028-08-28');
  assert.equal(result.totalAmount, 13.5);
  assert.equal(result.paidAmount, 10);
});

test('matchExtractedItemToMedicine matches by barcode and normalized AR/EN name', () => {
  assert.equal(
    matchExtractedItemToMedicine({ tradeName: 'Unknown', barcode: '621100001234' }, SAMPLE_MEDS)?.id,
    'm1'
  );
  assert.equal(
    matchExtractedItemToMedicine({ tradeName: 'اموبيوتك 1 غ' }, SAMPLE_MEDS)?.id,
    'm2'
  );
  assert.equal(
    matchExtractedItemToMedicine({ tradeName: 'cetamol 500mg' }, SAMPLE_MEDS)?.id,
    'm1'
  );
  assert.equal(
    matchExtractedItemToMedicine({ tradeName: 'Completely New Drug XYZ' }, SAMPLE_MEDS),
    null
  );
});

test('estimateBase64Bytes accurately handles padding', () => {
  assert.equal(estimateBase64Bytes(Buffer.from('hello').toString('base64')), 5);
  assert.equal(estimateBase64Bytes(Buffer.from('hello world!').toString('base64')), 12);
});

test('detectExcelColumnMapping recognizes Arabic and English headers', () => {
  const arMap = detectExcelColumnMapping([
    'الاسم التجاري',
    'المادة الفعالة',
    'الشركة الصانعة',
    'الباركود',
    'سعر التكلفة',
    'سعر المبيع',
    'الكمية',
    'تاريخ الصلاحية',
  ]);
  assert.equal(arMap.tradeNameAr, 'الاسم التجاري');
  assert.equal(arMap.activeIngredient, 'المادة الفعالة');
  assert.equal(arMap.company, 'الشركة الصانعة');
  assert.equal(arMap.barcode, 'الباركود');
  assert.equal(arMap.costSyp, 'سعر التكلفة');
  assert.equal(arMap.priceSyp, 'سعر المبيع');
  assert.equal(arMap.stock, 'الكمية');
  assert.equal(arMap.expiryDate, 'تاريخ الصلاحية');

  const enMap = detectExcelColumnMapping([
    'Medicine Name',
    'Barcode',
    'Unit Cost',
    'Retail Price',
    'Qty',
    'Exp Date',
  ]);
  assert.equal(enMap.tradeNameAr, 'Medicine Name');
  assert.equal(enMap.barcode, 'Barcode');
  assert.equal(enMap.costSyp, 'Unit Cost');
  assert.equal(enMap.priceSyp, 'Retail Price');
  assert.equal(enMap.stock, 'Qty');
  assert.equal(enMap.expiryDate, 'Exp Date');
});

test('parseExcelDate handles serial dates, ISO, DD/MM/YYYY, and MM/YYYY', () => {
  assert.equal(parseExcelDate(46174), '2026-06-01');
  assert.equal(parseExcelDate('2027-09-15'), '2027-09-15');
  assert.equal(parseExcelDate('05/11/2027'), '2027-11-05');
  assert.equal(parseExcelDate('03/2028'), '2028-03-28');
  assert.equal(parseExcelDate('', '2029-01-01'), '2029-01-01');
});

test('parseExcelWorkbookBuffer and buildPreparedExcelRows import XLSX buffer end-to-end', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    {
      'الاسم التجاري': 'سيتامول 500 ملغ',
      'الباركود': '621100001234',
      'سعر التكلفة': '٨٥٠٠',
      'سعر المبيع': '11,000',
      'الكمية': 40,
      'تاريخ الصلاحية': '2028-06-01',
    },
    {
      'الاسم التجاري': 'أسبيرين 100 ملغ',
      'الشركة': 'أوبري',
      'الباركود': '621999999999',
      'سعر التكلفة': 4000,
      'سعر المبيع': 0,
      'الكمية': 15,
      'تاريخ الصلاحية': '12/2027',
    },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseExcelWorkbookBuffer(buf);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.mapping.tradeNameAr, 'الاسم التجاري');

  const prepared = buildPreparedExcelRows(parsed.rows, parsed.mapping, SAMPLE_MEDS);
  assert.equal(prepared.length, 2);
  assert.equal(prepared[0].matchedMedicineId, 'm1');
  assert.equal(prepared[0].costSyp, 8500);
  assert.equal(prepared[0].priceSyp, 11000);
  assert.equal(prepared[0].stock, 40);

  assert.equal(prepared[1].matchedMedicineId, null);
  assert.equal(prepared[1].company, 'أوبري');
  assert.equal(prepared[1].priceSyp, 5000); // auto 25% markup when retail price is 0
  assert.equal(prepared[1].expiryDate, '2027-12-28');
});
