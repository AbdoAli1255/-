import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Medicine, PharmacySettings } from '../types/pharmacy';
import {
  convertSypToUsd,
  evaluateMedicineAlerts,
  exportMedicinesToCsv,
  findMedicineByBarcode,
  formatUsd,
  matchesMedicineQuery,
  normalizeBarcode,
  parseMedicinesCsv,
  safeId,
} from '../utils/accounting';
import { MEDICINE_CATEGORIES, SYRIAN_COMPANIES } from '../data/syrianMedicines';
import { useI18n } from '../i18n';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { QuickPricingView } from './QuickPricingView';
import { ExcelImportModal } from './ExcelImportModal';
import type { ExcelImportMode, PreparedExcelMedicineRow } from '../utils/excelImport';

type FilterMode = 'all' | 'expiry' | 'low' | 'out';

interface Props {
  medicines: Medicine[];
  settings: PharmacySettings;
  initialFilter?: FilterMode;
  pendingAddBarcode?: string | null;
  onConsumePendingBarcode?: () => void;
  onSaveMedicine: (med: Medicine, isNew: boolean) => void;
  onDeleteMedicine: (id: string) => void;
  onImportMedicines: (meds: Medicine[]) => void;
  onExcelImport: (rows: PreparedExcelMedicineRow[], mode: ExcelImportMode) => void;
  onUpdatePrice: (medicineId: string, newPriceSyp: number) => void;
  onBulkUpdatePrices: (updates: Array<{ id: string; priceSyp: number }>) => void;
}

const EMPTY_FORM = (branchId: string): Medicine => ({
  id: '',
  branchId,
  tradeNameAr: '',
  tradeNameEn: '',
  activeIngredient: '',
  company: 'يونيفارما',
  category: 'مسكنات وخافضات حرارة',
  dosageForm: 'أقراص (20)',
  packDetails: '',
  unitName: 'علبة',
  subUnitName: 'ظرف',
  subUnitFactor: 1,
  subUnitPriceSyp: 0,
  barcode: '',
  costSyp: 0,
  priceSyp: 0,
  stock: 0,
  minStock: 10,
  expiryDate: '2028-06-01',
  batchNumber: '',
  updatedAt: new Date().toISOString(),
});

