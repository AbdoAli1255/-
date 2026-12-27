import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  FilePlus2,
  Package,
  Receipt,
  ScanBarcode,
  ShoppingCart,
  Stethoscope,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppSection, ReportId } from '../types/pharmacy';
import { useI18n } from '../i18n';

interface SectionsHubViewProps {
  onNavigateSection: (section: AppSection) => void;
  onOpenReport: (reportId: ReportId) => void;
  onOpenScanner: () => void;
  stats: {
    purchasesCount: number;
    movementsCount: number;
    vouchersCount: number;
    debtsCount: number;
    salesCount: number;
    expiringCount: number;
    prescriptionsCount: number;
  };
}

interface ReportCardDef {
  id: ReportId;
  labelAr: string;
  labelEn: string;
  subAr: string;
  subEn: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}

const REPORT_CARDS: ReportCardDef[] = [
  {
    id: 'sales',
    labelAr: 'المبيعات',
    labelEn: 'Sales',
    subAr: 'فواتير البيع اليومية',
    subEn: 'Daily sales invoices',
    icon: Receipt,
    accent: 'text-[#34D399] bg-[#10B981]/12 border-[#10B981]/25',
  },
  {
    id: 'profit',
    labelAr: 'الأرباح',
    labelEn: 'Profit',
    subAr: 'الهامش وصافي الربح',
    subEn: 'Margin & net profit',
    icon: TrendingUp,
    accent: 'text-emerald-300 bg-emerald-500/12 border-emerald-500/25',
  },
  {
    id: 'purchases',
    labelAr: 'المشتريات',
    labelEn: 'Purchases',
    subAr: 'توريد المستودعات',
    subEn: 'Supplier deliveries',
    icon: ShoppingCart,
    accent: 'text-sky-300 bg-sky-500/12 border-sky-500/25',
  },
  {
    id: 'inventory',
    labelAr: 'المخزون',
    labelEn: 'Inventory',
    subAr: 'الأرصدة والقيمة',
    subEn: 'Balances & stock value',
    icon: Package,
    accent: 'text-teal-300 bg-teal-500/12 border-teal-500/25',
  },
  {
    id: 'expiry',
    labelAr: 'الصلاحية',
    labelEn: 'Expiry',
    subAr: 'المنتهي والقريب',
    subEn: 'Expired & expiring soon',
    icon: CalendarClock,
    accent: 'text-amber-300 bg-amber-500/12 border-amber-500/25',
  },
  {
    id: 'stocktake',
    labelAr: 'الجرد',
    labelEn: 'Stocktake',
    subAr: 'مطابقة الكميات الفعلية',
    subEn: 'Verify actual counts',
    icon: ClipboardCheck,
    accent: 'text-cyan-300 bg-cyan-500/12 border-cyan-500/25',
  },
  {
    id: 'prescriptions',
    labelAr: 'الوصفات',
    labelEn: 'Prescriptions',
    subAr: 'سجل الوصفات الطبية',
    subEn: 'Medical Rx log',
    icon: Stethoscope,
    accent: 'text-indigo-300 bg-indigo-500/12 border-indigo-500/25',
  },
  {
    id: 'debts',
    labelAr: 'الذمم',
    labelEn: 'Debts',
    subAr: 'أرصدة العملاء والموردين',
    subEn: 'Customer & supplier dues',
    icon: Users,
    accent: 'text-rose-300 bg-rose-500/12 border-rose-500/25',
  },
];

