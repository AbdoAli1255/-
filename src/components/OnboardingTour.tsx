import { useState } from 'react';
import {
  BookOpen,
  LayoutGrid,
  Menu,
  Pill,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { PrimaryTab } from '../types/pharmacy';

import { useI18n } from '../i18n';

interface Props {
  onFinish: (targetTab?: PrimaryTab) => void;
}

const TOUR_STEPS: Array<{
  tab: PrimaryTab;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  icon: typeof ShoppingBag;
}> = [
  {
    tab: 'pos',
    titleAr: 'تبويب المبيعات (نقطة البيع)',
    titleEn: 'Sales Tab (POS)',
    descAr:
      'أصدر فواتيرك بسرعة عبر تشغيل الكاميرا داخل شاشة الفاتورة مباشرةً، أو البحث بالاسم أو الباركود، مع ربط الوصفات الطبية واختيار الصندوق والعملة.',
    descEn:
      'Issue invoices fast with the inline camera barcode scanner or search by name/barcode, link prescriptions, and choose cashbox and currency.',
    icon: ShoppingBag,
  },
  {
    tab: 'inventory',
    titleAr: 'تبويب أدويتي (المخزون وتسعير سريع)',
    titleEn: 'Inventory Tab (Stock & Quick Pricing)',
    descAr:
      'اضغط «أدويتي» لإدارة الكميات وتواريخ الصلاحية والوحدات الفرعية، أو الانتقال إلى «تسعير سريع» لتحديث أسعار البيع مع هامش الربح وتنبيه البيع بأقل من الكلفة.',
    descEn:
      'Manage stock quantities, expiry dates, and sub-units, or switch to Quick Pricing to update retail prices with profit margin and below-cost warnings.',
    icon: Pill,
  },
  {
    tab: 'catalog',
    titleAr: 'تبويب الكتالوج (المرجع الدوائي)',
    titleEn: 'Catalog Tab (Drug Reference)',
    descAr:
      'ابحث في المرجع الدوائي الموحّد لشركات مثل افاميا، ابن الهيثم، التراميديكا، بيليزا، وفارمكس، وأضف أي صنف غير موجود إلى مخزونك بضغطة واحدة.',
    descEn:
      'Search the unified reference for Syrian pharma companies like Avamia, Ibn Al-Haytham, Ultramedica, Belleza, and Pharmax, and add items in one tap.',
    icon: BookOpen,
  },
  {
    tab: 'sections',
    titleAr: 'تبويب الأقسام (العمليات والمالية والتقارير)',
    titleEn: 'Sections Tab (Operations & Reports)',
    descAr:
      'افتح «الأقسام» للوصول إلى المشتريات وفاتورة أول المدة وحركات المخزون والسندات والذمم، إضافةً إلى 8 تقارير سريعة (المبيعات، الأرباح، الصلاحية، الجرد وغيرها).',
    descEn:
      'Access purchases, PDF/image invoice import, opening balance, stock movements, vouchers, debts, and 8 detailed reports.',
    icon: LayoutGrid,
  },
  {
    tab: 'more',
    titleAr: 'تبويب المزيد (الإدارة والإعدادات)',
    titleEn: 'More Tab (Admin & Settings)',
    descAr:
      'دليل الحسابات، المصاريف، المرتجعات، الوحدات والعملات، المستخدمون والصلاحيات، الإشعارات، الأسعار والخطط، وإعدادات المزامنة وتسجيل الدخول.',
    descEn:
      'Chart of accounts, expenses, returns, units & currencies, staff roles, notifications, plans, language, and cloud sync settings.',
    icon: Menu,
  },
];

export function OnboardingTour({ onFinish }: Props) {
  const { tx, isEn, dir } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const current = TOUR_STEPS[stepIndex];
  const Icon = current.icon;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tx('جولة تعريفية في صيدلياتي', 'Saydaliyati onboarding tour')}
    >
      <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-3xl overflow-hidden shadow-2xl">
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.tab}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? 'w-6 bg-[#10B981]' : 'w-1.5 bg-[#233C33]'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => onFinish()}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs text-[#8FAEA0] hover:text-[#EDF7F2] hover:bg-[#162720] cursor-pointer"
          >
            <span>{tx('تخطي', 'Skip')}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-6 py-5 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] flex items-center justify-center">
            <Icon className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-[#34D399] tabular-nums">
              {tx(
                `الخطوة ${stepIndex + 1} من ${TOUR_STEPS.length}`,
                `Step ${stepIndex + 1} of ${TOUR_STEPS.length}`
              )}
            </div>
            <h2 className="text-xl font-bold text-[#EDF7F2] text-balance">
              {isEn ? current.titleEn : current.titleAr}
            </h2>
            <p className="text-sm text-[#A7C4B8] leading-relaxed">
              {isEn ? current.descEn : current.descAr}
            </p>
          </div>
        </div>

        <div className="px-6 pb-6 flex items-center gap-2.5">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={() => setStepIndex((i) => i - 1)}
              className="min-h-[46px] px-4 rounded-xl border border-[#1E332B] text-sm font-medium text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
            >
              {tx('السابق', 'Back')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onFinish('pos');
              } else {
                setStepIndex((i) => i + 1);
              }
            }}
            className="flex-1 min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold transition-colors cursor-pointer"
          >
            {isLast ? tx('ابدأ الاستخدام', 'Get Started') : tx('التالي', 'Next')}
          </button>
        </div>
      </div>
    </div>
  );
}
