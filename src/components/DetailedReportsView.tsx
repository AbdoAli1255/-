import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Download,
  Package,
  Printer,
  Receipt,
  ShoppingCart,
  Stethoscope,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  CurrencyCode,
  Customer,
  Expense,
  InsuranceClaim,
  Medicine,
  PrescriptionRecord,
  Purchase,
  ReportId,
  Sale,
  Supplier,
} from '../types/pharmacy';
import {
  evaluateMedicineAlerts,
  exportMedicinesToCsv,
  summarizeSalesProfit,
} from '../utils/accounting';
import { useI18n } from '../i18n';

interface DetailedReportsViewProps {
  activeReport: ReportId;
  onSelectReport: (id: ReportId) => void;
  onBack: () => void;
  sales: Sale[];
  purchases: Purchase[];
  medicines: Medicine[];
  customers: Customer[];
  suppliers: Supplier[];
  claims: InsuranceClaim[];
  prescriptions: PrescriptionRecord[];
  expenses: Expense[];
  currency: CurrencyCode;
  exchangeRate: number;
  expiryWarningDays: number;
  onPrintSale: (sale: Sale) => void;
}

const REPORT_TABS: Array<{
  id: ReportId;
  ar: string;
  en: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'sales', ar: 'المبيعات', en: 'Sales', icon: Receipt },
  { id: 'profit', ar: 'الأرباح', en: 'Profit', icon: TrendingUp },
  { id: 'purchases', ar: 'المشتريات', en: 'Purchases', icon: ShoppingCart },
  { id: 'inventory', ar: 'المخزون', en: 'Inventory', icon: Package },
  { id: 'expiry', ar: 'الصلاحية', en: 'Expiry', icon: CalendarClock },
  { id: 'stocktake', ar: 'الجرد', en: 'Stocktake', icon: ClipboardCheck },
  { id: 'prescriptions', ar: 'الوصفات', en: 'Prescriptions', icon: Stethoscope },
  { id: 'debts', ar: 'الذمم', en: 'Debts', icon: Users },
];

