import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { tx, dir } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120C] font-bold hover:bg-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[38px] px-3 text-xs w-full' : 'min-h-[42px] px-4 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        {tx('تثبيت على الهاتف', 'Install app')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3 w-full rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#EDF7F2] text-xs font-medium hover:border-[#10B981]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#34D399]" />
          {tx('تثبيت التطبيق', 'Install app')}
        </button>

        {showIOSGuide && (
          <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#0C1612] border border-[#1E332B] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#EDF7F2]">
                  {tx('تثبيت على الشاشة الرئيسية', 'Add to Home Screen')}
                </h3>
                <button
                  type="button"
                  aria-label={tx('إغلاق', 'Close')}
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-[#A7C4B8] leading-relaxed">
                {tx(
                  '1. اضغط على زر المشاركة في متصفح Safari. 2. اختر إضافة إلى الشاشة الرئيسية ليعمل التطبيق حتى بدون إنترنت.',
                  '1. Tap Share in Safari. 2. Select Add to Home Screen so the app runs offline like a native app.'
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04140D] text-sm font-bold cursor-pointer"
              >
                {tx('حسناً', 'Got it')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
