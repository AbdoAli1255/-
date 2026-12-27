import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { Medicine } from '../types/pharmacy';
import { useI18n } from '../i18n';
import {
  EXCEL_FIELD_LABELS,
  buildPreparedExcelRows,
  downloadExcelTemplate,
  parseExcelWorkbookBuffer,
  type ExcelColumnMapping,
  type ExcelImportMode,
  type ExcelMedicineField,
  type ParsedExcelSheet,
  type PreparedExcelMedicineRow,
} from '../utils/excelImport';

interface ExcelImportModalProps {
  medicines: Medicine[];
  onConfirmImport: (rows: PreparedExcelMedicineRow[], mode: ExcelImportMode) => void;
  onClose: () => void;
}

const MAX_EXCEL_BYTES = 15 * 1024 * 1024;
const MAPPING_FIELDS: ExcelMedicineField[] = [
  'tradeNameAr',
  'tradeNameEn',
  'activeIngredient',
  'company',
  'category',
  'dosageForm',
  'barcode',
  'costSyp',
  'priceSyp',
  'stock',
  'minStock',
  'expiryDate',
  'batchNumber',
];

export function ExcelImportModal({
  medicines,
  onConfirmImport,
  onClose,
}: ExcelImportModalProps) {
  const { tx, isEn, fmtSyp, dir } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [sheet, setSheet] = useState<ParsedExcelSheet | null>(null);
  const [mapping, setMapping] = useState<ExcelColumnMapping | null>(null);
  const [mode, setMode] = useState<ExcelImportMode>('add_stock');
  const [error, setError] = useState<string | null>(null);

  const preparedRows = useMemo(() => {
    if (!sheet || !mapping) return [];
    return buildPreparedExcelRows(sheet.rows, mapping, medicines);
  }, [sheet, mapping, medicines]);

  const stats = useMemo(() => {
    const matched = preparedRows.filter((r) => Boolean(r.matchedMedicineId)).length;
    const isNew = preparedRows.length - matched;
    const effective = mode === 'new_only' ? isNew : preparedRows.length;
    return { total: preparedRows.length, matched, isNew, effective };
  }, [preparedRows, mode]);

  const handleFile = async (file: File) => {
    setError(null);
    const lower = file.name.toLowerCase();
    if (!/\.(xlsx|xls|csv)$/i.test(lower)) {
      setError(
        tx(
          'صيغة الملف غير مدعومة. اختر ملف Excel (.xlsx / .xls) أو CSV.',
          'Unsupported format. Choose an Excel (.xlsx / .xls) or CSV file.'
        )
      );
      return;
    }
    if (file.size > MAX_EXCEL_BYTES) {
      setError(
        tx('حجم الملف يتجاوز 15 ميغابايت.', 'File exceeds the 15 MB limit.')
      );
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const parsed = parseExcelWorkbookBuffer(buf);
      if (parsed.rows.length === 0 || parsed.headers.length === 0) {
        setError(
          tx('الملف فارغ أو لا يحتوي على صفوف بيانات.', 'The file is empty or has no data rows.')
        );
        return;
      }
      setFileName(file.name);
      setSheet(parsed);
      setMapping(parsed.mapping);
    } catch {
      setError(
        tx(
          'تعذر قراءة ملف Excel. تأكد أنه غير محمي بكلمة مرور وغير تالف.',
          'Could not read the Excel file. Make sure it is valid and not password-protected.'
        )
      );
    }
  };

  const handleConfirm = () => {
    if (!mapping?.tradeNameAr && !mapping?.tradeNameEn) {
      setError(
        tx('يرجى ربط عمود «الاسم التجاري» على الأقل.', 'Please map the Trade Name column first.')
      );
      return;
    }
    if (stats.effective === 0) {
      setError(
        tx('لا توجد أصناف صالحة للاستيراد وفق الخيار المحدد.', 'No items to import with the selected mode.')
      );
      return;
    }
    onConfirmImport(preparedRows, mode);
    onClose();
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={tx('استيراد ملف Excel للمخزون', 'Import Excel file to inventory')}
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0B1410] border border-[#1E332B] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#1E332B] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#34D399] shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm sm:text-base text-[#EDF7F2] truncate">
                {tx('استيراد مخزون من ملف Excel', 'Import Inventory from Excel')}
              </h2>
              <p className="text-[11px] text-[#7FA092] truncate">
                {tx(
                  'يدعم ملفات .xlsx و .xls و .csv مع تعرّف تلقائي على الأعمدة العربية والإنجليزية',
                  'Supports .xlsx, .xls, and .csv with auto-detected Arabic & English headers'
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadExcelTemplate(isEn)}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#1E332B] bg-[#0F1B16] text-xs font-semibold text-[#34D399] hover:border-[#10B981]/50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {tx('تحميل قالب Excel', 'Download Template')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={tx('إغلاق', 'Close')}
              className="w-9 h-9 rounded-xl border border-[#1E332B] bg-[#0F1B16] text-[#A7C4B8] hover:text-[#EDF7F2] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {!sheet || !mapping ? (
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
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center transition cursor-pointer ${
                  dragging
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-[#254036] bg-[#0E1914] hover:border-[#10B981]/60'
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-col items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#10B981]/12 border border-[#10B981]/30 flex items-center justify-center text-[#34D399]">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-[#EDF7F2]">
                      {tx('اضغط لاختيار ملف Excel أو اسحبه إلى هنا', 'Click to select an Excel file or drag it here')}
                    </div>
                    <div className="text-xs text-[#7FA092]">
                      {tx('.xlsx / .xls / .csv — يتم التحليل محلياً على جهازك بسرعة وأمان', '.xlsx / .xls / .csv — processed locally on your device')}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => downloadExcelTemplate(isEn)}
                className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-[#1E332B] bg-[#0E1914] text-xs font-semibold text-[#34D399] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {tx('تحميل قالب Excel جاهز', 'Download Excel Template')}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File info + mode */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E332B] bg-[#0E1914] p-3.5">
                <div className="text-xs space-y-0.5 min-w-0">
                  <div className="font-bold text-[#EDF7F2] truncate">{fileName}</div>
                  <div className="text-[#7FA092] tabular-nums">
                    {tx(
                      `الورقة: ${sheet.sheetName} · ${sheet.rows.length} صف · مطابق للمخزون: ${stats.matched} · جديد: ${stats.isNew}`,
                      `Sheet: ${sheet.sheetName} · ${sheet.rows.length} rows · Matched: ${stats.matched} · New: ${stats.isNew}`
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={tx('طريقة معالجة الأصناف المكررة', 'Duplicate handling mode')}
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ExcelImportMode)}
                    className="h-9 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2.5 text-xs text-[#EDF7F2]"
                  >
                    <option value="add_stock">
                      {tx('إضافة الكمية فوق المخزون الحالي', 'Add quantity to existing stock')}
                    </option>
                    <option value="replace_stock">
                      {tx('استبدال الكمية الحالية بالمستوردة', 'Replace existing stock quantity')}
                    </option>
                    <option value="new_only">
                      {tx('استيراد الأصناف الجديدة فقط', 'Import new items only')}
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setSheet(null);
                      setMapping(null);
                      setFileName('');
                      setError(null);
                    }}
                    className="h-9 px-3 rounded-lg border border-[#1E332B] bg-[#0B1410] text-xs text-[#34D399] font-semibold cursor-pointer"
                  >
                    {tx('ملف آخر', 'Change file')}
                  </button>
                </div>
              </div>

              {/* Column mapping */}
              <div className="rounded-xl border border-[#1E332B] bg-[#0E1914] p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#EDF7F2]">
                  {tx('مطابقة أعمدة الملف (تم التعرّف عليها تلقائياً)', 'Column mapping (auto-detected)')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {MAPPING_FIELDS.map((field) => {
                    const meta = EXCEL_FIELD_LABELS[field];
                    return (
                      <label key={field} className="block space-y-1 text-[11px]">
                        <span className="text-[#8AA99B]">
                          {isEn ? meta.en : meta.ar}
                          {meta.required ? ' *' : ''}
                        </span>
                        <select
                          value={mapping[field]}
                          onChange={(e) =>
                            setMapping((prev) => (prev ? { ...prev, [field]: e.target.value } : prev))
                          }
                          className="w-full h-8 rounded-lg border border-[#1E332B] bg-[#0B1410] px-2 text-xs text-[#EDF7F2]"
                        >
                          <option value="">{tx('— غير مرتبط —', '— Ignore —')}</option>
                          {sheet.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Preview Table */}
              <div className="rounded-xl border border-[#1E332B] bg-[#0E1914] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[#1E332B] text-xs font-bold text-[#EDF7F2]">
                  {tx(
                    `معاينة الأصناف (أول ${Math.min(preparedRows.length, 25)} من ${preparedRows.length})`,
                    `Preview (first ${Math.min(preparedRows.length, 25)} of ${preparedRows.length})`
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[680px]">
                    <thead className="bg-[#09120E] text-[#8AA99B] border-b border-[#1E332B]">
                      <tr>
                        <th className="text-start px-3 py-2">{tx('الحالة', 'Status')}</th>
                        <th className="text-start px-3 py-2">{tx('الدواء', 'Medicine')}</th>
                        <th className="text-start px-3 py-2">{tx('الشركة', 'Company')}</th>
                        <th className="text-start px-3 py-2">{tx('الباركود', 'Barcode')}</th>
                        <th className="text-center px-3 py-2">{tx('الكمية', 'Qty')}</th>
                        <th className="text-start px-3 py-2">{tx('التكلفة', 'Cost')}</th>
                        <th className="text-start px-3 py-2">{tx('المبيع', 'Retail')}</th>
                        <th className="text-start px-3 py-2">{tx('الصلاحية', 'Expiry')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#172821]">
                      {preparedRows.slice(0, 25).map((r, i) => (
                        <tr key={`${r.barcode}-${r.tradeNameAr}-${i}`}>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {r.matchedMedicineId ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#10B981]/15 text-[#34D399]">
                                {mode === 'new_only'
                                  ? tx('سيُتخطى', 'Skip')
                                  : tx('تحديث', 'Update')}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                                {tx('جديد', 'New')}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[#EDF7F2]">
                            {isEn ? r.tradeNameEn || r.tradeNameAr : r.tradeNameAr}
                          </td>
                          <td className="px-3 py-2 text-[#A7C4B8]">{r.company}</td>
                          <td className="px-3 py-2 font-mono text-[#7FA092]">{r.barcode || '—'}</td>
                          <td className="px-3 py-2 text-center font-mono font-bold text-[#EDF7F2]">
                            {r.stock}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#A7C4B8]">{fmtSyp(r.costSyp)}</td>
                          <td className="px-3 py-2 font-mono font-bold text-[#34D399]">{fmtSyp(r.priceSyp)}</td>
                          <td className="px-3 py-2 font-mono text-[#A7C4B8]">{r.expiryDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[#1E332B] bg-[#09120E] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#7FA092] tabular-nums">
            {sheet
              ? tx(
                  `سيتم تطبيق الاستيراد على ${stats.effective} صنفاً`,
                  `${stats.effective} items will be imported`
                )
              : tx('يدعم العربية والإنجليزية · حفظ فوري في المخزون', 'Arabic & English headers · Instant stock update')}
          </div>
          <div className="flex items-center gap-2 ms-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-semibold text-[#A7C4B8] hover:text-[#EDF7F2] cursor-pointer"
            >
              {tx('إلغاء', 'Cancel')}
            </button>
            {sheet && (
              <button
                type="button"
                onClick={handleConfirm}
                className="h-9 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#052318] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {tx(`استيراد (${stats.effective})`, `Import (${stats.effective})`)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
