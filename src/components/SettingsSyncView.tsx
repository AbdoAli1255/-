import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Globe,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { Branch, PharmacySettings, PharmacyState, ReceiptWidth } from '../types/pharmacy';
import { safeId } from '../utils/accounting';
import { useI18n } from '../i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  state: PharmacyState;
  user: User | null;
  isOnline: boolean;
  syncBusy: boolean;
  syncMessage: string;
  onUpdateSettings: (patch: Partial<PharmacySettings>) => void;
  onAddBranch: (branch: Branch) => void;
  onOpenAuth: () => void;
  onSignOut: () => Promise<void>;
  onPushSync: () => Promise<void>;
  onPullSync: () => Promise<void>;
  onRestoreBackup: (json: PharmacyState) => void;
}

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]';

export function SettingsSyncView({
  state,
  user,
  isOnline,
  syncBusy,
  syncMessage,
  onUpdateSettings,
  onAddBranch,
  onOpenAuth,
  onSignOut,
  onPushSync,
  onPullSync,
  onRestoreBackup,
}: Props) {
  const { tx, lang, setLang, dateLocale, trCity } = useI18n();
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim()) return;
    onAddBranch({
      id: safeId('br'),
      name: branchName.trim(),
      city: branchCity.trim() || 'دمشق',
      phone: branchPhone.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setBranchName('');
    setBranchCity('');
    setBranchPhone('');
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      tx(
        'تم تحميل نسخة احتياطية كاملة على الجهاز.',
        'Full JSON backup downloaded to your device.'
      )
    );
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as PharmacyState;
        if (parsed && parsed.settings && Array.isArray(parsed.medicines)) {
          onRestoreBackup(parsed);
          setBackupNotice(
            tx('تمت استعادة النسخة الاحتياطية بنجاح.', 'Backup restored successfully.')
          );
        } else {
          setBackupNotice(
            tx(
              'الملف المختار غير صالح كنسخة احتياطية للتطبيق.',
              'The selected file is not a valid backup.'
            )
          );
        }
      } catch {
        setBackupNotice(
          tx('تعذر قراءة ملف النسخة الاحتياطية.', 'Could not read the backup file.')
        );
      }
      if (fileRef.current) fileRef.current.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="space-y-4 max-w-4xl pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#EDF7F2]">
            {tx('الفروع والمزامنة والإعدادات', 'Branches, Sync & Settings')}
          </h1>
          <p className="text-xs text-[#8AA99B] mt-0.5">
            {tx(
              'يعمل التطبيق كاملاً بدون إنترنت على الجهاز، ويزامن البيانات سحابياً بين الفروع عند توفر الشبكة',
              'Works fully offline on-device and syncs across branches whenever a connection is available.'
            )}
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Language Switcher Card */}
      <section className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[#34D399] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#EDF7F2]">
              {tx('لغة الواجهة / Language', 'App Language / لغة الواجهة')}
            </h2>
            <p className="text-xs text-[#8AA99B] mt-0.5">
              {tx(
                'يمكنك التبديل الفوري بين العربية (RTL) والإنجليزية (LTR)',
                'Switch instantly between Arabic (RTL) and English (LTR)'
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLang('ar')}
            className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold transition cursor-pointer ${
              lang === 'ar'
                ? 'border-[#10B981] bg-[#10B981] text-[#04120C]'
                : 'border-[#1E332B] bg-[#08100D] text-[#A7C4B8] hover:text-[#EDF7F2]'
            }`}
          >
            العربية (RTL)
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold transition cursor-pointer ${
              lang === 'en'
                ? 'border-[#10B981] bg-[#10B981] text-[#04120C]'
                : 'border-[#1E332B] bg-[#08100D] text-[#A7C4B8] hover:text-[#EDF7F2]'
            }`}
          >
            English (LTR)
          </button>
        </div>
      </section>

      {/* Cloud Sync card */}
      <section className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[#34D399] flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('المزامنة السحابية بين الفروع', 'Multi-Branch Cloud Sync')}
              </h2>
              <p className="text-xs text-[#8AA99B] mt-0.5">
                {isOnline
                  ? tx('الشبكة متاحة', 'Online')
                  : tx(
                      'وضع عدم الاتصال — التعديلات محفوظة محلياً',
                      'Offline — changes saved locally'
                    )}{' '}
                · {tx('تغييرات بانتظار المزامنة:', 'Pending changes:')}{' '}
                <strong className="font-mono tabular-nums text-[#EDF7F2]">
                  {state.syncQueue.length}
                </strong>
              </p>
              {state.lastSyncedAt && (
                <p className="text-[11px] text-[#6B8C7E] tabular-nums mt-0.5">
                  {tx('آخر مزامنة:', 'Last synced:')}{' '}
                  {new Date(state.lastSyncedAt).toLocaleString(dateLocale)}
                </p>
              )}
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-rose-500/40 bg-rose-500/12 text-xs font-semibold text-rose-300 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {tx('تسجيل الخروج', 'Sign Out')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {tx('تسجيل الدخول (بريد / هاتف / Google)', 'Sign In (Email / Phone / Google)')}
            </button>
          )}
        </div>

        {user && (
          <div className="pt-3 border-t border-[#172821] space-y-3">
            <div className="text-xs text-[#A7C4B8]">
              {tx('الحساب المرتبط:', 'Linked Account:')}{' '}
              <span dir="ltr" className="inline-block font-mono font-semibold text-[#34D399]">
                {user.email || user.phoneNumber || user.uid.slice(0, 8)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={syncBusy || !isOnline}
                onClick={() => void onPushSync()}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] disabled:opacity-50 cursor-pointer"
              >
                {syncBusy ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudUpload className="w-4 h-4" />
                )}
                {tx('رفع البيانات إلى السحابة', 'Push to Cloud')}
              </button>
              <button
                type="button"
                disabled={syncBusy || !isOnline}
                onClick={() => void onPullSync()}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#1E332B] bg-[#08100D] text-[#EDF7F2] text-xs font-semibold hover:border-[#10B981]/50 disabled:opacity-50 cursor-pointer"
              >
                <CloudDownload className="w-4 h-4 text-[#34D399]" />
                {tx('جلب تحديثات الفروع الأخرى', 'Pull Branch Updates')}
              </button>
            </div>
          </div>
        )}

        {syncMessage && (
          <p className="text-xs text-[#6EE7B7] font-medium bg-[#10B981]/12 border border-[#10B981]/30 rounded-xl px-3.5 py-2">
            {syncMessage}
          </p>
        )}
      </section>

      {/* Branches manager */}
      <section className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-[#EDF7F2]">
          {tx('إدارة الفروع', 'Branch Management')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {state.branches.map((b) => {
            const active = b.id === state.settings.activeBranchId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onUpdateSettings({ activeBranchId: b.id })}
                className={`text-start p-4 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-[#1E332B] bg-[#08100D] hover:border-[#10B981]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#EDF7F2]">{b.name}</span>
                  {active && (
                    <span className="text-[11px] font-bold text-[#34D399]">
                      {tx('الفرع النشط', 'Active Branch')}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#8AA99B] mt-0.5">
                  {trCity(b.city)}
                  {b.phone ? (
                    <>
                      {' · '}
                      <span dir="ltr" className="inline-block font-mono tabular-nums">
                        {b.phone}
                      </span>
                    </>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleAddBranch}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-3 border-t border-[#172821]"
        >
          <input
            type="text"
            placeholder={tx('اسم الفرع الجديد', 'New branch name')}
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
            className={`${INPUT_CLS} sm:col-span-2`}
          />
          <input
            type="text"
            placeholder={tx('المدينة', 'City')}
            value={branchCity}
            onChange={(e) => setBranchCity(e.target.value)}
            className={INPUT_CLS}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 min-h-[42px] px-3 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tx('إضافة فرع', 'Add Branch')}
          </button>
        </form>
      </section>

      {/* Pharmacy & Currency Settings */}
      <section className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-bold text-[#EDF7F2]">
          {tx(
            'إعدادات الصيدلية والعملة والطابعة الحرارية',
            'Pharmacy, Currency & Thermal Printer'
          )}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('اسم الصيدلية', 'Pharmacy Name')}
            </label>
            <input
              value={state.settings.pharmacyName}
              onChange={(e) => onUpdateSettings({ pharmacyName: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('سعر صرف الدولار (ل.س لكل 1$)', 'USD Exchange Rate (SYP per $1)')}
            </label>
            <input
              type="number"
              min={1}
              value={state.settings.exchangeRate}
              onChange={(e) =>
                onUpdateSettings({ exchangeRate: Math.max(1, Number(e.target.value) || 1) })
              }
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">{tx('العنوان', 'Address')}</label>
            <input
              value={state.settings.address}
              onChange={(e) => onUpdateSettings({ address: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('رقم الهاتف', 'Phone Number')}
            </label>
            <input
              value={state.settings.phone}
              onChange={(e) => onUpdateSettings({ phone: e.target.value })}
              dir="ltr"
              className={`${INPUT_CLS} font-mono tabular-nums text-start`}
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('رقم الترخيص', 'License Number')}
            </label>
            <input
              value={state.settings.licenseNumber}
              onChange={(e) => onUpdateSettings({ licenseNumber: e.target.value })}
              dir="ltr"
              className={`${INPUT_CLS} font-mono text-start`}
            />
          </div>
          <div>
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('عرض ورق الطابعة الحرارية', 'Thermal Receipt Width')}
            </label>
            <select
              value={state.settings.receiptWidth}
              onChange={(e) => onUpdateSettings({ receiptWidth: e.target.value as ReceiptWidth })}
              className={INPUT_CLS}
            >
              <option value="80mm">{tx('80mm (قياسي)', '80mm (Standard)')}</option>
              <option value="58mm">{tx('58mm (محمول / بلوتوث)', '58mm (Portable / Bluetooth)')}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#A7C4B8] mb-1">
              {tx('تذييل الوصل الحراري', 'Thermal Receipt Footer')}
            </label>
            <input
              value={state.settings.receiptFooter}
              onChange={(e) => onUpdateSettings({ receiptFooter: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
      </section>

      {/* Local Backup / Restore */}
      <section className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-[#EDF7F2]">
          {tx('النسخ الاحتياطي المحلي (JSON)', 'Local JSON Backup')}
        </h2>
        <p className="text-xs text-[#8AA99B]">
          {tx(
            'يمكنك حفظ نسخة كاملة من بيانات الصيدلية على الهاتف أو الحاسوب ونقلها لأي جهاز آخر بدون إنترنت.',
            'Save a complete offline backup file to your phone or computer and transfer it to any device.'
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleRestoreFile}
          />
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#1E332B] bg-[#08100D] text-xs font-semibold text-[#EDF7F2] hover:border-[#10B981]/50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#34D399]" />
            {tx('تصدير نسخة احتياطية', 'Export Backup')}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#1E332B] bg-[#08100D] text-xs font-semibold text-[#EDF7F2] hover:border-[#10B981]/50 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#34D399]" />
            {tx('استعادة من ملف', 'Restore from File')}
          </button>
        </div>
        {backupNotice && <p className="text-xs text-[#34D399] font-medium">{backupNotice}</p>}
      </section>
    </div>
  );
}
