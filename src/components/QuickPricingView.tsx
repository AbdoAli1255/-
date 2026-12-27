import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Save, ScanBarcode, Search } from 'lucide-react';
import type { Medicine, PharmacySettings } from '../types/pharmacy';
import {
  computeProfitMarginPercent,
  isSellingBelowCost,
  matchesMedicineQuery,
  normalizeBarcode,
} from '../utils/accounting';
import { useI18n } from '../i18n';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface Props {
  medicines: Medicine[];
  settings: PharmacySettings;
  onUpdatePrice: (medicineId: string, newPriceSyp: number) => void;
  onBulkUpdatePrices: (updates: Array<{ id: string; priceSyp: number }>) => void;
}

export function QuickPricingView({
  medicines,
  settings,
  onUpdatePrice,
  onBulkUpdatePrices,
}: Props) {
  const { tx, fmtSyp, medName, trUnitName } = useI18n();
  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const filtered = useMemo(() => {
    return medicines.filter((m) => matchesMedicineQuery(m, query)).slice(0, 80);
  }, [medicines, query]);

  const dirtyUpdates = useMemo(() => {
    const out: Array<{ id: string; priceSyp: number }> = [];
    for (const med of medicines) {
      const raw = drafts[med.id];
      if (raw === undefined) continue;
      const num = Math.max(0, Math.round(Number(raw) || 0));
      if (num !== med.priceSyp) {
        out.push({ id: med.id, priceSyp: num });
      }
    }
    return out;
  }, [drafts, medicines]);

  const handleSaveOne = (med: Medicine) => {
    const raw = drafts[med.id];
    const nextPrice = raw !== undefined ? Math.max(0, Math.round(Number(raw) || 0)) : med.priceSyp;
    onUpdatePrice(med.id, nextPrice);
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[med.id];
      return copy;
    });
    setSavedNotice(
      tx(
        `تم حفظ سعر «${med.tradeNameAr}» (${fmtSyp(nextPrice)}).`,
        `Saved price for "${medName(med)}" (${fmtSyp(nextPrice)}).`
      )
    );
  };

  const handleSaveAll = () => {
    if (dirtyUpdates.length === 0) return;
    onBulkUpdatePrices(dirtyUpdates);
    setDrafts({});
    setSavedNotice(
      tx(
        `تم تحديث أسعار ${dirtyUpdates.length} صنفاً بنجاح.`,
        `Updated prices for ${dirtyUpdates.length} items.`
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7A9A8C] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label={tx('بحث في التسعير السريع', 'Search quick pricing')}
            placeholder={tx(
              'ابحث بالاسم أو الباركود للتسعير السريع...',
              'Search by name or barcode for quick pricing...'
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full min-h-[44px] ps-10 pe-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-sm text-[#EDF7F2] placeholder:text-[#6E8D7F]"
          />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#34D399] text-xs font-medium hover:bg-[#13231D] whitespace-nowrap cursor-pointer"
        >
          <ScanBarcode className="w-4 h-4" />
          {tx('باركود', 'Barcode')}
        </button>
        <button
          type="button"
          disabled={dirtyUpdates.length === 0}
          onClick={handleSaveAll}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-40 text-[#04140D] text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {tx(`حفظ الكل (${dirtyUpdates.length})`, `Save All (${dirtyUpdates.length})`)}
        </button>
      </div>

      <p className="text-[11px] text-[#8FAEA0] tabular-nums">
        {tx('العملة الأساسية: ليرة سورية (ل.س)', 'Base currency: Syrian Pound (SYP)')} ·{' '}
        {tx('سعر الصرف:', 'Exchange rate:')}{' '}
        <span dir="ltr" className="font-mono">
          1$ = {settings.exchangeRate.toLocaleString('en-US')} SYP
        </span>
      </p>

      {savedNotice && (
        <div role="status" className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#6EE7B7]">
          <Check className="w-3.5 h-3.5" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {filtered.map((med) => {
          const currentVal = drafts[med.id] !== undefined ? drafts[med.id] : String(med.priceSyp);
          const numericPrice = Math.max(0, Math.round(Number(currentVal) || 0));
          const dirty = drafts[med.id] !== undefined && numericPrice !== med.priceSyp;
          const margin = computeProfitMarginPercent(med.costSyp, numericPrice);
          const belowCost = isSellingBelowCost(med.costSyp, numericPrice);
          const unitCost = med.costSyp;

          return (
            <div
              key={med.id}
              className={`bg-[#0C1612] border rounded-2xl p-3.5 space-y-2.5 transition-colors ${
                belowCost
                  ? 'border-red-500/60'
                  : dirty
                  ? 'border-[#10B981]/70'
                  : 'border-[#1E332B]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#EDF7F2] truncate">{medName(med)}</div>
                  <div className="text-[11px] text-[#8FAEA0] tabular-nums">
                    {trUnitName(med.unitName || 'علبة')} · {tx('أساسية', 'Base')} · {tx('الكلفة:', 'Cost:')}{' '}
                    <span className="text-[#EDF7F2]">{med.costSyp.toLocaleString('en-US')}</span> ·{' '}
                    {tx('الكلفة/الوحدة:', 'Cost/Unit:')}{' '}
                    <span className="text-[#EDF7F2]">{unitCost.toLocaleString('en-US')}</span>
                  </div>
                </div>
                <div
                  className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                    belowCost ? 'text-red-400' : 'text-[#34D399]'
                  }`}
                >
                  <span dir="ltr">{margin}%</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor={`qp-${med.id}`} className="text-[11px] text-[#8FAEA0] shrink-0">
                  {tx('سعر البيع', 'Retail')}
                </label>
                <input
                  id={`qp-${med.id}`}
                  type="number"
                  min={0}
                  value={currentVal}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [med.id]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveOne(med);
                    }
                  }}
                  className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm font-mono tabular-nums text-[#EDF7F2]"
                />
                <span className="text-[11px] text-[#7A9A8C] shrink-0">{tx('ل.س', 'SYP')}</span>
                <button
                  type="button"
                  onClick={() => handleSaveOne(med)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    dirty
                      ? 'bg-[#10B981] text-[#04140D] hover:bg-[#059669]'
                      : 'bg-[#162720] text-[#A7C4B8] hover:bg-[#1E332B]'
                  }`}
                >
                  {tx('حفظ', 'Save')}
                </button>
              </div>

              {belowCost && (
                <div className="flex items-center gap-1.5 text-[11px] text-red-400 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {tx(
                      `تنبيه: سعر البيع أقل من الكلفة (${fmtSyp(med.costSyp)})`,
                      `Warning: Selling below cost (${fmtSyp(med.costSyp)})`
                    )}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {scannerOpen && (
        <BarcodeScannerModal
          title={tx('البحث بالباركود للتسعير', 'Scan Barcode for Pricing')}
          onDetected={(code) => {
            setScannerOpen(false);
            setQuery(normalizeBarcode(code));
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
