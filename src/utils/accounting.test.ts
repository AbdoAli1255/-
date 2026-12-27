import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotals,
  computeProfitMarginPercent,
  convertSypToUsd,
  convertUsdToSyp,
  evaluateMedicineAlerts,
  exportMedicinesToCsv,
  findMedicineByBarcode,
  isSellingBelowCost,
  matchesMedicineQuery,
  normalizeBarcode,
  parseMedicinesCsv,
  summarizeSalesProfit,
} from './accounting';
import type { CartItem, Medicine, Sale } from '../types/pharmacy';

test('currency conversion converts SYP <-> USD cleanly', () => {
  assert.equal(convertSypToUsd(135000, 13500), 10);
  assert.equal(convertUsdToSyp(2.5, 13500), 33750);
  assert.equal(convertSypToUsd(50000, 0), 0);
});

test('calculateInvoiceTotals handles percent discount and insurance split', () => {
  const cart: CartItem[] = [
    {
      medicineId: 'm1',
      tradeNameAr: 'سيتامول 500',
      tradeNameEn: 'Cetamol 500',
      dosageForm: 'أقراص',
      company: 'يونيفارما',
      priceSyp: 10000,
      costSyp: 7500,
      quantity: 2,
      maxStock: 50,
    },
    {
      medicineId: 'm2',
      tradeNameAr: 'أوغمنتين 1 غ',
      tradeNameEn: 'Augmentin 1g',
      dosageForm: 'أقراص',
      company: 'ابن حيان',
      priceSyp: 30000,
      costSyp: 22500,
      quantity: 1,
      maxStock: 20,
    },
  ];
  // Subtotal = 50,000; cost = 37,500; 10% discount = 5,000 -> total = 45,000
  // Insurance 80% -> insurer = 36,000, patient = 9,000
  const res = calculateInvoiceTotals(cart, 10, true, 80, true, 15000);
  assert.equal(res.subtotalSyp, 50000);
  assert.equal(res.discountSyp, 5000);
  assert.equal(res.totalSyp, 45000);
  assert.equal(res.costTotalSyp, 37500);
  assert.equal(res.profitSyp, 7500);
  assert.equal(res.insuranceShareSyp, 36000);
  assert.equal(res.patientShareSyp, 9000);
  assert.equal(res.totalUsd, 3);
  assert.equal(res.patientShareUsd, 0.6);
});

test('calculateInvoiceTotals clamps fixed discount at subtotal', () => {
  const cart: CartItem[] = [
    {
      medicineId: 'm1',
      tradeNameAr: 'بانادول',
      tradeNameEn: 'Panadol',
      dosageForm: 'أقراص',
      company: 'تاميكو',
      priceSyp: 12000,
      costSyp: 9000,
      quantity: 1,
      maxStock: 10,
    },
  ];
  const res = calculateInvoiceTotals(cart, 50000, false, 0, false, 15000);
  assert.equal(res.discountSyp, 12000);
  assert.equal(res.totalSyp, 0);
});

test('evaluateMedicineAlerts detects expired, expiring soon, low stock, and out of stock', () => {
  assert.equal(
    evaluateMedicineAlerts({ expiryDate: '2026-12-01', stock: 10, minStock: 5 }, 90, '2026-12-26').expiryStatus,
    'expired'
  );
  assert.equal(
    evaluateMedicineAlerts({ expiryDate: '2027-02-01', stock: 3, minStock: 5 }, 90, '2026-12-26').expiryStatus,
    'expiring_soon'
  );
  assert.equal(
    evaluateMedicineAlerts({ expiryDate: '2027-02-01', stock: 3, minStock: 5 }, 90, '2026-12-26').stockStatus,
    'low'
  );
  assert.equal(
    evaluateMedicineAlerts({ expiryDate: '2028-06-01', stock: 0, minStock: 5 }, 90, '2026-12-26').stockStatus,
    'out'
  );
  assert.equal(
    evaluateMedicineAlerts({ expiryDate: '2028-06-01', stock: 20, minStock: 5 }, 90, '2026-12-26').hasAlert,
    false
  );
});

