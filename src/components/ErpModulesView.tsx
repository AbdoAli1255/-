import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  HelpCircle,
  LogIn,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Wallet,
} from 'lucide-react';
import type {
  AppSection,
  PharmacyState,
  PharmacyUserRole,
  VoucherType,
} from '../types/pharmacy';
import { useI18n } from '../i18n';
import { ACCOUNT_GROUP_EN_MAP, ACCOUNT_NAME_EN_MAP } from '../i18n/maps';

interface ErpModulesViewProps {
  section: AppSection;
  state: PharmacyState;
  userEmailOrPhone: string | null;
  onBack: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onStartTour: () => void;
  onRecordOpeningInvoice: (entries: Array<{ medicineId: string; quantity: number; unitCostSyp: number }>, note: string) => void;
  onAddVoucher: (input: {
    type: VoucherType;
    amountSyp: number;
    cashboxId: string;
    targetCashboxId?: string;
    partyName: string;
    note: string;
  }) => void;
  onAddExpense: (input: { category: string; amountSyp: number; cashboxId: string; note: string }) => void;
  onAddExpenseCategory: (name: string) => void;
  onRecordReturn: (input: {
    kind: 'sale_return' | 'purchase_return';
    medicineId: string;
    quantity: number;
    partyName: string;
    reason: string;
  }) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onAddStaff: (input: { name: string; contact: string; role: PharmacyUserRole['role'] }) => void;
  onToggleStaff: (id: string) => void;
  onAddUnit: (input: { name: string; type: 'أساسية' | 'فرعية'; description: string }) => void;
  onUpdateCurrencyRate: (code: string, rateToSyp: number) => void;
}

const SECTION_TITLES: Partial<
  Record<AppSection, { titleAr: string; titleEn: string; subAr: string; subEn: string }>
> = {
  opening: {
    titleAr: 'فاتورة أول المدة',
    titleEn: 'Opening Balance Invoice',
    subAr: 'إدخال أرصدة بداية النشاط مقابل حساب رأس المال',
    subEn: 'Record initial stock balances offset against equity capital',
  },
  movements: {
    titleAr: 'حركات المخزون',
    titleEn: 'Stock Movements',
    subAr: 'تتبع دقيق لكل عملية دخول وخروج وتعديل',
    subEn: 'Track every stock in, out, and adjustment event',
  },
  vouchers: {
    titleAr: 'السندات المالية',
    titleEn: 'Financial Vouchers',
    subAr: 'سندات قبض، دفع، وتحويل بين الصناديق',
    subEn: 'Receipt, payment, and cashbox transfer vouchers',
  },
  expenses: {
    titleAr: 'المصاريف وفئاتها',
    titleEn: 'Expenses & Categories',
    subAr: 'إدارة المصاريف التشغيلية اليومية والشهرية',
    subEn: 'Manage daily and monthly operating expenses',
  },
  returns: {
    titleAr: 'المرتجعات',
    titleEn: 'Returns',
    subAr: 'مرتجع مبيعات من الزبون أو مرتجع شراء للمستودع',
    subEn: 'Customer sale returns or supplier purchase returns',
  },
  accounts: {
    titleAr: 'دليل الحسابات',
    titleEn: 'Chart of Accounts',
    subAr: 'ملخص الأرصدة المحاسبية المحسوبة تلقائياً',
    subEn: 'Automatically computed accounting balances summary',
  },
  companies: {
    titleAr: 'الشركات الصانعة',
    titleEn: 'Manufacturers',
    subAr: 'الشركات الدوائية السورية والعربية المسجلة في مخزونك',
    subEn: 'Syrian and regional pharma manufacturers in your stock',
  },
  units: {
    titleAr: 'الوحدات',
    titleEn: 'Units',
    subAr: 'وحدات القياس الأساسية والفرعية للأصناف',
    subEn: 'Base and sub-unit packaging measurements',
  },
  currencies: {
    titleAr: 'العملات وأسعار الصرف',
    titleEn: 'Currencies & Rates',
    subAr: 'الليرة السورية كعملة أساس مع سعر صرف الدولار',
    subEn: 'SYP as base currency with configurable USD exchange rate',
  },
  users: {
    titleAr: 'المستخدمون والصلاحيات',
    titleEn: 'Users & Roles',
    subAr: 'فريق العمل داخل الصيدلية والأدوار المسموحة',
    subEn: 'Pharmacy team members and assigned access roles',
  },
  profile: {
    titleAr: 'الملف الشخصي والحساب',
    titleEn: 'Profile & Account',
    subAr: 'تسجيل الدخول بالبريد الإلكتروني أو رقم الهاتف أو Google',
    subEn: 'Sign in with Email, Phone OTP, or Google',
  },
  notifications: {
    titleAr: 'الإشعارات',
    titleEn: 'Notifications',
    subAr: 'تنبيهات انتهاء الصلاحية والكمية والمزامنة السحابية',
    subEn: 'Expiry, low-stock, and cloud sync alerts',
  },
  about: {
    titleAr: 'معلومات عن صيدلياتي',
    titleEn: 'About Saydaliyati',
    subAr: 'نظام محاسبة ونقطة بيع مخصص للصيدليات السورية',
    subEn: 'POS & accounting system built for Syrian pharmacies',
  },
  support: {
    titleAr: 'الدعم الفني والمساعدة',
    titleEn: 'Support & Help',
    subAr: 'إرشادات التشغيل والجولة التعريفية السريعة',
    subEn: 'Quick usage tips and interactive onboarding tour',
  },
  plans: {
    titleAr: 'الأسعار والخطط',
    titleEn: 'Plans & Pricing',
    subAr: 'باقات مرنة لصيدلية واحدة أو عدة فروع متزامنة',
    subEn: 'Flexible tiers for single pharmacies or multi-branch chains',
  },
};

