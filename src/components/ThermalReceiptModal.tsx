import { Printer, X } from 'lucide-react';
import type { Branch, PharmacySettings, ReceiptWidth, Sale } from '../types/pharmacy';
import { convertSypToUsd, formatUsd } from '../utils/accounting';
import { useI18n } from '../i18n';

interface Props {
  sale: Sale;
  settings: PharmacySettings;
  branch?: Branch;
  onWidthChange: (width: ReceiptWidth) => void;
  onClose: () => void;
}

export function ThermalReceiptModal({
  sale,
  settings,
  branch,
  onWidthChange,
  onClose,
}: Props) {
  const { tx, dateLocale, fmtSyp, trInsurer, dir } = useI18n();
  const dateObj = new Date(sale.createdAt);
  const formattedDate = dateObj.toLocaleDateString(dateLocale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const formattedTime = dateObj.toLocaleTimeString(dateLocale, {
    hour: '2-digit',
    minute: '2-digit',
  });

  const paymentLabel =
    sale.paymentType === 'cash'
      ? tx('نقدي', 'Cash')
      : sale.paymentType === 'credit'
      ? tx('آجل / دين عميل', 'Credit / Account')
      : `${tx('تأمين /', 'Insurance /')} ${trInsurer(sale.insurerName || 'نقابة')}`;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={tx('وصل فاتورة حراري', 'Thermal Receipt')}
    >
      <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1E332B] bg-[#09120E]">
          <h2 className="text-base font-bold text-[#EDF7F2]">
            {tx('معاينة الوصل الحراري', 'Thermal Receipt Preview')}
          </h2>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 bg-[#060B09] border border-[#1E332B] rounded-lg">
              {(['58mm', '80mm'] as ReceiptWidth[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onWidthChange(w)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    settings.receiptWidth === w
                      ? 'bg-[#10B981] text-[#04120C] font-bold'
                      : 'text-[#8AA99B] hover:text-[#EDF7F2]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tx('إغلاق المعاينة', 'Close preview')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 bg-[#060B09] flex justify-center max-h-[65vh] overflow-y-auto">
          <div
            id="thermal-receipt-print"
            dir={dir}
            className={`bg-white text-[#111111] border border-dashed border-[#A3B0AA] p-4 space-y-3 ${
              settings.receiptWidth === '58mm' ? 'w-[240px] text-[11px] receipt-58mm' : 'w-[310px] text-xs'
            }`}
          >
            <div className="text-center space-y-1 border-b border-dashed border-[#9CA8A2] pb-2.5">
              <div className="text-base font-bold">{settings.pharmacyName}</div>
              {branch && <div className="text-[11px] text-[#333]">{branch.name}</div>}
              <div className="text-[10px] text-[#444]">
                {settings.address}
                {settings.licenseNumber ? ` · ${tx('ترخيص', 'License')}: ${settings.licenseNumber}` : ''}
              </div>
              {settings.phone && (
                <div className="text-[10px] text-[#444]">
                  {tx('هاتف:', 'Phone:')}{' '}
                  <span dir="ltr" className="inline-block font-mono tabular-nums">{settings.phone}</span>
                </div>
              )}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-[#9CA8A2] pb-2">
              <div className="flex justify-between gap-2">
                <span>{tx('رقم الفاتورة', 'Invoice #')}</span>
                <span dir="ltr" className="font-mono tabular-nums font-medium">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>{tx('التاريخ', 'Date')}</span>
                <span className="tabular-nums">
                  {formattedDate} · {formattedTime}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>{tx('طريقة الدفع', 'Payment')}</span>
                <span className="font-medium">{paymentLabel}</span>
              </div>
              {sale.customerName && (
                <div className="flex justify-between gap-2">
                  <span>{tx('المريض / العميل', 'Customer / Patient')}</span>
                  <span>{sale.customerName}</span>
                </div>
              )}
              {sale.policyNumber && (
                <div className="flex justify-between gap-2">
                  <span>{tx('رقم البطاقة', 'Policy #')}</span>
                  <span dir="ltr" className="font-mono tabular-nums">{sale.policyNumber}</span>
                </div>
              )}
            </div>

            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-[#111]">
                  <th className="text-start py-1 font-bold">{tx('الصنف', 'Item')}</th>
                  <th className="text-center py-1 font-bold">{tx('الكمية', 'Qty')}</th>
                  <th className="text-end py-1 font-bold">{tx('الإجمالي', 'Total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-[#BBB]">
                {sale.items.length > 0 ? (
                  sale.items.map((item, idx) => (
                    <tr key={`${item.medicineId}-${idx}`}>
                      <td className="py-1.5 text-start">{item.tradeNameAr}</td>
                      <td className="py-1.5 text-center font-mono tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-1.5 text-end font-mono tabular-nums">
                        {item.lineTotalSyp.toLocaleString('en-US')}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="py-1.5 text-start">
                      {sale.itemsSummary}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <div className="border-t border-dashed border-[#9CA8A2] pt-2 space-y-1">
              <div className="flex justify-between items-center gap-2">
                <span>{tx('المجموع الفرعي', 'Subtotal')}</span>
                <span className="tabular-nums font-medium">{fmtSyp(sale.subtotalSyp)}</span>
              </div>
              {sale.discountSyp > 0 && (
                <div className="flex justify-between items-center gap-2">
                  <span>{tx('الخصم', 'Discount')}</span>
                  <span className="tabular-nums">- {fmtSyp(sale.discountSyp)}</span>
                </div>
              )}
              <div className="flex justify-between items-center gap-2 font-bold text-sm pt-1.5 border-t border-[#111]">
                <span>{tx('الصافي', 'Net Total')}</span>
                <span className="tabular-nums">{fmtSyp(sale.totalSyp)}</span>
              </div>
              <div className="flex justify-between items-center gap-2 text-[11px] text-[#333]">
                <span>{tx('المعادل بالدولار', 'USD equivalent')}</span>
                <span dir="ltr" className="font-mono tabular-nums font-medium">
                  {formatUsd(convertSypToUsd(sale.totalSyp, sale.exchangeRateUsed))}
                </span>
              </div>
              <div className="flex justify-between items-center gap-2 text-[10px] text-[#555]">
                <span>{tx('سعر الصرف', 'Exchange rate')}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  1 USD = {sale.exchangeRateUsed.toLocaleString('en-US')} SYP
                </span>
              </div>

              {sale.paymentType === 'insurance' && (
                <div className="mt-2 pt-2 border-t border-dashed border-[#9CA8A2] space-y-1">
                  <div className="flex justify-between items-center gap-2">
                    <span>
                      {tx(`حصة التأمين (${sale.coveragePercent}%)`, `Insurance (${sale.coveragePercent}%)`)}
                    </span>
                    <span className="tabular-nums">
                      {fmtSyp(sale.insuranceShareSyp ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center gap-2 font-bold">
                    <span>{tx('حصة المريض', 'Patient share')}</span>
                    <span className="tabular-nums">
                      {fmtSyp(sale.patientShareSyp ?? 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="text-center text-[10px] text-[#444] border-t border-dashed border-[#9CA8A2] pt-2.5">
              {settings.receiptFooter}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 p-4 border-t border-[#1E332B] bg-[#0C1612]">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold hover:bg-[#34D399] transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {tx('طباعة الوصل', 'Print Receipt')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl border border-[#1E332B] text-[#EDF7F2] text-sm font-medium hover:bg-[#162720] transition-colors cursor-pointer"
          >
            {tx('إغلاق', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
