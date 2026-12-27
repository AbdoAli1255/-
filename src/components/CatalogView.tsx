import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import type { CatalogReferenceItem, Medicine, PharmacySettings } from '../types/pharmacy';
import { buildGeneralCatalog } from '../data/syrianCatalog';
import {
  findMedicineByBarcode,
  normalizeArabicSearch,
  normalizeBarcode,
  safeId,
} from '../utils/accounting';
import { useI18n } from '../i18n';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface Props {
  medicines: Medicine[];
  settings: PharmacySettings;
  onAddFromCatalog: (med: Medicine) => void;
}

export function CatalogView({ medicines, settings, onAddFromCatalog }: Props) {
  const { tx, isEn, fmtSyp, medName, trCompany, trCategory, trDosage, dir } = useI18n();
  const ChevronDir = isEn ? ChevronRight : ChevronLeft;

  const catalogItems = useMemo(() => buildGeneralCatalog(), []);
  const [query, setQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('الكل');
  const [statusFilter, setStatusFilter] = useState<'all' | 'missing' | 'added'>('all');
  const [selected, setSelected] = useState<CatalogReferenceItem | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const companies = useMemo(() => {
    const all = Array.from(new Set(catalogItems.map((c) => c.company)));
    return ['الكل', ...all.sort((a, b) => a.localeCompare(b, isEn ? 'en' : 'ar'))];
  }, [catalogItems, isEn]);

  const isInInventory = (item: CatalogReferenceItem) => {
    const byBar = findMedicineByBarcode(medicines, item.barcode);
    if (byBar) return true;
    const nName = normalizeArabicSearch(item.tradeNameAr);
    return medicines.some((m) => normalizeArabicSearch(m.tradeNameAr) === nName);
  };

  const filtered = useMemo(() => {
    const q = normalizeArabicSearch(query);
    return catalogItems.filter((item) => {
      if (companyFilter !== 'الكل' && item.company !== companyFilter) return false;
      const added = isInInventory(item);
      if (statusFilter === 'added' && !added) return false;
      if (statusFilter === 'missing' && added) return false;
      if (!q) return true;
      return [
        item.tradeNameAr,
        item.tradeNameEn,
        item.activeIngredient,
        item.company,
        trCompany(item.company),
        item.packDetails,
        item.barcode,
      ].some((f) => normalizeArabicSearch(f).includes(q));
    });
  }, [catalogItems, medicines, query, companyFilter, statusFilter, trCompany]);

  const missingCount = useMemo(
    () => catalogItems.filter((item) => !isInInventory(item)).length,
    [catalogItems, medicines]
  );

  const handleQuickAdd = (item: CatalogReferenceItem) => {
    if (isInInventory(item)) return;
    const newMed: Medicine = {
      id: safeId('med'),
      branchId: settings.activeBranchId,
      tradeNameAr: item.tradeNameAr,
      tradeNameEn: item.tradeNameEn,
      activeIngredient: item.activeIngredient,
      company: item.company,
      category: item.category,
      dosageForm: item.dosageForm,
      packDetails: item.packDetails,
      unitName: 'علبة',
      subUnitName: 'شريط',
      subUnitFactor: 2,
      subUnitPriceSyp: Math.round(item.suggestedPriceSyp / 2),
      barcode: normalizeBarcode(item.barcode),
      costSyp: item.suggestedCostSyp,
      priceSyp: item.suggestedPriceSyp,
      stock: 0,
      minStock: 10,
      expiryDate: '2028-06-01',
      batchNumber: 'CAT-01',
      updatedAt: new Date().toISOString(),
    };
    onAddFromCatalog(newMed);
    setNotice(
      tx(`تمت إضافة «${item.tradeNameAr}» إلى مخزونك.`, `Added "${medName(item)}" to your inventory.`)
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#EDF7F2]">
            {tx('الكتالوج — المرجع الدوائي السوري', 'Catalog — Syrian Drug Reference')}
          </h1>
          <p className="text-xs text-[#8FAEA0] mt-0.5 tabular-nums">
            {tx(
              `${catalogItems.length} صنف مرجعي (افاميا، ابن الهيثم، التراميديكا، بيليزا، فارمكس وغيرها) · ${missingCount} غير مضاف لمخزونك`,
              `${catalogItems.length} reference medicines (Avamia, Ibn Al-Haytham, Ultramedica, Belleza, Pharmax & more) · ${missingCount} not in stock`
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7A9A8C] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label={tx('ابحث في المرجع الدوائي', 'Search drug reference')}
            placeholder={tx(
              'ابحث في المرجع الدوائي بالاسم أو الباركود...',
              'Search drug reference by name or barcode...'
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full min-h-[46px] ps-10 pe-4 rounded-xl border border-[#1E332B] bg-[#0C1612] text-sm text-[#EDF7F2] placeholder:text-[#6E8D7F]"
          />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-xs font-bold whitespace-nowrap cursor-pointer"
        >
          <ScanBarcode className="w-4 h-4" />
          {tx('مسح باركود', 'Scan Barcode')}
        </button>
        <select
          aria-label={tx('تصفية حسب الشركة الصانعة', 'Filter by manufacturer')}
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="min-h-[46px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs text-[#EDF7F2] sm:max-w-[180px]"
        >
          {companies.map((c) => (
            <option key={c} value={c}>
              {c === 'الكل' ? tx('الكل', 'All') : trCompany(c)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#0C1612] border border-[#1E332B] rounded-xl w-fit" role="tablist">
        {[
          { id: 'all', label: tx(`الكل (${catalogItems.length})`, `All (${catalogItems.length})`) },
          { id: 'missing', label: tx(`غير مضاف (${missingCount})`, `Not Added (${missingCount})`) },
          {
            id: 'added',
            label: tx(
              `في مخزونك (${catalogItems.length - missingCount})`,
              `In Stock (${catalogItems.length - missingCount})`
            ),
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === t.id}
            onClick={() => setStatusFilter(t.id as 'all' | 'missing' | 'added')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              statusFilter === t.id
                ? 'bg-[#162720] text-[#34D399]'
                : 'text-[#8FAEA0] hover:text-[#EDF7F2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 bg-[#10B981]/10 border border-[#10B981]/30 text-xs text-[#6EE7B7]">
          <span>{notice}</span>
          <button type="button" aria-label={tx('إغلاق', 'Close')} onClick={() => setNotice('')} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.slice(0, 60).map((item) => {
          const added = isInInventory(item);
          const displayName = medName(item);
          const initial = displayName.trim().charAt(0).toUpperCase() || 'M';
          return (
            <div
              key={item.id}
              className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4 flex items-center gap-3 hover:border-[#2C4D40] transition-colors"
            >
              <div className="w-11 h-11 rounded-xl bg-[#13231D] border border-[#1E332B] text-[#34D399] font-bold text-base flex items-center justify-center shrink-0">
                {initial}
              </div>

              <button
                type="button"
                onClick={() => setSelected(item)}
                className="flex-1 min-w-0 text-start space-y-0.5 cursor-pointer"
              >
                <div className="text-sm font-bold text-[#EDF7F2] truncate">{displayName}</div>
                <div className="text-[11px] text-[#8FAEA0] truncate">
                  {trCompany(item.company)}
                  {item.packDetails ? (
                    <>
                      {' · '}
                      <span dir="ltr" className="inline-block font-mono text-[10px]">
                        {item.packDetails}
                      </span>
                    </>
                  ) : null}
                </div>
                <div
                  className={`text-[11px] font-medium ${
                    added ? 'text-[#34D399]' : 'text-[#60A5FA]'
                  }`}
                >
                  {added ? tx('في مخزونك', 'In your stock') : tx('غير مضاف لمخزونك', 'Not added yet')}
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {added ? (
                  <span className="inline-flex items-center gap-1 min-h-[38px] px-2.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/25 text-[#34D399] text-xs font-medium whitespace-nowrap">
                    <Check className="w-3.5 h-3.5" />
                    {tx('مضاف', 'Added')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(item)}
                    className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tx('أضف', 'Add')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={tx(`تفاصيل ${displayName}`, `Details for ${displayName}`)}
                  onClick={() => setSelected(item)}
                  className="min-h-[38px] min-w-[30px] flex items-center justify-center rounded-lg text-[#7A9A8C] hover:text-[#EDF7F2] cursor-pointer"
                >
                  <ChevronDir className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#EDF7F2]">{medName(selected)}</h2>
                <p className="text-xs text-[#8FAEA0]">
                  {isEn ? selected.tradeNameAr : selected.tradeNameEn}
                </p>
              </div>
              <button
                type="button"
                aria-label={tx('إغلاق التفاصيل', 'Close details')}
                onClick={() => setSelected(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#162720] text-[#8FAEA0] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-[#1A2D25] text-xs">
              {[
                [tx('المادة الفعالة', 'Active ingredient'), selected.activeIngredient],
                [tx('الشركة الصانعة', 'Manufacturer'), trCompany(selected.company)],
                [tx('التصنيف', 'Category'), trCategory(selected.category)],
                [tx('الشكل والعبوة', 'Form & pack'), `${trDosage(selected.dosageForm)} · ${selected.packDetails}`],
                [tx('الباركود', 'Barcode'), selected.barcode],
                [tx('الكلفة المقترحة', 'Suggested cost'), fmtSyp(selected.suggestedCostSyp)],
                [tx('سعر البيع المقترح', 'Suggested price'), fmtSyp(selected.suggestedPriceSyp)],
              ].map(([k, v]) => (
                <div key={k} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#8FAEA0]">{k}</span>
                  <span className="text-[#EDF7F2] font-medium tabular-nums text-end">{v}</span>
                </div>
              ))}
            </div>

            {!isInInventory(selected) ? (
              <button
                type="button"
                onClick={() => {
                  handleQuickAdd(selected);
                  setSelected(null);
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {tx('إضافة إلى مخزوني', 'Add to My Inventory')}
              </button>
            ) : (
              <div className="text-center text-xs text-[#34D399] font-medium py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/25">
                {tx('هذا الصنف مضاف بالفعل في مخزونك', 'This medicine is already in your inventory')}
              </div>
            )}
          </div>
        </div>
      )}

      {scannerOpen && (
        <BarcodeScannerModal
          title={tx('بحث بالباركود في الكتالوج', 'Search Catalog by Barcode')}
          subtitle={tx(
            'امسح باركود الدواء للتحقق إن كان في مخزونك أو إضافته',
            'Scan a medicine barcode to check stock or add it'
          )}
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