export const ErpModulesView: React.FC<ErpModulesViewProps> = ({
  section,
  state,
  userEmailOrPhone,
  onBack,
  onOpenAuth,
  onSignOut,
  onStartTour,
  onRecordOpeningInvoice,
  onAddVoucher,
  onAddExpense,
  onAddExpenseCategory,
  onRecordReturn,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAddStaff,
  onToggleStaff,
  onAddUnit,
  onUpdateCurrencyRate,
}) => {
  const {
    tx,
    isEn,
    dateLocale,
    fmtSyp,
    medName,
    trCompany,
    trRole,
    trExpenseCat,
    trUnitName,
    trUnitType,
    trCashbox,
    trCurrencyName,
  } = useI18n();

  const headerMeta = SECTION_TITLES[section];
  const headerTitle = headerMeta
    ? tx(headerMeta.titleAr, headerMeta.titleEn)
    : tx('إدارة الصيدلية', 'Pharmacy Management');
  const headerSubtitle = headerMeta ? tx(headerMeta.subAr, headerMeta.subEn) : '';
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  // Opening Balance local state
  const [openingMedId, setOpeningMedId] = useState(state.medicines[0]?.id || '');
  const [openingQty, setOpeningQty] = useState('10');
  const [openingCost, setOpeningCost] = useState('');
  const [openingNote, setOpeningNote] = useState(() => tx('رصيد افتتاحي', 'Opening balance'));

  // Voucher local state
  const [vType, setVType] = useState<VoucherType>('receipt');
  const [vAmount, setVAmount] = useState('');
  const [vCashbox, setVCashbox] = useState(state.cashboxes[0]?.id || '');
  const [vTargetBox, setVTargetBox] = useState(state.cashboxes[1]?.id || '');
  const [vParty, setVParty] = useState('');
  const [vNote, setVNote] = useState('');

  // Expense local state
  const [expCategory, setExpCategory] = useState(state.expenseCategories[0] || 'مصروفات عامة');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [newExpCat, setNewExpCat] = useState('');

  // Return local state
  const [retKind, setRetKind] = useState<'sale_return' | 'purchase_return'>('sale_return');
  const [retMedId, setRetMedId] = useState(state.medicines[0]?.id || '');
  const [retQty, setRetQty] = useState('1');
  const [retParty, setRetParty] = useState('');
  const [retReason, setRetReason] = useState('');

  // Staff local state
  const [staffName, setStaffName] = useState('');
  const [staffContact, setStaffContact] = useState('');
  const [staffRole, setStaffRole] = useState<PharmacyUserRole['role']>('صيدلي');

  // Unit local state
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<'أساسية' | 'فرعية'>('فرعية');
  const [unitDesc, setUnitDesc] = useState('');

  // Feedback banner
  const [feedback, setFeedback] = useState<string | null>(null);
  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  // Currency editing state
  const [usdDraft, setUsdDraft] = useState(String(state.settings.exchangeRate));

  const companies = useMemo(() => {
    const map = new Map<string, { count: number; totalValue: number }>();
    for (const m of state.medicines) {
      const prev = map.get(m.company) || { count: 0, totalValue: 0 };
      map.set(m.company, {
        count: prev.count + 1,
        totalValue: prev.totalValue + m.costSyp * m.stock,
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [state.medicines]);

  const accounts = useMemo(() => {
    const cashTotal = state.cashboxes.reduce((s, c) => s + c.balanceSyp, 0);
    const invTotal = state.medicines.reduce((s, m) => s + m.costSyp * m.stock, 0);
    const arTotal = state.customers.reduce((s, c) => s + Math.max(0, c.balanceSyp), 0);
    const insuranceAr = state.claims
      .filter((c) => c.status !== 'collected')
      .reduce((s, c) => s + c.amountSyp, 0);
    const apTotal = state.suppliers.reduce((s, sp) => s + Math.max(0, sp.balanceSyp), 0);
    const capitalOpening = state.purchases
      .filter((p) => p.isOpeningBalance)
      .reduce((s, p) => s + p.totalSyp, 0);
    const totalSales = state.sales.reduce((s, sl) => s + sl.totalSyp, 0);
    const totalExpenses = state.expenses.reduce((s, e) => s + e.amountSyp, 0);
    return [
      { code: '1100', name: 'النقدية والصناديق', group: 'الأصول', balance: cashTotal },
      { code: '1200', name: 'مخزون الأدوية', group: 'الأصول', balance: invTotal },
      { code: '1300', name: 'ذمم الزبائن', group: 'الأصول', balance: arTotal },
      { code: '1350', name: 'مطالبات التأمين والنقابة', group: 'الأصول', balance: insuranceAr },
      { code: '2100', name: 'ذمم الموردين', group: 'الالتزامات', balance: apTotal },
      { code: '3100', name: 'رأس المال (أول المدة)', group: 'حقوق الملكية', balance: capitalOpening },
      { code: '4100', name: 'إيرادات المبيعات', group: 'الإيرادات', balance: totalSales },
      { code: '5200', name: 'المصاريف التشغيلية', group: 'المصاريف', balance: totalExpenses },
    ];
  }, [state]);

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#EDF7F2] hover:border-[#10B981]/45 cursor-pointer"
          aria-label={tx('رجوع', 'Back')}
        >
          <BackIcon className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#EDF7F2] truncate">{headerTitle}</h1>
          {headerSubtitle && <p className="text-xs text-[#8AA99B]">{headerSubtitle}</p>}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/40 bg-[#10B981]/15 px-4 py-2.5 text-sm font-semibold text-[#34D399]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* OPENING BALANCE INVOICE */}
      {section === 'opening' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const med = state.medicines.find((m) => m.id === openingMedId);
              const qty = Number(openingQty);
              const cost = openingCost ? Number(openingCost) : med?.costSyp || 0;
              if (!med || qty <= 0 || cost < 0) return;
              onRecordOpeningInvoice(
                [{ medicineId: med.id, quantity: qty, unitCostSyp: cost }],
                openingNote
              );
              setOpeningQty('10');
              setOpeningCost('');
              flash(
                tx(
                  `تم ترحيل رصيد أول المدة لـ ${med.tradeNameAr} مقابل رأس المال`,
                  `Posted opening balance for ${medName(med)} against equity capital`
                )
              );
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#EDF7F2]">
              {tx('إضافة صنف إلى فاتورة أول المدة', 'Add Item to Opening Balance Invoice')}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">{tx('الدواء', 'Medicine')}</span>
                <select
                  value={openingMedId}
                  onChange={(e) => setOpeningMedId(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                >
                  {state.medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {medName(m)} ({trCompany(m.company)}) — {tx('الرصيد الحالي:', 'Current:')}{' '}
                      {m.stock}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">
                  {tx('الكمية الافتتاحية', 'Opening Quantity')}
                </span>
                <input
                  type="number"
                  min={1}
                  required
                  value={openingQty}
                  onChange={(e) => setOpeningQty(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 font-mono text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">
                  {tx('كلفة الوحدة (ل.س — اختياري)', 'Unit Cost (SYP — optional)')}
                </span>
                <input
                  type="number"
                  min={0}
                  placeholder={tx('تُستخدم الكلفة الحالية', 'Uses current cost')}
                  value={openingCost}
                  onChange={(e) => setOpeningCost(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 font-mono text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">{tx('البيان', 'Note')}</span>
                <input
                  type="text"
                  value={openingNote}
                  onChange={(e) => setOpeningNote(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-bold text-[#04120C] hover:bg-[#34D399] transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {tx('ترحيل مقابل رأس المال', 'Post Against Capital')}
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            <div className="border-b border-[#1E332B] px-4 py-3 text-sm font-bold text-[#EDF7F2]">
              {tx('فواتير أول المدة المسجلة', 'Posted Opening Balance Invoices')}
            </div>
            <div className="divide-y divide-[#172821]">
              {state.purchases.filter((p) => p.isOpeningBalance).length === 0 ? (
                <div className="p-6 text-center text-sm text-[#8AA99B]">
                  {tx(
                    'لم يتم تسجيل فواتير أول مدة بعد.',
                    'No opening balance invoices posted yet.'
                  )}
                </div>
              ) : (
                state.purchases
                  .filter((p) => p.isOpeningBalance)
                  .map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <div className="font-mono text-xs text-sky-300">{p.invoiceNumber}</div>
                        <div className="text-xs text-[#8AA99B]">
                          {p.itemsCount} {tx('قطعة', 'items')} ·{' '}
                          {p.notes || tx('رصيد افتتاحي', 'Opening balance')}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#EDF7F2] tabular-nums">
                        {fmtSyp(p.totalSyp)}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* STOCK MOVEMENTS */}
      {section === 'movements' && (
        <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
          {state.movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#8AA99B]">
              {tx(
                'لا توجد حركات مخزون بعد. ستظهر تلقائياً عند كل عملية بيع أو شراء أو إرجاع.',
                'No stock movements yet. They appear automatically on every sale, purchase, or return.'
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#172821]">
              {state.movements.map((mv) => {
                const label =
                  mv.type === 'sale'
                    ? tx('بيع', 'Sale')
                    : mv.type === 'purchase'
                      ? tx('شراء', 'Purchase')
                      : mv.type === 'opening'
                        ? tx('أول المدة', 'Opening')
                        : mv.type === 'return_in'
                          ? tx('مرتجع بيع', 'Sale Return')
                          : mv.type === 'return_out'
                            ? tx('مرتجع شراء', 'Purchase Return')
                            : tx('تعديل', 'Adjustment');
                const isPos = mv.quantityDelta > 0;
                return (
                  <div key={mv.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#EDF7F2] truncate">{mv.medicineName}</div>
                      <div className="text-xs text-[#8AA99B]">
                        {label} · {mv.reference} ·{' '}
                        {new Date(mv.createdAt).toLocaleString(dateLocale)}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                        isPos ? 'text-[#34D399]' : 'text-rose-400'
                      }`}
                    >
                      {isPos ? `+${mv.quantityDelta}` : mv.quantityDelta}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VOUCHERS */}
      {section === 'vouchers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {state.cashboxes.map((cb) => (
              <div key={cb.id} className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4">
                <div className="flex items-center gap-2 text-xs text-[#8AA99B]">
                  <Wallet className="h-3.5 w-3.5 text-[#34D399]" />
                  {trCashbox(cb.name)}
                </div>
                <div className="mt-1.5 font-mono text-lg font-bold text-[#EDF7F2] tabular-nums">
                  {fmtSyp(cb.balanceSyp)}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amount = Number(vAmount);
              if (!amount || amount <= 0 || !vCashbox) return;
              onAddVoucher({
                type: vType,
                amountSyp: amount,
                cashboxId: vCashbox,
                targetCashboxId: vType === 'transfer' ? vTargetBox : undefined,
                partyName:
                  vParty.trim() ||
                  (vType === 'transfer'
                    ? tx('تحويل داخلي', 'Internal Transfer')
                    : tx('طرف نقدي', 'Cash Party')),
                note: vNote.trim(),
              });
              setVAmount('');
              setVParty('');
              setVNote('');
              flash(
                tx(
                  'تم حفظ السند وتحديث رصيد الصندوق بنجاح',
                  'Voucher saved and cashbox balance updated'
                )
              );
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3"
          >
            <div className="flex flex-wrap gap-2">
              {([
                ['receipt', tx('سند قبض', 'Receipt Voucher')],
                ['payment', tx('سند دفع', 'Payment Voucher')],
                ['transfer', tx('تحويل بين صناديق', 'Cashbox Transfer')],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVType(key)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    vType === key
                      ? 'border-[#10B981] bg-[#10B981] text-[#04120C]'
                      : 'border-[#1E332B] bg-[#08100D] text-[#A7C4B8]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">
                  {tx('المبلغ (ل.س)', 'Amount (SYP)')}
                </span>
                <input
                  type="number"
                  min={1}
                  required
                  value={vAmount}
                  onChange={(e) => setVAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 font-mono text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">
                  {vType === 'transfer'
                    ? tx('من صندوق', 'From Cashbox')
                    : tx('الصندوق', 'Cashbox')}
                </span>
                <select
                  value={vCashbox}
                  onChange={(e) => setVCashbox(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                >
                  {state.cashboxes.map((cb) => (
                    <option key={cb.id} value={cb.id}>
                      {trCashbox(cb.name)}
                    </option>
                  ))}
                </select>
              </label>
              {vType === 'transfer' ? (
                <label className="block space-y-1">
                  <span className="text-xs text-[#A7C4B8]">
                    {tx('إلى صندوق', 'To Cashbox')}
                  </span>
                  <select
                    value={vTargetBox}
                    onChange={(e) => setVTargetBox(e.target.value)}
                    className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                  >
                    {state.cashboxes.map((cb) => (
                      <option key={cb.id} value={cb.id}>
                        {trCashbox(cb.name)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block space-y-1">
                  <span className="text-xs text-[#A7C4B8]">{tx('اسم الطرف', 'Party Name')}</span>
                  <input
                    type="text"
                    placeholder={tx('زبون / مورد / جهة', 'Customer / Supplier / Entity')}
                    value={vParty}
                    onChange={(e) => setVParty(e.target.value)}
                    className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                  />
                </label>
              )}
              <label className="block space-y-1">
                <span className="text-xs text-[#A7C4B8]">{tx('ملاحظة', 'Note')}</span>
                <input
                  type="text"
                  value={vNote}
                  onChange={(e) => setVNote(e.target.value)}
                  className="w-full rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-bold text-[#04120C] hover:bg-[#34D399] transition cursor-pointer"
            >
              {tx('حفظ السند', 'Save Voucher')}
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            {state.vouchers.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#8AA99B]">
                {tx('لا توجد سندات مسجلة بعد.', 'No vouchers recorded yet.')}
              </div>
            ) : (
              <div className="divide-y divide-[#172821]">
                {state.vouchers.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <div className="text-sm font-bold text-[#EDF7F2]">
                        {v.type === 'receipt'
                          ? tx('سند قبض', 'Receipt')
                          : v.type === 'payment'
                            ? tx('سند دفع', 'Payment')
                            : tx('تحويل', 'Transfer')}{' '}
                        · {v.partyName}
                      </div>
                      <div className="text-xs text-[#8AA99B]">
                        {v.voucherNumber} · {trCashbox(v.cashboxName)}
                        {v.targetCashboxName
                          ? ` ${isEn ? '→' : '←'} ${trCashbox(v.targetCashboxName)}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        v.type === 'receipt'
                          ? 'text-[#34D399]'
                          : v.type === 'payment'
                            ? 'text-rose-400'
                            : 'text-sky-300'
                      }`}
                    >
                      {fmtSyp(v.amountSyp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXPENSES */}
      {section === 'expenses' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amount = Number(expAmount);
              if (!amount || amount <= 0) return;
              onAddExpense({
                category: expCategory,
                amountSyp: amount,
                cashboxId: state.settings.activeCashboxId || state.cashboxes[0]?.id || '',
                note: expNote.trim(),
              });
              setExpAmount('');
              setExpNote('');
              flash(
                tx('تم تسجيل المصروف وخصمه من الصندوق', 'Expense recorded and deducted from cashbox')
              );
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#EDF7F2]">
              {tx('تسجيل مصروف جديد', 'Record New Expense')}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
              >
                {state.expenseCategories.map((c) => (
                  <option key={c} value={c}>
                    {trExpenseCat(c)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                placeholder={tx('المبلغ ل.س', 'Amount (SYP)')}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 font-mono text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
              />
              <input
                type="text"
                placeholder={tx('وصف مختصر', 'Short description')}
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#10B981] px-4 py-2 text-sm font-bold text-[#04120C] hover:bg-[#34D399] cursor-pointer"
            >
              {tx('حفظ المصروف', 'Save Expense')}
            </button>
          </form>

          <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#EDF7F2]">
              {tx('فئات المصاريف', 'Expense Categories')}
            </h2>
            <div className="flex flex-wrap gap-2">
              {state.expenseCategories.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1E332B] bg-[#08100D] px-3 py-1.5 text-xs text-[#EDF7F2]"
                >
                  <Tag className="h-3 w-3 text-[#34D399]" />
                  {trExpenseCat(c)}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={tx(
                  'أضف فئة جديدة (مثل: مولدة كهرباء)',
                  'Add new category (e.g., Generator Fuel)'
                )}
                value={newExpCat}
                onChange={(e) => setNewExpCat(e.target.value)}
                className="flex-1 rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newExpCat.trim()) return;
                  onAddExpenseCategory(newExpCat.trim());
                  setExpCategory(newExpCat.trim());
                  setNewExpCat('');
                  flash(tx('تمت إضافة فئة المصروف', 'Expense category added'));
                }}
                className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/15 px-4 py-2 text-xs font-bold text-[#34D399] cursor-pointer"
              >
                {tx('إضافة', 'Add')}
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
            <div className="divide-y divide-[#172821]">
              {state.expenses.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#8AA99B]">
                  {tx('لا توجد مصاريف مسجلة.', 'No expenses recorded.')}
                </div>
              ) : (
                state.expenses.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="text-sm font-bold text-[#EDF7F2]">
                        {trExpenseCat(ex.category)}
                      </div>
                      <div className="text-xs text-[#8AA99B]">
                        {ex.note || '—'} · {new Date(ex.createdAt).toLocaleDateString(dateLocale)}
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {fmtSyp(ex.amountSyp)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* RETURNS */}
      {section === 'returns' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qty = Number(retQty);
              if (!retMedId || qty <= 0) return;
              onRecordReturn({
                kind: retKind,
                medicineId: retMedId,
                quantity: qty,
                partyName:
                  retParty.trim() ||
                  (retKind === 'sale_return'
                    ? tx('زبون', 'Customer')
                    : tx('مستودع', 'Warehouse')),
                reason: retReason.trim() || tx('إرجاع دواء', 'Medicine return'),
              });
              setRetQty('1');
              setRetParty('');
              setRetReason('');
              flash(
                tx('تم تسجيل المرتجع وتعديل كمية المخزون', 'Return recorded and stock updated')
              );
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 space-y-3"
          >
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setRetKind('sale_return')}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  retKind === 'sale_return'
                    ? 'border-[#10B981] bg-[#10B981] text-[#04120C]'
                    : 'border-[#1E332B] bg-[#08100D] text-[#A7C4B8]'
                }`}
              >
                {tx('مرتجع بيع (يدخل للمخزون)', 'Sale Return (Adds to stock)')}
              </button>
              <button
                type="button"
                onClick={() => setRetKind('purchase_return')}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  retKind === 'purchase_return'
                    ? 'border-rose-400 bg-rose-500 text-white'
                    : 'border-[#1E332B] bg-[#08100D] text-[#A7C4B8]'
                }`}
              >
                {tx('مرتجع شراء (يخرج للمستودع)', 'Purchase Return (Deducts from stock)')}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={retMedId}
                onChange={(e) => setRetMedId(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2]"
              >
                {state.medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {medName(m)} ({tx('الرصيد:', 'Stock:')} {m.stock})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={retQty}
                onChange={(e) => setRetQty(e.target.value)}
                placeholder={tx('الكمية', 'Quantity')}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 font-mono text-sm text-[#EDF7F2]"
              />
              <input
                type="text"
                value={retParty}
                onChange={(e) => setRetParty(e.target.value)}
                placeholder={tx('اسم الزبون أو المستودع', 'Customer or supplier name')}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2]"
              />
              <input
                type="text"
                value={retReason}
                onChange={(e) => setRetReason(e.target.value)}
                placeholder={tx('سبب الإرجاع', 'Reason for return')}
                className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2.5 text-sm text-[#EDF7F2]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-sm font-bold text-[#04120C] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              {tx('تسجيل المرتجع', 'Record Return')}
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612] divide-y divide-[#172821]">
            {state.returns.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#8AA99B]">
                {tx('لا توجد مرتجعات مسجلة.', 'No returns recorded.')}
              </div>
            ) : (
              state.returns.map((r) => (
                <div key={r.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-bold text-[#EDF7F2]">
                      {r.medicineName} × {r.quantity}
                    </div>
                    <div className="text-xs text-[#8AA99B]">
                      {r.kind === 'sale_return'
                        ? tx('مرتجع بيع', 'Sale Return')
                        : tx('مرتجع شراء', 'Purchase Return')}{' '}
                      · {r.partyName} · {r.reason}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#EDF7F2] tabular-nums">
                    {fmtSyp(r.amountSyp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CHART OF ACCOUNTS */}
      {section === 'accounts' && (
        <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-[#1E332B] bg-[#09120E] text-xs text-[#8AA99B]">
                <tr>
                  <th className="px-4 py-3 text-start">{tx('الرمز', 'Code')}</th>
                  <th className="px-4 py-3 text-start">{tx('اسم الحساب', 'Account Name')}</th>
                  <th className="px-4 py-3 text-start">{tx('التصنيف', 'Group')}</th>
                  <th className="px-4 py-3 text-start">{tx('الرصيد', 'Balance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172821]">
                {accounts.map((acc) => (
                  <tr key={acc.code}>
                    <td className="px-4 py-3 font-mono text-xs text-[#34D399]">{acc.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#EDF7F2]">
                      {isEn ? ACCOUNT_NAME_EN_MAP[acc.code] || acc.name : acc.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#A7C4B8]">
                      {isEn ? ACCOUNT_GROUP_EN_MAP[acc.group] || acc.group : acc.group}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#EDF7F2] tabular-nums">
                      {fmtSyp(acc.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COMPANIES */}
      {section === 'companies' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map(([name, info]) => (
            <div key={name} className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 text-[#34D399]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-[#EDF7F2] truncate">{trCompany(name)}</div>
                  <div className="text-xs text-[#8AA99B] tabular-nums">
                    {info.count} {tx('صنف في مخزونك', 'items in stock')}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs border-t border-[#172821] pt-2.5">
                <span className="text-[#7FA092]">{tx('قيمة المخزون', 'Stock Value')}</span>
                <span className="font-mono font-semibold text-[#34D399] tabular-nums">
                  {fmtSyp(info.totalValue)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* UNITS */}
      {section === 'units' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!unitName.trim()) return;
              onAddUnit({ name: unitName.trim(), type: unitType, description: unitDesc.trim() });
              setUnitName('');
              setUnitDesc('');
              flash(tx('تمت إضافة الوحدة الدوائية', 'Medicine unit added'));
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 grid grid-cols-1 gap-3 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder={tx('اسم الوحدة (مثال: بخاخ)', 'Unit name (e.g., Spray)')}
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            />
            <select
              value={unitType}
              onChange={(e) => setUnitType(e.target.value as 'أساسية' | 'فرعية')}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            >
              <option value="أساسية">{tx('أساسية', 'Base')}</option>
              <option value="فرعية">{tx('فرعية', 'Sub-unit')}</option>
            </select>
            <input
              type="text"
              placeholder={tx('وصف مختصر', 'Short description')}
              value={unitDesc}
              onChange={(e) => setUnitDesc(e.target.value)}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#10B981] px-4 py-2 text-sm font-bold text-[#04120C] cursor-pointer"
            >
              {tx('إضافة وحدة', 'Add Unit')}
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {state.units.map((u) => (
              <div key={u.id} className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#EDF7F2]">{trUnitName(u.name)}</span>
                  <span
                    className={`text-xs font-semibold ${
                      u.type === 'أساسية' ? 'text-[#34D399]' : 'text-sky-300'
                    }`}
                  >
                    {trUnitType(u.type)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#8AA99B]">
                  {u.description || tx('وحدة قياس دوائية', 'Pharmaceutical packaging unit')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CURRENCIES */}
      {section === 'currencies' && (
        <div className="space-y-3">
          {state.currencies.map((cur) => (
            <div
              key={cur.code}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#EDF7F2]">{trCurrencyName(cur.name)}</span>
                  <span className="font-mono text-xs text-[#34D399]">{cur.code}</span>
                  {cur.isBase && (
                    <span className="text-xs text-sky-300">
                      {tx('العملة الأساسية', 'Base Currency')}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#8AA99B]">
                  {tx('الرمز:', 'Symbol:')} {cur.symbol}
                </div>
              </div>
              {cur.isBase ? (
                <span className="font-mono text-sm font-bold text-[#EDF7F2]">1.00 SYP</span>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={usdDraft}
                    onChange={(e) => setUsdDraft(e.target.value)}
                    className="w-32 rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 font-mono text-sm text-[#EDF7F2]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(usdDraft);
                      if (!val || val <= 0) return;
                      onUpdateCurrencyRate(cur.code, val);
                      flash(
                        tx(
                          `تم تحديث سعر صرف ${cur.code} إلى ${val.toLocaleString('en-US')} ل.س`,
                          `Updated ${cur.code} rate to ${val.toLocaleString('en-US')} SYP`
                        )
                      );
                    }}
                    className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#04120C] cursor-pointer"
                  >
                    {tx('حفظ السعر', 'Save Rate')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* USERS & ROLES */}
      {section === 'users' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!staffName.trim()) return;
              onAddStaff({
                name: staffName.trim(),
                contact: staffContact.trim() || '—',
                role: staffRole,
              });
              setStaffName('');
              setStaffContact('');
              flash(tx('تمت إضافة المستخدم للصيدلية', 'Staff member added'));
            }}
            className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-4 grid grid-cols-1 gap-3 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder={tx('الاسم الكامل', 'Full Name')}
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            />
            <input
              type="text"
              placeholder={tx('الهاتف أو البريد', 'Phone or email')}
              value={staffContact}
              onChange={(e) => setStaffContact(e.target.value)}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as PharmacyUserRole['role'])}
              className="rounded-xl border border-[#1E332B] bg-[#08100D] px-3 py-2 text-sm text-[#EDF7F2]"
            >
              <option value="مدير الصيدلية">{tx('مدير الصيدلية', 'Pharmacy Manager')}</option>
              <option value="صيدلي">{tx('صيدلي', 'Pharmacist')}</option>
              <option value="محاسب">{tx('محاسب', 'Accountant')}</option>
              <option value="كاشير">{tx('كاشير', 'Cashier')}</option>
            </select>
            <button
              type="submit"
              className="rounded-xl bg-[#10B981] px-4 py-2 text-sm font-bold text-[#04120C] cursor-pointer"
            >
              {tx('إضافة مستخدم', 'Add User')}
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612] divide-y divide-[#172821]">
            {state.staff.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 text-[#34D399]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-bold text-[#EDF7F2]">{st.name}</div>
                    <div className="text-xs text-[#8AA99B]">
                      {trRole(st.role)} · {st.contact}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleStaff(st.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    st.active
                      ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#34D399]'
                      : 'border-[#1E332B] bg-[#08100D] text-[#7FA092]'
                  }`}
                >
                  {st.active ? tx('نشط', 'Active') : tx('موقوف', 'Disabled')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PROFILE */}
      {section === 'profile' && (
        <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#EDF7F2]">{state.settings.pharmacyName}</h2>
              <p className="text-sm text-[#A7C4B8]">
                {userEmailOrPhone
                  ? `${tx('الحساب المرتبط:', 'Signed in as:')} ${userEmailOrPhone}`
                  : tx(
                      'لم يتم تسجيل الدخول بعد — بياناتك محفوظة محلياً على هذا الجهاز.',
                      'Not signed in yet — your data is stored locally on this device.'
                    )}
              </p>
            </div>
            {userEmailOrPhone ? (
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-2 text-sm font-bold text-rose-300 cursor-pointer"
              >
                {tx('تسجيل الخروج', 'Sign Out')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-bold text-[#04120C] cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                {tx('تسجيل الدخول بالبريد أو الهاتف', 'Sign In (Email / Phone)')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm border-t border-[#172821] pt-4">
            <div>
              <span className="text-[#8AA99B]">{tx('رقم الترخيص:', 'License #:')} </span>
              <span className="font-mono text-[#EDF7F2]">{state.settings.licenseNumber}</span>
            </div>
            <div>
              <span className="text-[#8AA99B]">{tx('الهاتف:', 'Phone:')} </span>
              <span dir="ltr" className="inline-block font-mono text-[#EDF7F2]">
                {state.settings.phone}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-[#8AA99B]">{tx('العنوان:', 'Address:')} </span>
              <span className="text-[#EDF7F2]">{state.settings.address}</span>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onMarkAllNotificationsRead();
                flash(tx('تم تحديد جميع الإشعارات كمقروءة', 'All notifications marked as read'));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3.5 py-2 text-xs font-semibold text-[#34D399] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {tx('تحديد الكل كمقروء', 'Mark All Read')}
            </button>
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#1E332B] bg-[#0C1612] divide-y divide-[#172821]">
            {state.notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8AA99B]">
                {tx('لا توجد إشعارات حالياً.', 'No notifications right now.')}
              </div>
            ) : (
              state.notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onMarkNotificationRead(n.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-start transition cursor-pointer ${
                    n.read ? 'opacity-70' : 'bg-[#10B981]/5'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      n.kind === 'expiry'
                        ? 'bg-amber-500/15 text-amber-300'
                        : n.kind === 'stock'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-[#10B981]/15 text-[#34D399]'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#EDF7F2]">{n.title}</span>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-[#10B981] shrink-0" />}
                    </div>
                    <p className="mt-0.5 text-xs text-[#A7C4B8]">{n.body}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* ABOUT */}
      {section === 'about' && (
        <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-5 space-y-3 text-sm leading-relaxed text-[#A7C4B8]">
          <h2 className="text-lg font-bold text-[#EDF7F2]">
            {tx(
              'صيدلياتي — محاسبة الصيدليات السورية',
              'Saydaliyati — Syrian Pharmacy Accounting'
            )}
          </h2>
          <p>
            {tx(
              'نظام متكامل لنقطة البيع وإدارة المخزون الدوائي والمحاسبة يعمل دون اتصال بالإنترنت (Offline-First)، مع مزامنة سحابية متعددة الفروع ومرجع دوائي سوري يضم أبرز الشركات المحلية مثل أفاميا، ابن الهيثم، التراميديكا، بيليزا، وفارمكس.',
              'An integrated offline-first POS, inventory, and accounting system built for Syrian pharmacies, with multi-branch cloud sync and a local drug reference featuring Avamia, Ibn Al-Haytham, Ultramedica, Belleza, and Pharmax.'
            )}
          </p>
          <p className="text-xs text-[#7FA092]">
            {tx(
              'الإصدار 2.1 · يدعم العربية والإنجليزية، قراءة الباركود (EAN-13 / QR / GS1 DataMatrix)، استيراد فواتير PDF/الصور وملفات Excel، الوصل الحراري (58mm/80mm)، الليرة السورية والدولار الأمريكي.',
              'Version 2.1 · Supports Arabic & English, barcode scanning (EAN-13 / QR / GS1 DataMatrix), PDF/Image invoice & Excel inventory import, thermal receipts (58mm/80mm), SYP and USD.'
            )}
          </p>
        </div>
      )}

      {/* SUPPORT */}
      {section === 'support' && (
        <div className="rounded-2xl border border-[#1E332B] bg-[#0C1612] p-5 space-y-4">
          <h2 className="text-base font-bold text-[#EDF7F2]">
            {tx('كيف يمكننا مساعدتك؟', 'How can we help?')}
          </h2>
          <p className="text-sm text-[#A7C4B8]">
            {tx(
              'يمكنك إعادة تشغيل الجولة التعريفية خطوة بخطوة للتعرف على جميع التبويبات الرئيسية (المبيعات، أدويتي، الكتالوج، الأقسام، المزيد).',
              'Replay the step-by-step guided tour to explore all main tabs (Sales, My Medicines, Catalog, Sections, More).'
            )}
          </p>
          <button
            type="button"
            onClick={onStartTour}
            className="inline-flex items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2.5 text-sm font-bold text-[#04120C] cursor-pointer"
          >
            <HelpCircle className="h-4 w-4" />
            {tx('تشغيل الجولة التعريفية', 'Start Onboarding Tour')}
          </button>
        </div>
      )}

      {/* PRICING PLANS */}
      {section === 'plans' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              name: tx('صيدلية واحدة (محلي)', 'Single Pharmacy (Local)'),
              price: tx('مجاني', 'Free'),
              features: [
                tx('عمل كامل دون إنترنت', 'Full offline support'),
                tx('نقطة بيع + باركود كاميرا', 'POS + camera barcode scanner'),
                tx('طباعة وصل حراري', 'Thermal receipt printing'),
                tx('تقارير الأرباح والمخزون', 'Profit & inventory reports'),
              ],
              active: true,
            },
            {
              name: tx('باقة الفروع المتزامنة', 'Multi-Branch Sync'),
              price: tx('متقدمة', 'Pro'),
              features: [
                tx('مزامنة فورية بين عدة فروع', 'Real-time multi-branch sync'),
                tx('حسابات مستخدمين وصلاحيات', 'Staff accounts & roles'),
                tx('نسخ احتياطي سحابي', 'Cloud backup'),
                tx('سجل حركات كامل', 'Full movement audit log'),
              ],
              active: false,
            },
            {
              name: tx('سلاسل الصيدليات', 'Pharmacy Chains'),
              price: tx('مخصصة', 'Custom'),
              features: [
                tx('مستودع مركزي وتحويلات', 'Central warehouse & transfers'),
                tx('تقارير مجمعة لكل الفروع', 'Consolidated chain reports'),
                tx('دعم فني مخصص', 'Dedicated support'),
                tx('استيراد قوائم مخصصة', 'Custom catalog imports'),
              ],
              active: false,
            },
          ].map((pl) => (
            <div
              key={pl.name}
              className={`rounded-2xl border p-5 space-y-3 ${
                pl.active
                  ? 'border-[#10B981] bg-[#0D1E17]'
                  : 'border-[#1E332B] bg-[#0C1612]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#EDF7F2]">{pl.name}</span>
                {pl.active && (
                  <span className="text-xs font-bold text-[#34D399]">
                    {tx('الباقة الحالية', 'Current Plan')}
                  </span>
                )}
              </div>
              <div className="font-mono text-2xl font-bold text-[#34D399]">{pl.price}</div>
              <ul className="space-y-1.5 text-xs text-[#A7C4B8]">
                {pl.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