export const DetailedReportsView: React.FC<DetailedReportsViewProps> = ({
  activeReport,
  onSelectReport,
  onBack,
  sales,
  purchases,
  medicines,
  customers,
  suppliers,
  claims,
  prescriptions,
  expenses,
  currency,
  exchangeRate,
  expiryWarningDays,
  onPrintSale,
}) => {
  const { tx, isEn, dateLocale, fmtMoney, fmtSyp, medName, trCompany, trInsurer, trCity } =
    useI18n();
  const [period, setPeriod] = useState<'today' | 'month' | 'all'>('month');
  const [countedMap, setCountedMap] = useState<Record<string, string>>({});

  const summary = useMemo(
    () => summarizeSalesProfit(sales, period),
    [sales, period]
  );

  const totalExpensesSyp = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amountSyp, 0),
    [expenses]
  );

  const filteredSales = useMemo(() => {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const month = now.toISOString().slice(0, 7);
    return sales.filter((s) => {
      const d = s.createdAt.slice(0, 10);
      if (period === 'today') return d === day;
      if (period === 'month') return d.slice(0, 7) === month;
      return true;
    });
  }, [sales, period]);

  const expiryList = useMemo(() => {
    return medicines
      .map((m) => ({ med: m, alert: evaluateMedicineAlerts(m, expiryWarningDays) }))
      .filter((x) => x.alert.expiryStatus !== 'ok')
      .sort((a, b) => a.alert.daysToExpiry - b.alert.daysToExpiry);
  }, [medicines, expiryWarningDays]);

  const inventoryStats = useMemo(() => {
    const totalUnits = medicines.reduce((s, m) => s + m.stock, 0);
    const costValue = medicines.reduce((s, m) => s + m.costSyp * m.stock, 0);
    const retailValue = medicines.reduce((s, m) => s + m.priceSyp * m.stock, 0);
    return { totalUnits, costValue, retailValue, expectedProfit: retailValue - costValue };
  }, [medicines]);

  const handleExportCsv = () => {
    const csv = exportMedicinesToCsv(medicines);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pharmacy-report-${activeReport}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const money = (amount: number) => fmtMoney(amount, currency, exchangeRate);
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#EDF7F2] hover:border-[#10B981]/45 transition cursor-pointer"
            aria-label={tx('العودة للأقسام', 'Back to Sections')}
          >
            <BackIcon className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-[#EDF7F2]">
              {tx('التقارير التحليلية', 'Analytics & Reports')}
            </h1>
            <p className="text-xs text-[#8AA99B]">
              {tx(
                'بيانات محدثة مباشرة من الفواتير والمخزون',
                'Live data synced from invoices and inventory'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3 py-2 text-xs font-semibold text-[#EDF7F2] hover:border-[#10B981]/40 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#34D399]" />
            {tx('تصدير CSV', 'Export CSV')}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-2 text-xs font-semibold text-[#34D399] hover:bg-[#10B981]/20 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {tx('طباعة', 'Print')}
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable 8-Report Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {REPORT_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeReport === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectReport(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#10B981] bg-[#10B981] text-[#04120C]'
                  : 'border-[#1E332B] bg-[#0C1612] text-[#A7C4B8] hover:text-[#EDF7F2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tx(t.ar, t.en)}
            </button>
          );
        })}
      </div>

      {(activeReport === 'sales' || activeReport === 'profit') && (
        <div className="flex items-center gap-2">
          {([
            ['today', tx('اليوم', 'Today')],
            ['month', tx('هذا الشهر', 'This Month')],
            ['all', tx('الكل', 'All Time')],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                period === key
                  ? 'bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/40'
                  : 'bg-[#0C1612] text-[#8AA99B] border border-[#1E332B] hover:text-[#EDF7F2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* 1. Sales Report */}
      {activeReport === 'sales' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={tx('عدد الفواتير', 'Invoices')} value={`${summary.invoiceCount}`} />
            <KpiCard
              label={tx('إجمالي المبيعات', 'Total Sales')}
              value={money(summary.revenueSyp)}
              accent="emerald"
            />
            <KpiCard label={tx('المبيعات النقدية', 'Cash Sales')} value={money(summary.cashSyp)} />
            <KpiCard
              label={tx('الآجل والتأمين', 'Credit & Insurance')}
              value={money(summary.creditSyp + summary.insuranceSyp)}
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            {filteredSales.length === 0 ? (
              <EmptyState
                text={tx(
                  'لا توجد فواتير مبيعات ضمن الفترة المختارة.',
                  'No sales invoices in the selected period.'
                )}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-[#1E332B] bg-[#09120E] text-xs text-[#8AA99B]">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('رقم الفاتورة', 'Invoice #')}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('العميل / الدفع', 'Customer / Payment')}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('الأصناف', 'Items')}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('الإجمالي', 'Total')}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('التاريخ', 'Date')}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {tx('وصل', 'Receipt')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172821]">
                    {filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-[#101E19]">
                        <td className="px-4 py-3 font-mono text-xs text-[#34D399]">
                          {s.invoiceNumber}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-[#EDF7F2]">
                            {s.customerName || tx('عميل نقدي', 'Walk-in Customer')}
                          </div>
                          <div className="text-xs text-[#7FA092]">
                            {s.paymentType === 'cash'
                              ? tx('نقدي', 'Cash')
                              : s.paymentType === 'credit'
                                ? tx('آجل', 'Credit')
                                : `${tx('تأمين', 'Insurance')} (${
                                    s.insurerName ? trInsurer(s.insurerName) : ''
                                  })`}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#A7C4B8] max-w-[220px] truncate">
                          {s.itemsSummary}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#EDF7F2] tabular-nums">
                          {money(s.totalSyp)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#7FA092] tabular-nums">
                          {new Date(s.createdAt).toLocaleDateString(dateLocale)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onPrintSale(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#1E332B] bg-[#0A1310] px-2.5 py-1.5 text-xs text-[#34D399] hover:border-[#10B981]/50 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            {tx('طباعة', 'Print')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Profit Report */}
      {activeReport === 'profit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={tx('الإيرادات', 'Revenue')} value={money(summary.revenueSyp)} />
            <KpiCard
              label={tx('تكلفة البضاعة المباعة', 'COGS')}
              value={money(summary.costSyp)}
            />
            <KpiCard
              label={tx('إجمالي الربح', 'Gross Profit')}
              value={money(summary.netProfitSyp)}
              accent="emerald"
            />
            <KpiCard
              label={tx('هامش الربح', 'Profit Margin')}
              value={`${summary.marginPercent}%`}
              accent="emerald"
            />
          </div>

          <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#EDF7F2]">
              {tx('ملخص الربح الصافي بعد المصاريف', 'Net Profit Summary After Expenses')}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded-xl border border-[#172821] bg-[#09120E] p-3">
                <div className="text-xs text-[#8AA99B]">
                  {tx('مجمل ربح الفواتير', 'Invoice Gross Profit')}
                </div>
                <div className="mt-1 font-mono font-bold text-[#34D399] tabular-nums">
                  {money(summary.netProfitSyp)}
                </div>
              </div>
              <div className="rounded-xl border border-[#172821] bg-[#09120E] p-3">
                <div className="text-xs text-[#8AA99B]">
                  {tx('المصاريف المسجلة', 'Recorded Expenses')}
                </div>
                <div className="mt-1 font-mono font-bold text-amber-300 tabular-nums">
                  {money(totalExpensesSyp)}
                </div>
              </div>
              <div className="rounded-xl border border-[#172821] bg-[#09120E] p-3">
                <div className="text-xs text-[#8AA99B]">
                  {tx('صافي الربح التقديري', 'Estimated Net Profit')}
                </div>
                <div
                  className={`mt-1 font-mono font-bold tabular-nums ${
                    summary.netProfitSyp - totalExpensesSyp >= 0
                      ? 'text-[#34D399]'
                      : 'text-rose-400'
                  }`}
                >
                  {money(summary.netProfitSyp - totalExpensesSyp)}
                </div>
              </div>
            </div>
            <div className="text-xs text-[#8AA99B]">
              {tx('الخصومات الممنوحة:', 'Discounts Given:')}{' '}
              <span className="font-mono text-[#EDF7F2]">{money(summary.discountSyp)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Purchases Report */}
      {activeReport === 'purchases' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <KpiCard
              label={tx('عدد فواتير الشراء', 'Purchase Invoices')}
              value={`${purchases.length}`}
            />
            <KpiCard
              label={tx('إجمالي المشتريات', 'Total Purchases')}
              value={money(purchases.reduce((s, p) => s + p.totalSyp, 0))}
              accent="emerald"
            />
            <KpiCard
              label={tx('المدفوع للموردين', 'Paid to Suppliers')}
              value={money(purchases.reduce((s, p) => s + p.paidSyp, 0))}
            />
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            {purchases.length === 0 ? (
              <EmptyState
                text={tx('لا توجد فواتير مشتريات مسجلة بعد.', 'No purchase invoices recorded yet.')}
              />
            ) : (
              <div className="divide-y divide-[#172821]">
                {purchases.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-[#34D399]">{p.invoiceNumber}</span>
                        <span className="text-sm font-bold text-[#EDF7F2]">{p.supplierName}</span>
                        {p.isOpeningBalance && (
                          <span className="text-[11px] font-semibold text-sky-300">
                            {tx('أول مدة', 'Opening')}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#8AA99B]">
                        {p.itemsCount} {tx('قطعة', 'items')} ·{' '}
                        {new Date(p.createdAt).toLocaleDateString(dateLocale)}
                      </div>
                    </div>
                    <div className="text-end font-mono tabular-nums">
                      <div className="text-sm font-bold text-[#EDF7F2]">{money(p.totalSyp)}</div>
                      <div className="text-xs text-[#7FA092]">
                        {tx('المدفوع:', 'Paid:')} {money(p.paidSyp)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Inventory Valuation */}
      {activeReport === 'inventory' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={tx('عدد الأصناف', 'SKU Count')} value={`${medicines.length}`} />
            <KpiCard
              label={tx('إجمالي العبوات', 'Total Packs')}
              value={`${inventoryStats.totalUnits.toLocaleString('en-US')}`}
            />
            <KpiCard
              label={tx('قيمة المخزون بالتكلفة', 'Inventory at Cost')}
              value={money(inventoryStats.costValue)}
            />
            <KpiCard
              label={tx('القيمة البيعية المتوقعة', 'Expected Retail Value')}
              value={money(inventoryStats.retailValue)}
              accent="emerald"
            />
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-[#1E332B] bg-[#09120E] text-xs text-[#8AA99B]">
                  <tr>
                    <th className="px-4 py-3 text-start">{tx('الدواء', 'Medicine')}</th>
                    <th className="px-4 py-3 text-start">{tx('الكمية', 'Qty')}</th>
                    <th className="px-4 py-3 text-start">{tx('الكلفة', 'Cost')}</th>
                    <th className="px-4 py-3 text-start">{tx('سعر البيع', 'Price')}</th>
                    <th className="px-4 py-3 text-start">{tx('قيمة الرصيد', 'Stock Value')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#172821]">
                  {medicines.slice(0, 60).map((m) => (
                    <tr key={m.id} className="hover:bg-[#101E19]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#EDF7F2]">{medName(m)}</div>
                        <div className="text-xs text-[#7FA092]">{trCompany(m.company)}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#EDF7F2]">{m.stock}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#A7C4B8]">
                        {fmtSyp(m.costSyp)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#34D399]">
                        {fmtSyp(m.priceSyp)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#EDF7F2]">
                        {fmtSyp(m.costSyp * m.stock)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. Expiry Report */}
      {activeReport === 'expiry' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <KpiCard
              label={tx('أصناف منتهية الصلاحية', 'Expired Items')}
              value={`${expiryList.filter((x) => x.alert.expiryStatus === 'expired').length}`}
              accent="rose"
            />
            <KpiCard
              label={tx(
                `تنتهي خلال ${expiryWarningDays} يوم`,
                `Expiring within ${expiryWarningDays} days`
              )}
              value={`${expiryList.filter((x) => x.alert.expiryStatus === 'expiring_soon').length}`}
              accent="amber"
            />
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            {expiryList.length === 0 ? (
              <EmptyState
                text={tx(
                  'ممتاز! لا توجد أدوية منتهية أو قريبة الانتهاء حالياً.',
                  'Great! No expired or soon-to-expire medicines right now.'
                )}
              />
            ) : (
              <div className="divide-y divide-[#172821]">
                {expiryList.map(({ med, alert }) => (
                  <div key={med.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="font-bold text-[#EDF7F2]">{medName(med)}</div>
                      <div className="text-xs text-[#8AA99B]">
                        {trCompany(med.company)} · {tx('تشغيلة', 'Batch')} {med.batchNumber} ·{' '}
                        {tx('الرصيد', 'Stock')} {med.stock}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="font-mono text-xs text-[#EDF7F2] tabular-nums">
                        {med.expiryDate}
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          alert.expiryStatus === 'expired' ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      >
                        {alert.expiryStatus === 'expired'
                          ? tx(
                              `منتهي منذ ${Math.abs(alert.daysToExpiry)} يوم`,
                              `Expired ${Math.abs(alert.daysToExpiry)}d ago`
                            )
                          : tx(
                              `متبقي ${alert.daysToExpiry} يوم`,
                              `${alert.daysToExpiry}d left`
                            )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Stocktake Report */}
      {activeReport === 'stocktake' && (
        <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
          <div className="border-b border-[#1E332B] p-4 text-sm text-[#A7C4B8]">
            {tx(
              'أدخل الكمية الفعلية على الرف لحساب الفروقات فوراً مقارنةً برصيد النظام.',
              'Enter actual shelf quantities to immediately compute variances against system stock.'
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-[#1E332B] bg-[#09120E] text-xs text-[#8AA99B]">
                <tr>
                  <th className="px-4 py-3 text-start">{tx('الصنف', 'Item')}</th>
                  <th className="px-4 py-3 text-start">{tx('الرصيد الدفتري', 'System Qty')}</th>
                  <th className="px-4 py-3 text-start">{tx('الجرد الفعلي', 'Counted Qty')}</th>
                  <th className="px-4 py-3 text-start">{tx('الفرق', 'Variance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172821]">
                {medicines.slice(0, 40).map((m) => {
                  const raw = countedMap[m.id];
                  const hasInput = raw !== undefined && raw !== '';
                  const actual = hasInput ? Number(raw) : m.stock;
                  const diff = hasInput && Number.isFinite(actual) ? actual - m.stock : 0;
                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#EDF7F2]">{medName(m)}</div>
                        <div className="text-xs font-mono text-[#7FA092]">{m.barcode}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#A7C4B8]">{m.stock}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={0}
                          placeholder={String(m.stock)}
                          value={raw ?? ''}
                          onChange={(e) =>
                            setCountedMap((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          className="w-24 rounded-lg border border-[#1E332B] bg-[#08100D] px-2.5 py-1.5 font-mono text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                        />
                      </td>
                      <td
                        className={`px-4 py-3 font-mono font-bold tabular-nums ${
                          !hasInput
                            ? 'text-[#5C7A6D]'
                            : diff === 0
                              ? 'text-[#34D399]'
                              : diff > 0
                                ? 'text-sky-300'
                                : 'text-rose-400'
                        }`}
                      >
                        {!hasInput ? '—' : diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. Prescriptions Report */}
      {activeReport === 'prescriptions' && (
        <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
          {prescriptions.length === 0 ? (
            <EmptyState
              text={tx(
                'لا توجد وصفات طبية مسجلة بعد. اربط أي فاتورة من نقطة البيع بوصفة طبية لتظهر هنا.',
                'No prescriptions recorded yet. Link a POS invoice to a prescription to display it here.'
              )}
            />
          ) : (
            <div className="divide-y divide-[#172821]">
              {prescriptions.map((pr) => (
                <div key={pr.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-indigo-300">
                        {tx('وصفة', 'Rx')} #{pr.prescriptionNumber}
                      </span>
                      <span className="font-bold text-[#EDF7F2]">{pr.patientName}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#8AA99B]">
                      {tx('د.', 'Dr.')} {pr.doctorName || tx('غير محدد', 'Unspecified')} ·{' '}
                      {tx('فاتورة', 'Invoice')} {pr.invoiceNumber} · {pr.itemsSummary}
                    </div>
                  </div>
                  <div className="text-end font-mono tabular-nums">
                    <div className="text-sm font-bold text-[#34D399]">{money(pr.totalSyp)}</div>
                    <div className="text-xs text-[#7FA092]">
                      {new Date(pr.createdAt).toLocaleDateString(dateLocale)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. Debts Report */}
      {activeReport === 'debts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <KpiCard
              label={tx('مستحقات لنا عند الزبائن', 'Customer Receivables')}
              value={money(customers.reduce((s, c) => s + Math.max(0, c.balanceSyp), 0))}
              accent="amber"
            />
            <KpiCard
              label={tx('مستحقات للموردين', 'Supplier Payables')}
              value={money(suppliers.reduce((s, sp) => s + Math.max(0, sp.balanceSyp), 0))}
              accent="rose"
            />
            <KpiCard
              label={tx('مطالبات تأمين غير محصلة', 'Uncollected Insurance Claims')}
              value={money(
                claims
                  .filter((c) => c.status !== 'collected')
                  .reduce((s, c) => s + c.amountSyp, 0)
              )}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
              <div className="border-b border-[#1E332B] px-4 py-3 text-sm font-bold text-[#EDF7F2]">
                {tx('ذمم الزبائن', 'Customer Balances')}
              </div>
              <div className="divide-y divide-[#172821]">
                {customers.filter((c) => c.balanceSyp > 0).length === 0 ? (
                  <EmptyState
                    text={tx('لا توجد ذمم على الزبائن حالياً.', 'No outstanding customer balances.')}
                  />
                ) : (
                  customers
                    .filter((c) => c.balanceSyp > 0)
                    .map((c) => (
                      <div key={c.id} className="flex items-center justify-between px-4 py-3">
                        <div>
                          <div className="font-semibold text-[#EDF7F2]">{c.name}</div>
                          <div className="text-xs font-mono text-[#7FA092]">{c.phone}</div>
                        </div>
                        <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                          {money(c.balanceSyp)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
              <div className="border-b border-[#1E332B] px-4 py-3 text-sm font-bold text-[#EDF7F2]">
                {tx('أرصدة الموردين', 'Supplier Balances')}
              </div>
              <div className="divide-y divide-[#172821]">
                {suppliers.filter((sp) => sp.balanceSyp > 0).length === 0 ? (
                  <EmptyState
                    text={tx('لا توجد مستحقات غير مسددة للموردين.', 'No unpaid supplier balances.')}
                  />
                ) : (
                  suppliers
                    .filter((sp) => sp.balanceSyp > 0)
                    .map((sp) => (
                      <div key={sp.id} className="flex items-center justify-between px-4 py-3">
                        <div>
                          <div className="font-semibold text-[#EDF7F2]">{sp.name}</div>
                          <div className="text-xs text-[#7FA092]">{trCity(sp.city)}</div>
                        </div>
                        <span className="font-mono text-sm font-bold text-rose-400 tabular-nums">
                          {money(sp.balanceSyp)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  accent?: 'emerald' | 'amber' | 'rose';
}> = ({ label, value, accent }) => {
  const colorClass =
    accent === 'emerald'
      ? 'text-[#34D399]'
      : accent === 'amber'
        ? 'text-amber-300'
        : accent === 'rose'
          ? 'text-rose-400'
          : 'text-[#EDF7F2]';
  return (
    <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4">
      <div className="text-xs text-[#8AA99B]">{label}</div>
      <div className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${colorClass}`}>{value}</div>
    </div>
  );
};

const EmptyState: React.FC<{ text: string }> = ({ text }) => (
  <div className="p-8 text-center text-sm text-[#8AA99B]">{text}</div>
);
