import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { PharmacySettings, Sale } from '../types/pharmacy';
import {
  convertSypToUsd,
  formatSyp,
  formatUsd,
  summarizeSalesProfit,
} from '../utils/accounting';

interface Props {
  sales: Sale[];
  settings: PharmacySettings;
  onReprintReceipt: (sale: Sale) => void;
}

export function ReportsView({ sales, settings, onReprintReceipt }: Props) {
  const [period, setPeriod] = useState<'today' | 'month' | 'all'>('month');

  const summary = useMemo(
    () => summarizeSalesProfit(sales, period),
    [sales, period]
  );

  const topDrugs = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const sale of sales) {
      for (const item of sale.items) {
        const prev = map.get(item.medicineId) || {
          name: item.tradeNameAr,
          qty: 0,
          revenue: 0,
        };
        map.set(item.medicineId, {
          name: item.tradeNameAr,
          qty: prev.qty + item.quantity,
          revenue: prev.revenue + item.lineTotalSyp,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [sales]);

  const maxBar = Math.max(
    1,
    summary.cashSyp,
    summary.creditSyp,
    summary.insuranceSyp
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111C19]">تقارير المبيعات والأرباح</h1>
          <p className="text-xs text-[#5B6E68] mt-0.5 tabular-nums">
            صافي الربح محسوب بعد خصم التكلفة والخصومات · سعر الصرف:{' '}
            <span dir="ltr" className="inline-block font-mono tabular-nums">1$ = {settings.exchangeRate.toLocaleString('en-US')} SYP</span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl w-fit" role="tablist">
          {[
            { id: 'today', label: 'اليوم' },
            { id: 'month', label: 'هذا الشهر' },
            { id: 'all', label: 'الكل' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id as 'today' | 'month' | 'all')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-medium whitespace-nowrap ${
                period === p.id ? 'bg-white text-[#111C19] shadow-xs' : 'text-[#4A5E58]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-4">
          <div className="text-xs text-[#5B6E68]">إجمالي المبيعات</div>
          <div className="text-lg font-bold tabular-nums text-[#111C19] mt-1">
            {formatSyp(summary.revenueSyp)}
          </div>
          <div dir="ltr" className="text-right text-[11px] font-mono tabular-nums text-[#6A7D77]">
            {formatUsd(convertSypToUsd(summary.revenueSyp, settings.exchangeRate))}
          </div>
        </div>
        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-4">
          <div className="text-xs text-[#5B6E68]">تكلفة البضاعة المباعة</div>
          <div className="text-lg font-bold tabular-nums text-[#111C19] mt-1">
            {formatSyp(summary.costSyp)}
          </div>
          <div className="text-[11px] tabular-nums text-[#6A7D77]">
            {summary.invoiceCount} فاتورة
          </div>
        </div>
        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-4">
          <div className="text-xs text-[#5B6E68]">صافي الربح</div>
          <div className="text-lg font-bold tabular-nums text-[#0F766E] mt-1">
            {formatSyp(summary.netProfitSyp)}
          </div>
          <div dir="ltr" className="text-right text-[11px] font-mono tabular-nums text-[#6A7D77]">
            {formatUsd(convertSypToUsd(summary.netProfitSyp, settings.exchangeRate))}
          </div>
        </div>
        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-4">
          <div className="text-xs text-[#5B6E68]">هامش الربح</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#111C19] mt-1">
            <span dir="ltr" className="inline-block">{summary.marginPercent}%</span>
          </div>
          <div className="text-[11px] text-[#6A7D77]">
            الخصومات: <span className="tabular-nums">{formatSyp(summary.discountSyp)}</span>
          </div>
        </div>
      </div>

      {/* Breakdown & Top selling */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-[#111C19]">توزيع المقبوضات حسب النوع</h2>
          <div className="space-y-3.5">
            {[
              { label: 'مبيعات نقدية (ومساهمة مرضى)', value: summary.cashSyp, color: 'bg-[#0F766E]' },
              { label: 'مطالبات التأمين والنقابات', value: summary.insuranceSyp, color: 'bg-[#2C7A7B]' },
              { label: 'مبيعات آجلة (ديون عملاء)', value: summary.creditSyp, color: 'bg-[#B45309]' },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#3F524C] font-medium">{row.label}</span>
                  <span className="tabular-nums font-bold text-[#111C19]">
                    {formatSyp(row.value)}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#EEF2F0] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${row.color} rounded-full transition-all`}
                    style={{ width: `${Math.max(row.value > 0 ? 4 : 0, (row.value / maxBar) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E1E8E4] rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#111C19]">الأدوية الأكثر مبيعاً</h2>
          {topDrugs.length === 0 ? (
            <p className="text-xs text-[#6A7D77] py-6 text-center">ستظهر الأصناف الأكثر مبيعاً بعد إصدار الفواتير.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {topDrugs.map((d) => (
                <div key={d.name} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-[#111C19] truncate">{d.name}</div>
                    <div className="text-[11px] text-[#6A7D77] tabular-nums">{d.qty} عبوة مباعة</div>
                  </div>
                  <div className="tabular-nums text-xs font-bold text-[#0F766E] shrink-0">
                    {formatSyp(d.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent sales ledger */}
      <div className="bg-white border border-[#E1E8E4] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E1E8E4]">
          <h2 className="text-base font-bold text-[#111C19]">سجل الفواتير الأخيرة</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead className="bg-[#FAFBFB] border-b border-[#E1E8E4] text-xs text-[#5B6E68]">
              <tr>
                <th className="text-right px-4 py-3 font-medium">رقم الفاتورة</th>
                <th className="text-right px-4 py-3 font-medium">التفاصيل</th>
                <th className="text-right px-4 py-3 font-medium">طريقة الدفع</th>
                <th className="text-right px-4 py-3 font-medium">الإجمالي</th>
                <th className="text-right px-4 py-3 font-medium">الربح</th>
                <th className="text-center px-4 py-3 font-medium">الوصل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {sales.slice(0, 20).map((s) => (
                <tr key={s.id} className="hover:bg-[#FAFBFB]">
                  <td className="px-4 py-3 text-xs font-medium">
                    <div dir="ltr" className="text-right font-mono tabular-nums">{s.invoiceNumber}</div>
                    <div dir="ltr" className="text-right font-mono tabular-nums text-[10px] text-[#6A7D77]">{s.createdAt.slice(0, 10)}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3F524C] max-w-[260px] truncate">
                    {s.itemsSummary}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3F524C]">
                    {s.paymentType === 'cash'
                      ? 'نقدي'
                      : s.paymentType === 'credit'
                      ? `دين · ${s.customerName || ''}`
                      : `تأمين · ${s.insurerName || ''}`}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-xs font-bold">
                    {formatSyp(s.totalSyp)}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-xs text-[#0F766E] font-medium">
                    {formatSyp(s.profitSyp)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => onReprintReceipt(s)}
                      aria-label={`طباعة وصل ${s.invoiceNumber}`}
                      className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 rounded-lg border border-[#CBD5D1] text-xs font-medium hover:bg-[#F0F4F2]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      وصل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
