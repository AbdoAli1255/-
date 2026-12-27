import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Info,
  Package,
  RotateCcw,
  Ruler,
  Settings,
  ShieldCheck,
  Tag,
  Truck,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppSection } from '../types/pharmacy';
import { useI18n } from '../i18n';

interface MoreHubViewProps {
  onNavigateSection: (section: AppSection) => void;
  onStartTour: () => void;
  unreadNotifications: number;
  pharmacyName: string;
  userLabel: string | null;
}

interface MoreGroupItem {
  label: string;
  desc: string;
  section?: AppSection;
  onClick?: () => void;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface MoreGroup {
  id: string;
  title: string;
  items: MoreGroupItem[];
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({
  onNavigateSection,
  onStartTour,
  unreadNotifications,
  pharmacyName,
  userLabel,
}) => {
  const { tx, isEn } = useI18n();
  const ChevronDir = isEn ? ChevronRight : ChevronLeft;

  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    parties: true,
    master: true,
    finance: true,
    operations: false,
    system: true,
    help: false,
  });

  const groups: MoreGroup[] = [
    {
      id: 'parties',
      title: tx('الأطراف', 'Parties'),
      items: [
        {
          label: tx('الزبائن', 'Customers'),
          desc: tx('حسابات العملاء والذمم والدفعات', 'Customer accounts, credit, and payments'),
          section: 'customers',
          icon: Users,
        },
        {
          label: tx('الموردون', 'Suppliers'),
          desc: tx('مستودعات الأدوية والأرصدة', 'Pharma warehouses and balances'),
          section: 'suppliers',
          icon: Truck,
        },
      ],
    },
    {
      id: 'master',
      title: tx('البيانات الأساسية', 'Master Data'),
      items: [
        {
          label: tx('الأصناف', 'Medicines'),
          desc: tx('قائمة الأدوية المحلية والتسعير', 'Inventory list and pricing'),
          section: 'inventory',
          icon: Package,
        },
        {
          label: tx('الشركات الصانعة', 'Manufacturers'),
          desc: tx('أفاميا، ابن الهيثم، التراميديكا، وغيرها', 'Avamia, Ibn Al-Haytham, Ultramedica & more'),
          section: 'companies',
          icon: Building2,
        },
        {
          label: tx('الوحدات', 'Units'),
          desc: tx('علبة، ظرف، شريط، أمبولة، مضغوطة', 'Box, sachet, strip, ampoule, tablet'),
          section: 'units',
          icon: Ruler,
        },
        {
          label: tx('العملات', 'Currencies'),
          desc: tx('الليرة السورية (SYP) والدولار (USD)', 'Syrian Pound (SYP) & US Dollar (USD)'),
          section: 'currencies',
          icon: DollarSign,
        },
      ],
    },
    {
      id: 'finance',
      title: tx('المالية', 'Finance'),
      items: [
        {
          label: tx('دليل الحسابات', 'Chart of Accounts'),
          desc: tx('الصناديق، المخزون، الذمم، رأس المال', 'Cashboxes, inventory, receivables, capital'),
          section: 'accounts',
          icon: BookOpen,
        },
        {
          label: tx('السندات', 'Vouchers'),
          desc: tx('سندات قبض، دفع، وتحويل نقدي', 'Receipt, payment, and cash transfers'),
          section: 'vouchers',
          icon: Wallet,
        },
        {
          label: tx('الذمم', 'Receivables'),
          desc: tx('ديون العملاء ومستحقات الموردين', 'Customer debts & supplier dues'),
          section: 'customers',
          icon: CreditCard,
        },
        {
          label: tx('المصاريف', 'Expenses'),
          desc: tx('تسجيل إيجار وكهرباء ورواتب', 'Log rent, utilities, and salaries'),
          section: 'expenses',
          icon: Tag,
        },
        {
          label: tx('فئات المصاريف', 'Expense Categories'),
          desc: tx('تنظيم بنود المصروفات التشغيلية', 'Organize operating expense groups'),
          section: 'expenses',
          icon: FolderOpen,
        },
      ],
    },
    {
      id: 'operations',
      title: tx('العمليات', 'Operations'),
      items: [
        {
          label: tx('حركات المخزون', 'Stock Movements'),
          desc: tx('سجل كل حركة دخول وخروج دوائية', 'Audit log of every stock in/out'),
          section: 'movements',
          icon: ArrowLeftRight,
        },
        {
          label: tx('المرتجعات', 'Returns'),
          desc: tx('مرتجع بيع ومرتجع شراء للمستودع', 'Sale returns and supplier returns'),
          section: 'returns',
          icon: RotateCcw,
        },
        {
          label: tx('فاتورة أول المدة', 'Opening Balance'),
          desc: tx('إدخال رصيد افتتاحي مقابل رأس المال', 'Initial stock against capital account'),
          section: 'opening',
          icon: FilePlus2,
        },
      ],
    },
    {
      id: 'system',
      title: tx('النظام والحساب', 'System & Account'),
      items: [
        {
          label: tx('المستخدمون والصلاحيات', 'Staff & Roles'),
          desc: tx('مدير، صيدلي، محاسب، كاشير', 'Manager, pharmacist, accountant, cashier'),
          section: 'users',
          icon: ShieldCheck,
        },
        {
          label: tx('الإعدادات', 'Settings'),
          desc: tx('اللغة، الفرع، الطباعة الحرارية، والمزامنة', 'Language, branch, thermal print & sync'),
          section: 'settings',
          icon: Settings,
        },
        {
          label: tx('الملف الشخصي', 'Profile'),
          desc: userLabel || tx('تسجيل الدخول بالبريد أو الهاتف', 'Sign in via email or phone'),
          section: 'profile',
          icon: User,
        },
        {
          label: tx('الإشعارات', 'Notifications'),
          desc: tx('تنبيهات الصلاحية والكمية والمزامنة', 'Expiry, low stock, and sync alerts'),
          section: 'notifications',
          icon: Bell,
          badge: unreadNotifications,
        },
      ],
    },
    {
      id: 'help',
      title: tx('المساعدة', 'Help'),
      items: [
        {
          label: tx('معلومات عنا', 'About'),
          desc: tx('تعريف عن برنامج صيدلياتي ومزاياه', 'About Saydaliyati and its features'),
          section: 'about',
          icon: Info,
        },
        {
          label: tx('الدعم الفني', 'Support'),
          desc: tx('إعادة الجولة التعريفية وإرشادات الاستخدام', 'Replay tour and usage guidance'),
          section: 'support',
          icon: HelpCircle,
        },
        {
          label: tx('الأسعار والخطط', 'Plans & Pricing'),
          desc: tx('مقارنة باقات الصيدلية الواحدة والفروع', 'Compare single-branch and multi-branch plans'),
          section: 'plans',
          icon: Tag,
        },
      ],
    },
  ];