export function InventoryView({
  medicines,
  settings,
  initialFilter = 'all',
  pendingAddBarcode,
  onConsumePendingBarcode,
  onSaveMedicine,
  onDeleteMedicine,
  onImportMedicines,
  onExcelImport,
  onUpdatePrice,
  onBulkUpdatePrices,
}: Props) {
  const { tx, isEn, fmtSyp, medName, trCompany, trCategory, trDosage, dir } = useI18n();

  const [subMode, setSubMode] = useState<'stock' | 'pricing'>('stock');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>(initialFilter);
  const [companyFilter, setCompanyFilter] = useState('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [form, setForm] = useState<Medicine>(() => EMPTY_FORM(settings.activeBranchId));
  const [formError, setFormError] = useState('');
  const [importFeedback, setImportFeedback] = useState('');
  const [scanMode, setScanMode] = useState<'search' | 'form' | null>(null);
  const [scanMatch, setScanMatch] = useState<Medicine | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingAddBarcode) {
      const clean = normalizeBarcode(pendingAddBarcode);
      setSubMode('stock');
      setEditing(null);
      setForm({ ...EMPTY_FORM(settings.activeBranchId), barcode: clean });
      setFormError('');
      setScanMatch(null);
      setModalOpen(true);
      onConsumePendingBarcode?.();
    }
  }, [pendingAddBarcode, settings.activeBranchId, onConsumePendingBarcode]);

  const stats = useMemo(() => {
    let expiry = 0;
    let low = 0;
    let out = 0;
    for (const m of medicines) {
      const a = evaluateMedicineAlerts(m, settings.expiryWarningDays);
      if (a.expiryStatus === 'expired' || a.expiryStatus === 'expiring_soon') expiry++;
      if (a.stockStatus === 'low') low++;
      if (a.stockStatus === 'out') out++;
    }
    return { total: medicines.length, expiry, low, out };
  }, [medicines, settings.expiryWarningDays]);

  const companies = useMemo(() => {
    const all = new Set([...SYRIAN_COMPANIES, ...medicines.map((m) => m.company)]);
    return ['الكل', ...Array.from(all).filter(Boolean).sort((a, b) => a.localeCompare(b, isEn ? 'en' : 'ar'))];
  }, [medicines, isEn]);

  const filtered = useMemo(() => {
    return medicines.filter((m) => {
      if (companyFilter !== 'الكل' && m.company !== companyFilter) return false;
      if (!matchesMedicineQuery(m, query)) return false;
      const a = evaluateMedicineAlerts(m, settings.expiryWarningDays);
      if (filter === 'expiry') return a.expiryStatus !== 'ok';
      if (filter === 'low') return a.stockStatus === 'low';
      if (filter === 'out') return a.stockStatus === 'out';
      return true;
    });
  }, [medicines, companyFilter, query, filter, settings.expiryWarningDays]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM(settings.activeBranchId));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (med: Medicine) => {
    setEditing(med);
    setForm({
      ...EMPTY_FORM(settings.activeBranchId),
      ...med,
    });
    setFormError('');
    setModalOpen(true);
  };

  const duplicateBarcodeMed = useMemo(() => {
    const clean = normalizeBarcode(form.barcode);
    if (!clean) return undefined;
    return medicines.find(
      (m) => m.id !== editing?.id && normalizeBarcode(m.barcode) === clean
    );
  }, [medicines, form.barcode, editing?.id]);

  const handleScanDetected = (rawCode: string) => {
    const code = normalizeBarcode(rawCode);
    const mode = scanMode;
    setScanMode(null);
    if (!code) return;

    if (mode === 'form') {
      setForm((prev) => ({ ...prev, barcode: code }));
      return;
    }

    const found = findMedicineByBarcode(medicines, code);
    if (found) {
      setQuery(code);
      setFilter('all');
      setCompanyFilter('الكل');
      setScanMatch(found);
      setImportFeedback(
        tx(
          `تم العثور على «${found.tradeNameAr}» بالباركود ${code}.`,
          `Found "${medName(found)}" by barcode ${code}.`
        )
      );
    } else {
      setEditing(null);
      setForm({ ...EMPTY_FORM(settings.activeBranchId), barcode: code });
      setFormError('');
      setScanMatch(null);
      setModalOpen(true);
      setImportFeedback(
        tx(
          `باركود جديد (${code}) — أكمل بيانات الدواء لحفظه في المخزون.`,
          `New barcode (${code}) — complete details to save this medicine.`
        )
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.tradeNameAr.trim()) {
      setFormError(tx('الاسم التجاري بالعربية مطلوب.', 'Arabic trade name is required.'));
      return;
    }
    if (form.priceSyp < 0 || form.costSyp < 0 || form.stock < 0) {
      setFormError(tx('الأسعار والكميات يجب أن تكون أرقاماً غير سالبة.', 'Prices and quantities must be non-negative.'));
      return;
    }
    const medToSave: Medicine = {
      ...form,
      id: editing ? editing.id : safeId('med'),
      tradeNameAr: form.tradeNameAr.trim(),
      tradeNameEn: form.tradeNameEn.trim(),
      activeIngredient: form.activeIngredient.trim(),
      barcode: normalizeBarcode(form.barcode),
      company: form.company.trim() || 'محلي',
      subUnitFactor: Math.max(1, Number(form.subUnitFactor) || 1),
      updatedAt: new Date().toISOString(),
    };
    onSaveMedicine(medToSave, !editing);
    setScanMatch(null);
    setModalOpen(false);
  };

  const handleExport = () => {
    const csv = exportMedicinesToCsv(medicines);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syrian-medicines-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const { medicines: imported, skipped } = parseMedicinesCsv(text, settings.activeBranchId);
      if (imported.length > 0) {
        onImportMedicines(imported);
        setImportFeedback(
          tx(
            `تم استيراد ${imported.length} صنفاً بنجاح${skipped ? ` (تخطي ${skipped})` : ''}.`,
            `Imported ${imported.length} items${skipped ? ` (skipped ${skipped})` : ''}.`
          )
        );
      } else {
        setImportFeedback(
          tx(
            'لم يتم العثور على أصناف صالحة في الملف. يرجى استخدام نفس أعمدة ملف التصدير.',
            'No valid items found. Please use the same columns as the exported CSV.'
          )
        );
      }
      if (fileRef.current) fileRef.current.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#EDF7F2]">{tx('أدويتي', 'My Inventory')}</h1>
          <p className="text-xs text-[#8AA99B] mt-0.5 tabular-nums">
            {tx(
              `${stats.total} صنف مسجل في مخزونك · تعديل الأسعار والكميات والصلاحيات`,
              `${stats.total} medicines in stock · Edit prices, quantities, and expiry`
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl border border-[#1E332B] bg-[#0C1612]">
            <button
              type="button"
              onClick={() => setSubMode('stock')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                subMode === 'stock'
                  ? 'bg-[#10B981] text-[#04120C]'
                  : 'text-[#8AA99B] hover:text-[#EDF7F2]'
              }`}
            >
              {tx('المخزون', 'Stock')}
            </button>
            <button
              type="button"
              onClick={() => setSubMode('pricing')}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                subMode === 'pricing'
                  ? 'bg-[#10B981] text-[#04120C]'
                  : 'text-[#8AA99B] hover:text-[#EDF7F2]'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              {tx('تسعير سريع', 'Quick Pricing')}
            </button>
          </div>
          {subMode === 'stock' && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {tx('إضافة دواء', 'Add Medicine')}
            </button>
          )}
        </div>
      </div>

      {subMode === 'pricing' ? (
        <QuickPricingView
          medicines={medicines}
          settings={settings}
          onUpdatePrice={onUpdatePrice}
          onBulkUpdatePrices={onBulkUpdatePrices}
        />
      ) : (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => setExcelModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/12 text-xs font-bold text-[#34D399] hover:bg-[#10B981]/20 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {tx('استيراد Excel', 'Import Excel')}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-medium text-[#EDF7F2] hover:border-[#10B981]/45 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#34D399]" />
              {tx('استيراد CSV', 'Import CSV')}
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-medium text-[#EDF7F2] hover:border-[#10B981]/45 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#34D399]" />
              {tx('تصدير CSV', 'Export CSV')}
            </button>
          </div>

          {importFeedback && (
            <div className="flex items-center justify-between gap-3 bg-[#10B981]/12 border border-[#10B981]/35 text-[#6EE7B7] rounded-xl px-4 py-2.5 text-xs">
              <span className="tabular-nums">{importFeedback}</span>
              <div className="flex items-center gap-2 shrink-0">
                {scanMatch && (
                  <button
                    type="button"
                    onClick={() => openEdit(scanMatch)}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#10B981] text-[#04120C] font-bold cursor-pointer"
                  >
                    {tx('تعديل الصنف', 'Edit item')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={tx('إخفاء الرسالة', 'Dismiss message')}
                  onClick={() => {
                    setImportFeedback('');
                    setScanMatch(null);
                  }}
                  className="p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row gap-3">
            <div
              className="flex items-center gap-1 p-1 bg-[#0C1612] border border-[#1E332B] rounded-xl overflow-x-auto shrink-0"
              role="tablist"
            >
              {[
                { id: 'all', label: tx(`الكل (${stats.total})`, `All (${stats.total})`) },
                { id: 'expiry', label: tx(`منتهي / قريب (${stats.expiry})`, `Expiry (${stats.expiry})`) },
                { id: 'low', label: tx(`نقص كمية (${stats.low})`, `Low (${stats.low})`) },
                { id: 'out', label: tx(`نفد (${stats.out})`, `Out (${stats.out})`) },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id as FilterMode)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#10B981] text-[#04120C]'
                      : 'text-[#8AA99B] hover:text-[#EDF7F2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#7FA092] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label={tx('بحث في المخزون', 'Search inventory')}
                  placeholder={tx(
                    'بحث بالاسم أو المادة الفعالة أو الباركود...',
                    'Search by name, ingredient, or barcode...'
                  )}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && query.trim()) {
                      const clean = normalizeBarcode(query);
                      const exact = findMedicineByBarcode(medicines, clean);
                      if (exact) {
                        e.preventDefault();
                        setQuery(clean);
                        setFilter('all');
                        setCompanyFilter('الكل');
                        setScanMatch(exact);
                        setImportFeedback(
                          tx(
                            `تم العثور على «${exact.tradeNameAr}» بالباركود ${clean}.`,
                            `Found "${medName(exact)}" by barcode ${clean}.`
                          )
                        );
                      } else if (/^\d{6,14}$/.test(clean)) {
                        e.preventDefault();
                        setEditing(null);
                        setForm({ ...EMPTY_FORM(settings.activeBranchId), barcode: clean });
                        setFormError('');
                        setScanMatch(null);
                        setModalOpen(true);
                        setImportFeedback(
                          tx(
                            `باركود جديد (${clean}) — أكمل بيانات الدواء لحفظه في المخزون.`,
                            `New barcode (${clean}) — complete details to save this medicine.`
                          )
                        );
                      }
                    }
                  }}
                  className="w-full min-h-[44px] ps-10 pe-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <button
                type="button"
                onClick={() => setScanMode('search')}
                aria-label={tx('مسح باركود الدواء', 'Scan medicine barcode')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-[#34D399] text-xs font-bold hover:bg-[#10B981]/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ScanBarcode className="w-4 h-4" />
                <span className="hidden sm:inline">{tx('مسح باركود', 'Scan')}</span>
              </button>
              <select
                aria-label={tx('تصفية حسب الشركة المصنعة', 'Filter by company')}
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs text-[#EDF7F2] focus:outline-none focus:border-[#10B981] max-w-[160px]"
              >
                {companies.map((c) => (
                  <option key={c} value={c}>
                    {c === 'الكل' ? tx('الكل', 'All') : trCompany(c)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead className="bg-[#09120E] border-b border-[#1E332B] text-xs text-[#8AA99B]">
                  <tr>
                    <th className="text-start px-4 py-3 font-semibold">
                      {tx('الدواء / المادة الفعالة', 'Medicine / Ingredient')}
                    </th>
                    <th className="text-start px-4 py-3 font-semibold">{tx('الشركة', 'Company')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{tx('التكلفة', 'Cost')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{tx('المبيع', 'Retail')}</th>
                    <th className="text-center px-4 py-3 font-semibold">{tx('الكمية', 'Stock')}</th>
                    <th className="text-start px-4 py-3 font-semibold">{tx('الصلاحية', 'Expiry')}</th>
                    <th className="text-center px-4 py-3 font-semibold">{tx('إجراءات', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#172821]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#8AA99B]">
                        {tx('لا توجد أصناف مطابقة للتصفية الحالية.', 'No medicines match the current filter.')}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((med) => {
                      const alert = evaluateMedicineAlerts(med, settings.expiryWarningDays);
                      return (
                        <tr key={med.id} className="hover:bg-[#101E19] transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-bold text-[#EDF7F2]">{medName(med)}</div>
                            <div className="text-xs text-[#8AA99B]">
                              {med.activeIngredient} · {trDosage(med.dosageForm)}
                            </div>
                            {med.barcode && (
                              <div
                                dir="ltr"
                                className="text-start font-mono tabular-nums text-[10px] text-[#6B8C7E] mt-0.5"
                              >
                                {med.barcode}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#A7C4B8]">{trCompany(med.company)}</td>
                          <td className="px-4 py-3 font-mono tabular-nums text-xs text-[#8AA99B]">
                            {fmtSyp(med.costSyp)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono tabular-nums text-xs font-bold text-[#34D399]">
                              {fmtSyp(med.priceSyp)}
                            </div>
                            <div
                              dir="ltr"
                              className="text-start font-mono tabular-nums text-[10px] text-[#6B8C7E]"
                            >
                              {formatUsd(convertSypToUsd(med.priceSyp, settings.exchangeRate))}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="font-mono tabular-nums text-xs font-bold text-[#EDF7F2]">
                              {med.stock}
                            </div>
                            {alert.stockStatus === 'out' && (
                              <div className="text-[11px] font-semibold text-rose-400">
                                {tx('نفد', 'Out')}
                              </div>
                            )}
                            {alert.stockStatus === 'low' && (
                              <div className="text-[11px] font-semibold text-amber-300">
                                {tx('نقص', 'Low')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div
                              dir="ltr"
                              className="text-start font-mono tabular-nums text-xs text-[#A7C4B8]"
                            >
                              {med.expiryDate}
                            </div>
                            {alert.expiryStatus === 'expired' && (
                              <div className="text-[11px] font-semibold text-rose-400">
                                {tx('منتهي الصلاحية', 'Expired')}
                              </div>
                            )}
                            {alert.expiryStatus === 'expiring_soon' && (
                              <div className="text-[11px] font-semibold text-amber-300 tabular-nums">
                                {tx(`باقي ${alert.daysToExpiry} يوم`, `${alert.daysToExpiry} days left`)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                aria-label={tx(`تعديل ${medName(med)}`, `Edit ${medName(med)}`)}
                                onClick={() => openEdit(med)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] hover:text-[#34D399] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={tx(`حذف ${medName(med)}`, `Delete ${medName(med)}`)}
                                onClick={() => onDeleteMedicine(med.id)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {modalOpen && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? tx('تعديل دواء', 'Edit medicine') : tx('إضافة دواء جديد', 'Add new medicine')}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden my-auto"
          >
            <div className="px-5 py-4 border-b border-[#1E332B] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {editing ? tx('تعديل بيانات الدواء', 'Edit Medicine') : tx('إضافة دواء جديد', 'Add New Medicine')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setModalOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[68vh] overflow-y-auto">
              <Field label={tx('الاسم التجاري (عربي) *', 'Trade name (Arabic) *')}>
                <input
                  type="text"
                  required
                  value={form.tradeNameAr}
                  onChange={(e) => setForm({ ...form, tradeNameAr: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label={tx('الاسم التجاري (إنجليزي)', 'Trade name (English)')}>
                <input
                  type="text"
                  dir="ltr"
                  value={form.tradeNameEn}
                  onChange={(e) => setForm({ ...form, tradeNameEn: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label={tx('المادة الفعالة', 'Active ingredient')}>
                  <input
                    type="text"
                    value={form.activeIngredient}
                    onChange={(e) => setForm({ ...form, activeIngredient: e.target.value })}
                    className={INPUT_CLS}
                  />
                </Field>
              </div>
              <Field label={tx('الشركة المصنعة', 'Manufacturer')}>
                <input
                  list="syrian-companies-list"
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className={INPUT_CLS}
                />
                <datalist id="syrian-companies-list">
                  {SYRIAN_COMPANIES.map((c) => (
                    <option key={c} value={c}>
                      {trCompany(c)}
                    </option>
                  ))}
                </datalist>
              </Field>
              <Field label={tx('التصنيف', 'Category')}>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className={INPUT_CLS}
                >
                  {MEDICINE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {trCategory(c)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tx('الشكل الصيدلاني', 'Dosage form')}>
                <input
                  type="text"
                  value={form.dosageForm}
                  onChange={(e) => setForm({ ...form, dosageForm: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label={tx('الباركود', 'Barcode')}>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    dir="ltr"
                    placeholder="621..."
                    className={`${INPUT_CLS} font-mono text-start`}
                  />
                  <button
                    type="button"
                    aria-label={tx('مسح الباركود بالكاميرا', 'Scan barcode with camera')}
                    onClick={() => setScanMode('form')}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-[#34D399] hover:bg-[#10B981]/25 shrink-0 cursor-pointer"
                  >
                    <ScanBarcode className="w-4 h-4" />
                  </button>
                </div>
                {duplicateBarcodeMed && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    {tx(
                      `تنبيه: مستخدم مسبقاً للدواء «${duplicateBarcodeMed.tradeNameAr}»`,
                      `Warning: Already used by "${medName(duplicateBarcodeMed)}"`
                    )}
                  </p>
                )}
              </Field>
              <Field label={tx('سعر التكلفة (ل.س)', 'Cost price (SYP)')}>
                <input
                  type="number"
                  min={0}
                  value={form.costSyp}
                  onChange={(e) => setForm({ ...form, costSyp: Number(e.target.value) || 0 })}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </Field>
              <Field label={tx('سعر المبيع (ل.س)', 'Retail price (SYP)')}>
                <input
                  type="number"
                  min={0}
                  value={form.priceSyp}
                  onChange={(e) => setForm({ ...form, priceSyp: Number(e.target.value) || 0 })}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </Field>
              <Field label={tx('الوحدة الأساسية (علبة)', 'Base unit (Box)')}>
                <input
                  type="text"
                  value={form.unitName || 'علبة'}
                  onChange={(e) => setForm({ ...form, unitName: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label={tx('الوحدة الفرعية (ظرف / شريط)', 'Sub-unit (Strip / Sachet)')}>
                <input
                  type="text"
                  value={form.subUnitName || ''}
                  onChange={(e) => setForm({ ...form, subUnitName: e.target.value })}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label={tx('معامل التحويل (كم فرعي بالعلبة)', 'Units per box')}>
                <input
                  type="number"
                  min={1}
                  value={form.subUnitFactor || 1}
                  onChange={(e) =>
                    setForm({ ...form, subUnitFactor: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className={`${INPUT_CLS} font-mono`}
                />
              </Field>
              <Field label={tx('سعر الوحدة الفرعية (ل.س)', 'Sub-unit price (SYP)')}>
                <input
                  type="number"
                  min={0}
                  value={form.subUnitPriceSyp || 0}
                  onChange={(e) =>
                    setForm({ ...form, subUnitPriceSyp: Number(e.target.value) || 0 })
                  }
                  className={`${INPUT_CLS} font-mono`}
                />
              </Field>
              <Field label={tx('الكمية الحالية', 'Current stock')}>
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: Number(e.target.value) || 0 })}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </Field>
              <Field label={tx('حد التنبيه الأدنى', 'Low stock threshold')}>
                <input
                  type="number"
                  min={0}
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) || 0 })}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </Field>
              <Field label={tx('تاريخ انتهاء الصلاحية', 'Expiry date')}>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className={`${INPUT_CLS} font-mono`}
                />
              </Field>
              <Field label={tx('رقم التشغيلة (Batch)', 'Batch number')}>
                <input
                  type="text"
                  value={form.batchNumber}
                  onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                  dir="ltr"
                  className={`${INPUT_CLS} font-mono text-start`}
                />
              </Field>
            </div>

            {formError && (
              <div className="px-5 pb-2 text-xs text-rose-300 font-medium">{formError}</div>
            )}

            <div className="px-5 py-4 border-t border-[#1E332B] flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold hover:bg-[#34D399] cursor-pointer"
              >
                {tx('حفظ الدواء', 'Save Medicine')}
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-5 rounded-xl border border-[#1E332B] text-sm font-medium text-[#EDF7F2] hover:bg-[#162720] cursor-pointer"
              >
                {tx('إلغاء', 'Cancel')}
              </button>
            </div>
          </form>
        </div>
      )}

      {excelModalOpen && (
        <ExcelImportModal
          medicines={medicines}
          onConfirmImport={(rows, mode) => {
            onExcelImport(rows, mode);
            setImportFeedback(
              tx(
                `تمت معالجة استيراد Excel (${rows.length} صف) وتحديث المخزون بنجاح.`,
                `Processed Excel import (${rows.length} rows) and updated inventory.`
              )
            );
          }}
          onClose={() => setExcelModalOpen(false)}
        />
      )}

      {scanMode && (
        <BarcodeScannerModal
          title={
            scanMode === 'form'
              ? tx('قراءة باركود الصنف', 'Scan Item Barcode')
              : tx('بحث أو إضافة بالباركود', 'Search or Add by Barcode')
          }
          subtitle={
            scanMode === 'form'
              ? tx(
                  'وجّه الكاميرا نحو باركود علبة الدواء ليُدرج تلقائياً في الحقل',
                  'Point the camera at the barcode to fill the field automatically'
                )
              : tx(
                  'إن كان الدواء موجوداً سيظهر فوراً، وإن كان جديداً ستُفتح نافذة الإضافة',
                  'Existing items open immediately; new barcodes open the add form'
                )
          }
          onDetected={handleScanDetected}
          onClose={() => setScanMode(null)}
        />
      )}
    </div>
  );
}

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#A7C4B8] mb-1">{label}</label>
      {children}
    </div>
  );
}
