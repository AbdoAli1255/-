import { useMemo, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import type { ClaimStatus, InsuranceClaim, PharmacySettings } from '../types/pharmacy';
import { convertSypToUsd, formatUsd } from '../utils/accounting';
import { useI18n } from '../i18n';

interface Props {
  claims: InsuranceClaim[];
  settings: PharmacySettings;
  onUpdateClaimStatus: (claimId: string, status: ClaimStatus) => void;
}

export function InsuranceView({ claims, settings, onUpdateClaimStatus }: Props) {
  const { tx, fmtSyp, trInsurer } = useI18n();
  const [filter, setFilter] = useState<'all' | ClaimStatus>('all');

  const statusLabel: Record<ClaimStatus, string> = {
    pending: tx('قيد الإعداد', 'Pending'),
    submitted: tx('مرفوعة للنقابة', 'Submitted'),
    collected: tx('تم التحصيل', 'Collected'),
  };

  const totals = useMemo(() => {
    let pending = 0;
    let submitted = 0;
    let collected = 0;
    for (const c of claims) {
      if (c.status === 'pending') pending += c.amountSyp;
      else if (c.status === 'submitted') submitted += c.amountSyp;
      else collected += c.amountSyp;
    }
    return { pending, submitted, collected };
  }, [claims]);

  const filtered = claims.filter((c) => filter === 'all' || c.status === filter);

  return (
    <div className="space-y-4 pb-24">
      <div>
        <h1 className="text-xl font-bold text-[#EDF7F2]">
          {tx('التأمين والنقابات الطبية', 'Insurance & Medical Syndicates')}
        </h1>
        <p className="text-xs text-[#8AA99B] mt-0.5">
          {tx(
            'تُنشأ المطالبات تلقائياً عند اختيار طريقة الدفع «تأمين ونقابة» من نقطة البيع',
            'Claims are created automatically when using Insurance payment in POS'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4">
          <div className="text-xs text-[#8AA99B]">{tx('مطالبات قيد الإعداد', 'Pending claims')}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-1">
            {fmtSyp(totals.pending)}
          </div>
          <div dir="ltr" className="text-start text-[11px] font-mono tabular-nums text-[#6B8C7E]">
            {formatUsd(convertSypToUsd(totals.pending, settings.exchangeRate))}
          </div>
        </div>
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4">
          <div className="text-xs text-[#8AA99B]">{tx('مرفوعة بانتظار الصرف', 'Submitted awaiting payout')}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#EDF7F2] mt-1">
            {fmtSyp(totals.submitted)}
          </div>
          <div dir="ltr" className="text-start text-[11px] font-mono tabular-nums text-[#6B8C7E]">
            {formatUsd(convertSypToUsd(totals.submitted, settings.exchangeRate))}
          </div>
        </div>
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4">
          <div className="text-xs text-[#8AA99B]">{tx('تم تحصيلها', 'Collected')}</div>
          <div className="text-lg font-bold font-mono tabular-nums text-[#34D399] mt-1">
            {fmtSyp(totals.collected)}
          </div>
          <div dir="ltr" className="text-start text-[11px] font-mono tabular-nums text-[#6B8C7E]">
            {formatUsd(convertSypToUsd(totals.collected, settings.exchangeRate))}
          </div>
        </div>
      </div>

      <div
        className="flex items-center gap-1 p-1 bg-[#0C1612] border border-[#1E332B] rounded-xl w-fit overflow-x-auto"
        role="tablist"
      >
        {[
          { id: 'all', label: tx(`الكل (${claims.length})`, `All (${claims.length})`) },
          { id: 'pending', label: tx('قيد الإعداد', 'Pending') },
          { id: 'submitted', label: tx('مرفوعة', 'Submitted') },
          { id: 'collected', label: tx('محصّلة', 'Collected') },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id as 'all' | ClaimStatus)}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
              filter === tab.id ? 'bg-[#10B981] text-[#04120C]' : 'text-[#8AA99B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead className="bg-[#09120E] border-b border-[#1E332B] text-xs text-[#8AA99B]">
              <tr>
                <th className="text-start px-4 py-3 font-semibold">{tx('الفاتورة', 'Invoice')}</th>
                <th className="text-start px-4 py-3 font-semibold">{tx('الجهة الضامنة / النقابة', 'Insurer / Syndicate')}</th>
                <th className="text-start px-4 py-3 font-semibold">{tx('المريض / رقم البطاقة', 'Patient / Policy #')}</th>
                <th className="text-center px-4 py-3 font-semibold">{tx('التغطية', 'Coverage')}</th>
                <th className="text-start px-4 py-3 font-semibold">{tx('المبلغ المطالب', 'Amount')}</th>
                <th className="text-start px-4 py-3 font-semibold">{tx('الحالة', 'Status')}</th>
                <th className="text-center px-4 py-3 font-semibold">{tx('إجراء', 'Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172821]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#8AA99B]">
                    {tx('لا توجد مطالبات تأمين أو نقابة في هذه الحالة.', 'No claims in this status.')}
                  </td>
                </tr>
              ) : (
                filtered.map((clm) => (
                  <tr key={clm.id} className="hover:bg-[#101E19]">
                    <td className="px-4 py-3 text-xs font-medium text-[#34D399]">
                      <span dir="ltr" className="inline-block font-mono tabular-nums">
                        {clm.invoiceNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#EDF7F2]">
                      {trInsurer(clm.insurerName)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-[#EDF7F2]">{clm.patientName}</div>
                      <div dir="ltr" className="text-start text-[11px] font-mono text-[#7FA092]">
                        {clm.policyNumber || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums text-xs text-[#EDF7F2]">
                      <span dir="ltr" className="inline-block">
                        {clm.coveragePercent}%
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs font-bold text-[#EDF7F2]">
                      {fmtSyp(clm.amountSyp)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          clm.status === 'collected'
                            ? 'text-[#34D399]'
                            : clm.status === 'submitted'
                              ? 'text-sky-300'
                              : 'text-amber-300'
                        }
                      >
                        {statusLabel[clm.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        {clm.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onUpdateClaimStatus(clm.id, 'submitted')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#1E332B] bg-[#08100D] text-xs font-medium text-[#EDF7F2] hover:border-[#10B981]/50 whitespace-nowrap cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {tx('رفع للنقابة', 'Submit')}
                          </button>
                        )}
                        {clm.status !== 'collected' && (
                          <button
                            type="button"
                            onClick={() => onUpdateClaimStatus(clm.id, 'collected')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {tx('تحصيل', 'Collect')}
                          </button>
                        )}
                        {clm.status === 'collected' && (
                          <span className="text-[11px] text-[#7FA092]">{tx('مقفلة', 'Closed')}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