  const toggleGroup = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#EDF7F2]">{tx('المزيد', 'More')}</h1>
          <p className="mt-0.5 text-sm text-[#A7C4B8] truncate">
            {pharmacyName} ·{' '}
            {userLabel
              ? tx(`مسجّل: ${userLabel}`, `Signed in: ${userLabel}`)
              : tx('وضع العمل المحلي (دون تسجيل)', 'Local offline mode')}
          </p>
        </div>
        <button
          type="button"
          onClick={onStartTour}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#101E19] px-3.5 py-2 text-xs font-semibold text-[#34D399] hover:border-[#10B981]/40 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
          {tx('الجولة التعريفية', 'App Tour')}
        </button>
      </div>

      <div className="space-y-3">
        {groups.map((group) => {
          const isOpen = !!expanded[group.id];
          return (
            <div
              key={group.id}
              className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]"
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-start transition hover:bg-[#101E19] cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold text-[#EDF7F2]">{group.title}</span>
                  <span className="font-mono text-xs text-[#7FA092] tabular-nums">
                    ({group.items.length})
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-[#8AA99B] transition-transform ${
                    isOpen ? 'rotate-180 text-[#34D399]' : ''
                  }`}
                />
              </button>

              {isOpen && (
                <div className="divide-y divide-[#172821] border-t border-[#172821]">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          if (item.onClick) item.onClick();
                          else if (item.section) onNavigateSection(item.section);
                        }}
                        className="flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-[#101E19] cursor-pointer min-h-[54px]"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E332B] bg-[#0A1310] text-[#34D399]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#EDF7F2]">
                              {item.label}
                            </span>
                            {typeof item.badge === 'number' && item.badge > 0 && (
                              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#8AA99B] truncate">{item.desc}</p>
                        </div>
                        <ChevronDir className="h-4 w-4 shrink-0 text-[#5C7A6D]" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