test('summarizeSalesProfit aggregates today and month accurately', () => {
  const sales: Sale[] = [
    {
      id: 's1',
      invoiceNumber: 'INV-1',
      branchId: 'b1',
      items: [],
      itemsSummary: 'سيتامول',
      itemsCount: 2,
      subtotalSyp: 20000,
      discountSyp: 0,
      totalSyp: 20000,
      costTotalSyp: 15000,
      profitSyp: 5000,
      paidSyp: 20000,
      currency: 'SYP',
      exchangeRateUsed: 13500,
      paymentType: 'cash',
      createdAt: '2026-12-26T10:00:00Z',
    },
    {
      id: 's2',
      invoiceNumber: 'INV-2',
      branchId: 'b1',
      items: [],
      itemsSummary: 'أوميبرازول',
      itemsCount: 1,
      subtotalSyp: 50000,
      discountSyp: 0,
      totalSyp: 50000,
      costTotalSyp: 35000,
      profitSyp: 15000,
      paidSyp: 10000,
      currency: 'SYP',
      exchangeRateUsed: 13500,
      paymentType: 'insurance',
      insuranceShareSyp: 40000,
      patientShareSyp: 10000,
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const today = summarizeSalesProfit(sales, 'today', '2026-12-26T18:00:00Z');
  assert.equal(today.invoiceCount, 1);
  assert.equal(today.revenueSyp, 20000);
  assert.equal(today.netProfitSyp, 5000);
  assert.equal(today.marginPercent, 25);

  const month = summarizeSalesProfit(sales, 'month', '2026-12-26T18:00:00Z');
  assert.equal(month.invoiceCount, 2);
  assert.equal(month.revenueSyp, 70000);
  assert.equal(month.insuranceSyp, 40000);
  assert.equal(month.cashSyp, 30000);
});

test('CSV export/import round-trips Syrian medicines cleanly', () => {
  const sample: Medicine[] = [
    {
      id: 'm1',
      branchId: 'br1',
      tradeNameAr: 'سيتامول إكسترا',
      tradeNameEn: 'Cetamol Extra',
      activeIngredient: 'باراسيتامول + كافيين',
      company: 'يونيفارما',
      category: 'مسكنات وخافضات حرارة',
      dosageForm: 'أقراص',
      barcode: '621000100001',
      costSyp: 7500,
      priceSyp: 9500,
      stock: 40,
      minStock: 10,
      expiryDate: '2028-05-01',
      batchNumber: 'UNI-44',
      updatedAt: '2026-12-26T00:00:00Z',
    },
  ];
  const csv = exportMedicinesToCsv(sample);
  const parsed = parseMedicinesCsv(csv, 'br1');
  assert.equal(parsed.skipped, 0);
  assert.equal(parsed.medicines.length, 1);
  assert.equal(parsed.medicines[0].tradeNameAr, 'سيتامول إكسترا');
  assert.equal(parsed.medicines[0].priceSyp, 9500);
  assert.equal(parsed.medicines[0].company, 'يونيفارما');
});

test('matchesMedicineQuery normalizes Arabic hamza and taa marbuta', () => {
  const med: Medicine = {
    id: 'm2',
    branchId: 'br1',
    tradeNameAr: 'أموكسيسيلين آسيا 500',
    tradeNameEn: 'Amoxicillin Asia 500',
    activeIngredient: 'أموكسيسيلين',
    company: 'آسيا',
    category: 'مضادات حيوية',
    dosageForm: 'كبسولات',
    barcode: '621000200001',
    costSyp: 14000,
    priceSyp: 18500,
    stock: 25,
    minStock: 8,
    expiryDate: '2028-01-01',
    batchNumber: 'ASI-12',
    updatedAt: '2026-12-26T00:00:00Z',
  };
  assert.equal(matchesMedicineQuery(med, 'اموكسيسيلين'), true);
  assert.equal(matchesMedicineQuery(med, 'اسيا'), true);
  assert.equal(matchesMedicineQuery(med, '621000200001'), true);
  assert.equal(matchesMedicineQuery(med, 'فيتامين'), false);
});

test('normalizeBarcode strips spaces, AIM prefixes, GS1 wrappers, and converts Arabic-Indic digits', () => {
  assert.equal(normalizeBarcode(' ٦٢١ ٠٠٠ ٢٠٠ ٠٠١ '), '621000200001');
  assert.equal(normalizeBarcode('۶۲۱۰۰۰۰۰۰۱۳۷\u200B'), '621000000137');
  assert.equal(normalizeBarcode('EAN-621-01'), 'EAN-621-01');
  assert.equal(normalizeBarcode(']d201006211000000001728061510UNI24'), '00621100000000');
  assert.equal(normalizeBarcode('(01)06211000000008(17)280615'), '06211000000008');
  assert.equal(normalizeBarcode('   '), '');
});

test('findMedicineByBarcode matches normalized codes, GS1 GTIN, and leading-zero equivalents', () => {
  const list: Medicine[] = [
    {
      id: 'm1',
      branchId: 'br1',
      tradeNameAr: 'سيتامول 500 ملغ',
      tradeNameEn: 'Cetamol 500mg',
      activeIngredient: 'باراسيتامول',
      company: 'يونيفارما',
      category: 'مسكنات وخافضات حرارة',
      dosageForm: 'أقراص (20)',
      barcode: '621100000000',
      costSyp: 7200,
      priceSyp: 9500,
      stock: 85,
      minStock: 15,
      expiryDate: '2028-06-15',
      batchNumber: 'UNI-2401',
      updatedAt: '2026-12-26T00:00:00Z',
    },
  ];
  assert.equal(findMedicineByBarcode(list, ' ٦٢١١٠٠٠٠٠٠٠٠ ')?.id, 'm1');
  assert.equal(findMedicineByBarcode(list, '0621100000000')?.id, 'm1');
  assert.equal(findMedicineByBarcode(list, ']d201006211000000001728061510B1')?.id, 'm1');
  assert.equal(findMedicineByBarcode(list, '621100000999'), undefined);
  assert.equal(findMedicineByBarcode(list, ''), undefined);
});

test('computeProfitMarginPercent and isSellingBelowCost handle normal and loss prices', () => {
  assert.equal(computeProfitMarginPercent(8000, 10000), 20);
  assert.equal(computeProfitMarginPercent(10000, 8000), -25);
  assert.equal(computeProfitMarginPercent(5000, 0), -100);
  assert.equal(computeProfitMarginPercent(0, 0), 0);
  assert.equal(isSellingBelowCost(10000, 9500), true);
  assert.equal(isSellingBelowCost(10000, 10000), false);
  assert.equal(isSellingBelowCost(0, 5000), false);
});