export const SectionsHubView: React.FC<SectionsHubViewProps> = ({
  onNavigateSection,
  onOpenReport,
  onOpenScanner,
  stats,
}) => {
  const { tx, isEn } = useI18n();

  const operationsItems: Array<{
    section: AppSection;
    title: string;
    desc: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      section: 'purchases',
      title: tx('المشتريات', 'Purchases'),
      desc: tx(
        'إدخال فواتير الشراء أو استيرادها من PDF/صورة وتحديث المخزون',
        'Enter purchase invoices or import from PDF/image to update stock'
      ),
      badge: `${stats.purchasesCount}`,
      icon: ShoppingCart,
    },
    {
      section: 'opening',
      title: tx('فاتورة أول المدة', 'Opening Balance'),
      desc: tx(
        'جرد البضاعة الافتتاحي وترحيله مقابل حساب رأس المال',
        'Record initial stock inventory posted against capital'
      ),
      icon: FilePlus2,
    },
    {
      section: 'movements',
      title: tx('حركات المخزون', 'Stock Movements'),
      desc: tx(
        'سجل الدخول والخروج والترجيع والتعديلات الدوائية',
        'Log of stock in/out, returns, and adjustments'
      ),
      badge: `${stats.movementsCount}`,
      icon: ArrowLeftRight,
    },
  ];

  const financeItems: Array<{
    section: AppSection;
    title: string;
    desc: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      section: 'vouchers',
      title: tx('السندات', 'Vouchers'),
      desc: tx(
        'سندات قبض ودفع وتحويل بين الصناديق النقدية',
        'Receipt, payment, and cashbox transfer vouchers'
      ),
      badge: `${stats.vouchersCount}`,
      icon: Wallet,
    },
    {
      section: 'customers',
      title: tx('الذمم', 'Receivables'),
      desc: tx(
        'حسابات الزبائن الآجلة، الدفعات الجزئية، وأرصدة الديون',
        'Credit customers, partial payments, and balances'
      ),
      badge: stats.debtsCount > 0 ? `${stats.debtsCount}` : undefined,
      icon: BookOpen,
    },
    {
      section: 'insurance',
      title: tx('التأمين والنقابة', 'Insurance & Syndicate'),
      desc: tx(
        'إدارة مطالبات التأمين الصحي ونقابة الصيادلة وتحصيلها',
        'Track health insurance and pharmacist syndicate claims'
      ),
      icon: Stethoscope,
    },
  ];

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#EDF7F2]">{tx('الأقسام', 'Sections')}</h1>
          <p className="mt-1 text-xs sm:text-sm text-[#A7C4B8]">
            {tx(
              'الوصول السريع للعمليات اليومية والمالية والتقارير.',
              'Quick access to daily operations, finance, and reports.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#04120C] hover:bg-[#34D399] transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ScanBarcode className="h-4 w-4" />
          {tx('مسح الباركود', 'Scan Barcode')}
        </button>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#EDF7F2]">{tx('العمليات', 'Operations')}</h2>
          <span className="text-xs text-[#7FA092] tabular-nums">{tx('3 أقسام', '3 modules')}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {operationsItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.section}
                type="button"
                onClick={() => onNavigateSection(item.section)}
                className="group flex items-start gap-3.5 rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 text-start transition hover:border-[#10B981]/45 hover:bg-[#101E19] cursor-pointer min-h-[76px]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 text-[#34D399] transition group-hover:bg-[#10B981]/20">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#EDF7F2]">{item.title}</span>
                    {item.badge && (
                      <span className="font-mono text-xs text-[#7FA092] tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#8AA99B]">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#EDF7F2]">{tx('المالية', 'Finance')}</h2>
          <span className="text-xs text-[#7FA092] tabular-nums">{tx('3 أقسام', '3 modules')}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {financeItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.section}
                type="button"
                onClick={() => onNavigateSection(item.section)}
                className="group flex items-start gap-3.5 rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 text-start transition hover:border-[#10B981]/45 hover:bg-[#101E19] cursor-pointer min-h-[76px]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-300 transition group-hover:bg-sky-500/20">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#EDF7F2]">{item.title}</span>
                    {item.badge && (
                      <span className="font-mono text-xs text-[#7FA092] tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#8AA99B]">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#34D399]" />
            <h2 className="text-base font-bold text-[#EDF7F2]">{tx('التقارير', 'Reports')}</h2>
          </div>
          <span className="text-xs text-[#7FA092] tabular-nums">{tx('8 تقارير', '8 reports')}</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {REPORT_CARDS.map((card) => {
            const Icon = card.icon;
            const liveMeta =
              card.id === 'sales'
                ? tx(`${stats.salesCount} فاتورة`, `${stats.salesCount} invoices`)
                : card.id === 'purchases'
                  ? tx(`${stats.purchasesCount} فاتورة`, `${stats.purchasesCount} invoices`)
                  : card.id === 'expiry' && stats.expiringCount > 0
                    ? tx(`${stats.expiringCount} تنبيه`, `${stats.expiringCount} alerts`)
                    : card.id === 'prescriptions'
                      ? tx(`${stats.prescriptionsCount} وصفة`, `${stats.prescriptionsCount} Rx`)
                      : card.id === 'debts' && stats.debtsCount > 0
                        ? tx(`${stats.debtsCount} حساب`, `${stats.debtsCount} accounts`)
                        : isEn
                          ? card.subEn
                          : card.subAr;

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenReport(card.id)}
                className="group flex flex-col items-start gap-3 rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 text-start transition hover:border-[#10B981]/50 hover:bg-[#101E19] cursor-pointer min-h-[112px]"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border ${card.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 w-full">
                  <div className="text-sm font-bold text-[#EDF7F2]">
                    {isEn ? card.labelEn : card.labelAr}
                  </div>
                  <div className="mt-0.5 text-xs text-[#8AA99B] truncate">{liveMeta}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
