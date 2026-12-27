import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CurrencyCode, Medicine, Supplier } from '../types/pharmacy';
import { useI18n } from '../i18n';
import {
  ALLOWED_INVOICE_MIMES,
  MAX_INVOICE_FILE_BYTES,
  matchExtractedItemToMedicine,
  type ExtractedInvoice,
  type ImportInvoiceConfirmItem,
  type ImportInvoiceConfirmPayload,
} from '../utils/invoiceImport';

interface InvoiceImportModalProps {
  suppliers: Supplier[];
  medicines: Medicine[];
  exchangeRate: number;
  onConfirm: (payload: ImportInvoiceConfirmPayload) => void;
  onClose: () => void;
}

type EditableRow = ImportInvoiceConfirmItem & { key: string; matchedLabel?: string };

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function defaultExpiryOneYear(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function InvoiceImportModal({
  suppliers,
  medicines,
  exchangeRate,
  onConfirm,
  onClose,
}: InvoiceImportModalProps) {
  const { tx, isEn, fmtSyp, medName, dir } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{ name: string; mimeType: string; size: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Review state
  const [supplierChoice, setSupplierChoice] = useState<string>('new');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('SYP');
  const [paidSyp, setPaidSyp] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([]);

  const toSyp = (amount: number, cur: CurrencyCode): number => {
    if (cur === 'USD') return Math.round(amount * exchangeRate);
    return Math.round(amount);
  };

  const applyExtracted = (inv: ExtractedInvoice) => {
    setInvoiceNumber(inv.invoiceNumber || '');
    setCurrency(inv.currency);
    setNotes(inv.notes || '');
    setPaidSyp(inv.paidAmount > 0 ? String(toSyp(inv.paidAmount, inv.currency)) : '');

    // Try matching supplier by name
    const cleanSup = inv.supplierName.trim().toLowerCase();
    const matchedSupplier = cleanSup
      ? suppliers.find((s) => s.name.toLowerCase().includes(cleanSup) || cleanSup.includes(s.name.toLowerCase()))
      : undefined;

    if (matchedSupplier) {
      setSupplierChoice(matchedSupplier.id);
      setSupplierName(matchedSupplier.name);
    } else {
      setSupplierChoice('new');
      setSupplierName(inv.supplierName || tx('مورّد جديد', 'New Supplier'));
    }

    const mappedRows: EditableRow[] = inv.items.map((item, idx) => {
      const matched = matchExtractedItemToMedicine(item, medicines);
      const costSyp = toSyp(item.unitCost, inv.currency);
      const suggestedSyp = item.suggestedPrice
        ? toSyp(item.suggestedPrice, inv.currency)
        : matched
          ? matched.priceSyp
          : Math.round(costSyp * 1.25);

      return {
        key: `row-${idx}-${Date.now()}`,
        include: true,
        medicineId: matched ? matched.id : null,
        matchedLabel: matched ? medName(matched) : undefined,
        tradeName: item.tradeName,
        activeIngredient: item.activeIngredient || matched?.activeIngredient || '',
        company: item.company || matched?.company || '',
        barcode: item.barcode || matched?.barcode || '',
        quantity: Math.max(1, Math.round(item.quantity)),
        unitCostSyp: costSyp,
        suggestedPriceSyp: suggestedSyp,
        expiryDate: item.expiryDate || matched?.expiryDate || defaultExpiryOneYear(),
      };
    });

    setRows(mappedRows);
    setStep('review');
  };

  const handleFile = async (file: File) => {
    setError(null);
    const mimeType = file.type.toLowerCase();
    if (!(ALLOWED_INVOICE_MIMES as readonly string[]).includes(mimeType)) {
      setError(
        tx(
          'صيغة الملف غير مدعومة. اختر ملف PDF أو صورة (JPG / PNG / WebP).',
          'Unsupported file format. Please choose a PDF or image (JPG / PNG / WebP).'
        )
      );
      return;
    }
    if (file.size > MAX_INVOICE_FILE_BYTES) {
      setError(
        tx(
          'حجم الملف يتجاوز 10 ميغابايت. اختر ملفاً أصغر.',
          'File size exceeds 10 MB. Please select a smaller file.'
        )
      );
      return;
    }

    setSelectedFile({ name: file.name, mimeType, size: file.size });
    setLoading(true);

    try {
      const dataBase64 = await fileToBase64(file);
      const resp = await fetch('/api/import-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mimeType, dataBase64 }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        invoice?: ExtractedInvoice;
        error?: string;
        errorEn?: string;
      };

      if (!resp.ok || !payload.invoice) {
        setError(
          isEn
            ? payload.errorEn || payload.error || 'Could not extract invoice data.'
            : payload.error || payload.errorEn || 'تعذر استخراج بيانات الفاتورة.'
        );
        return;
      }

      if (payload.invoice.items.length === 0) {
        setError(
          tx(
            'لم يتم العثور على أصناف دوائية واضحة في الملف. تأكد من وضوح الصورة وحاول مجدداً.',
            'No clear medicine line items were found. Try a clearer image or PDF.'
          )
        );
        return;
      }

      applyExtracted(payload.invoice);
    } catch {
      setError(
        tx(
          'تعذر الاتصال بالخادم لتحليل الفاتورة. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.',
          'Could not reach the server to analyze the invoice. Check your connection and try again.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const updateRow = (key: string, patch: Partial<EditableRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const includedRows = rows.filter((r) => r.include && r.tradeName.trim() && r.quantity > 0);
  const grandTotalSyp = includedRows.reduce((s, r) => s + r.quantity * Math.max(0, r.unitCostSyp), 0);
  const parsedPaidSyp = Math.max(0, Number(paidSyp) || 0);

  const handleConfirm = () => {
    setError(null);
    if (includedRows.length === 0) {
      setError(tx('فعّل صنفاً واحداً على الأقل للاستيراد.', 'Enable at least one line item to import.'));
      return;
    }
    const finalSupplierName =
      supplierChoice === 'new'
        ? supplierName.trim() || tx('مورّد جديد', 'New Supplier')
        : suppliers.find((s) => s.id === supplierChoice)?.name || supplierName.trim();

    onConfirm({
      supplierId: supplierChoice === 'new' ? null : supplierChoice,
      supplierName: finalSupplierName,
      invoiceNumber: invoiceNumber.trim(),
      paidSyp: parsedPaidSyp,
      notes: notes.trim(),
      items: includedRows.map(({ key: _k, matchedLabel: _m, ...rest }) => rest),
    });
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={tx('استيراد فاتورة مشتريات من PDF أو صورة', 'Import purchase invoice from PDF or image')}
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0B1410] border border-[#1E332B] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#1E332B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#34D399] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm sm:text-base text-[#EDF7F2] truncate">
                {tx('استيراد فاتورة مشتريات (PDF / صورة)', 'Import Purchase Invoice (PDF / Image)')}
              </h2>
              <p className="text-[11px] text-[#7FA092] truncate">
                {step === 'upload'
                  ? tx(
                      'ارفع فاتورة المستودع ليقرأ الأصناف والكميات والأسعار وتراجعها قبل الحفظ',
                      'Upload a supplier invoice to extract items, quantities, and prices for review'
                    )
                  : tx(
                      'راجع البيانات المستخرجة وعدّل أي حقل قبل ترحيلها إلى المخزون',
                      'Review and edit extracted data before posting to inventory'
                    )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('إغلاق', 'Close')}
            className="w-9 h-9 rounded-xl border border-[#1E332B] bg-[#0F1B16] text-[#A7C4B8] hover:text-[#EDF7F2] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {step === 'upload' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFile(file);
                }}
                onClick={() => !loading && inputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition cursor-pointer ${
                  dragging
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-[#254036] bg-[#0E1914] hover:border-[#10B981]/60'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />

                {loading ? (
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-10 h-10 text-[#34D399] animate-spin" />
                    <div className="font-bold text-sm text-[#EDF7F2]">
                      {tx('جارٍ قراءة الفاتورة واستخراج الأصناف...', 'Reading invoice and extracting items...')}
                    </div>
                    {selectedFile && (
                      <div className="text-xs text-[#7FA092] truncate max-w-full">{selectedFile.name}</div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/30 flex items-center justify-center text-[#34D399]">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <div className="font-bold text-sm text-[#EDF7F2]">
                        {tx('اضغط لاختيار ملف أو اسحبه إلى هنا', 'Click to choose a file or drag it here')}
                      </div>
                      <div className="text-xs text-[#7FA092]">
                        {tx(
                          'يدعم PDF، JPG، PNG، WebP — بحد أقصى 10 ميغابايت',
                          'Supports PDF, JPG, PNG, WebP — max 10 MB'
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 pt-2 text-[11px] text-[#A7C4B8]">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 py-1">
                        <FileText className="w-3.5 h-3.5 text-[#34D399]" />
                        PDF
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 py-1">
                        <ImageIcon className="w-3.5 h-3.5 text-[#34D399]" />
                        JPG / PNG / WebP
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#1E332B] bg-[#0E1914] p-3.5 text-xs text-[#A7C4B8] leading-relaxed">
                {tx(
                  'ملاحظة: يتم استخراج البيانات للمراجعة فقط ولا تُعدَّل الكميات أو الأسعار أو حساب المورّد إلا بعد ضغطك على زر «اعتماد وترحيل الفاتورة».',
                  'Note: Extracted data is shown for review only. Stock, prices, and supplier balances are updated only after you confirm.'
                )}
              </div>
            </div>
          )}

          {step === 'review' && (
            <div className="space-y-4">
              {/* Invoice Header Fields */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-[#1E332B] bg-[#0E1914] p-3.5">
                <label className="block space-y-1 text-xs">
                  <span className="text-[#7FA092] font-semibold">{tx('المورّد', 'Supplier')}</span>
                  <select
                    value={supplierChoice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSupplierChoice(val);
                      if (val !== 'new') {
                        const found = suppliers.find((s) => s.id === val);
                        if (found) setSupplierName(found.name);
                      }
                    }}
                    className="w-full h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs text-[#EDF7F2]"
                  >
                    <option value="new">{tx('+ إنشاء مورّد جديد', '+ Create new supplier')}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                {supplierChoice === 'new' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#7FA092] font-semibold">{tx('اسم المورّد الجديد', 'New supplier name')}</span>
                    <input
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs text-[#EDF7F2]"
                    />
                  </label>
                )}

                <label className="block space-y-1 text-xs">
                  <span className="text-[#7FA092] font-semibold">{tx('رقم الفاتورة', 'Invoice #')}</span>
                  <input
                    dir="ltr"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="PUR-..."
                    className="w-full h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs font-mono text-[#EDF7F2]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="text-[#7FA092] font-semibold">
                    {tx('المبلغ المدفوع (ل.س)', 'Paid amount (SYP)')}
                  </span>
                  <input
                    dir="ltr"
                    type="number"
                    min={0}
                    value={paidSyp}
                    onChange={(e) => setPaidSyp(e.target.value)}
                    placeholder="0"
                    className="w-full h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs font-mono text-[#EDF7F2]"
                  />
                </label>

                <label className="block space-y-1 text-xs sm:col-span-2 lg:col-span-4">
                  <span className="text-[#7FA092] font-semibold">
                    {tx('ملاحظات', 'Notes')}{' '}
                    <span className="font-normal text-[#5E7E70]">
                      ({tx('العملة المكتشفة', 'Detected currency')}: {currency})
                    </span>
                  </span>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs text-[#EDF7F2]"
                  />
                </label>
              </div>

              {/* Extracted Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#EDF7F2]">
                    {tx(`الأصناف المستخرجة (${rows.length})`, `Extracted items (${rows.length})`)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('upload');
                      setError(null);
                    }}
                    className="text-[11px] font-semibold text-[#34D399] hover:underline cursor-pointer"
                  >
                    {tx('رفع ملف آخر', 'Upload another file')}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {rows.map((row) => {
                    const matched = Boolean(row.medicineId);
                    return (
                      <div
                        key={row.key}
                        className={`rounded-xl border p-3 space-y-2.5 transition ${
                          row.include
                            ? 'border-[#1E332B] bg-[#0E1914]'
                            : 'border-[#17261F] bg-[#0A110E] opacity-55'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#EDF7F2] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.include}
                              onChange={(e) => updateRow(row.key, { include: e.target.checked })}
                              className="rounded border-[#254036] accent-[#10B981]"
                            />
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                matched
                                  ? 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30'
                                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {matched ? tx('مطابق لمخزونك', 'Matched') : tx('صنف جديد', 'New item')}
                            </span>
                          </label>

                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#34D399] tabular-nums">
                              {fmtSyp(row.quantity * Math.max(0, row.unitCostSyp))}
                            </span>
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                              aria-label={tx('حذف السطر', 'Remove row')}
                              className="p-1.5 rounded-lg text-[#7FA092] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2">
                          <label className="block space-y-1 text-[11px] lg:col-span-2">
                            <span className="text-[#7FA092]">{tx('الاسم التجاري', 'Trade name')}</span>
                            <input
                              value={row.tradeName}
                              onChange={(e) => updateRow(row.key, { tradeName: e.target.value })}
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px] lg:col-span-2">
                            <span className="text-[#7FA092]">{tx('الربط بالمخزون', 'Link to inventory')}</span>
                            <select
                              value={row.medicineId || '__new__'}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === '__new__') {
                                  updateRow(row.key, { medicineId: null, matchedLabel: undefined });
                                } else {
                                  const med = medicines.find((m) => m.id === val);
                                  updateRow(row.key, {
                                    medicineId: val,
                                    matchedLabel: med ? medName(med) : undefined,
                                    suggestedPriceSyp: med ? med.priceSyp : row.suggestedPriceSyp,
                                  });
                                }
                              }}
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs text-[#EDF7F2]"
                            >
                              <option value="__new__">{tx('+ إضافة كدواء جديد', '+ Add as new medicine')}</option>
                              {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {medName(m)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-1 text-[11px]">
                            <span className="text-[#7FA092]">{tx('الكمية', 'Qty')}</span>
                            <input
                              dir="ltr"
                              type="number"
                              min={1}
                              value={row.quantity}
                              onChange={(e) =>
                                updateRow(row.key, { quantity: Math.max(1, Number(e.target.value) || 1) })
                              }
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs font-mono text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px]">
                            <span className="text-[#7FA092]">{tx('كلفة الوحدة', 'Unit cost')}</span>
                            <input
                              dir="ltr"
                              type="number"
                              min={0}
                              value={row.unitCostSyp}
                              onChange={(e) =>
                                updateRow(row.key, { unitCostSyp: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs font-mono text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px]">
                            <span className="text-[#7FA092]">{tx('سعر المبيع', 'Retail price')}</span>
                            <input
                              dir="ltr"
                              type="number"
                              min={0}
                              value={row.suggestedPriceSyp}
                              onChange={(e) =>
                                updateRow(row.key, {
                                  suggestedPriceSyp: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs font-mono text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px]">
                            <span className="text-[#7FA092]">{tx('تاريخ الصلاحية', 'Expiry date')}</span>
                            <input
                              dir="ltr"
                              type="date"
                              value={row.expiryDate}
                              onChange={(e) => updateRow(row.key, { expiryDate: e.target.value })}
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs font-mono text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px] lg:col-span-2">
                            <span className="text-[#7FA092]">{tx('الشركة', 'Company')}</span>
                            <input
                              value={row.company}
                              onChange={(e) => updateRow(row.key, { company: e.target.value })}
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs text-[#EDF7F2]"
                            />
                          </label>

                          <label className="block space-y-1 text-[11px] lg:col-span-2">
                            <span className="text-[#7FA092]">{tx('الباركود', 'Barcode')}</span>
                            <input
                              dir="ltr"
                              value={row.barcode}
                              onChange={(e) => updateRow(row.key, { barcode: e.target.value })}
                              className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs font-mono text-[#EDF7F2]"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#1E332B] bg-[#09120E] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {step === 'review' ? (
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-[#7FA092]">{tx('الأصناف المفعّلة:', 'Selected:')} </span>
                <span className="font-mono font-bold text-[#EDF7F2]">{includedRows.length}</span>
              </div>
              <div>
                <span className="text-[#7FA092]">{tx('الإجمالي:', 'Total:')} </span>
                <span className="font-mono font-bold text-[#34D399] tabular-nums">{fmtSyp(grandTotalSyp)}</span>
              </div>
              <div>
                <span className="text-[#7FA092]">{tx('آجل للمورّد:', 'Balance due:')} </span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {fmtSyp(Math.max(0, grandTotalSyp - parsedPaidSyp))}
                </span>
              </div>
            </div>
          ) : (
            <span className="text-[11px] text-[#7FA092]">
              {tx('التحليل يتم بشكل آمن عبر الخادم', 'Secure server-side extraction')}
            </span>
          )}

          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-semibold text-[#A7C4B8] hover:text-[#EDF7F2] cursor-pointer"
            >
              {tx('إلغاء', 'Cancel')}
            </button>
            {step === 'review' && (
              <button
                type="button"
                onClick={handleConfirm}
                className="h-9 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#052318] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {tx('اعتماد وترحيل الفاتورة', 'Confirm & Post Invoice')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
