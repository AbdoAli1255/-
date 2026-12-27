import { useMemo, useState } from 'react';
import {
  Camera,
  CameraOff,
  CreditCard,
  Minus,
  Plus,
  ReceiptText,
  ScanBarcode,
  Search,
  ShoppingCart,
  Stethoscope,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Cashbox,
  CurrencyCode,
  Customer,
  Medicine,
  PaymentType,
  PharmacySettings,
} from '../types/pharmacy';
import {
  calculateInvoiceTotals,
  convertSypToUsd,
  evaluateMedicineAlerts,
  findMedicineByBarcode,
  formatUsd,
  matchesMedicineQuery,
  normalizeBarcode,
} from '../utils/accounting';
import { SYRIAN_INSURERS } from '../data/seedState';
import { useI18n } from '../i18n';
import { InlineBarcodeScanner } from './InlineBarcodeScanner';
import { BarcodeScannerModal } from './BarcodeScannerModal';

export interface PosCheckoutPayload {
  cart: CartItem[];
  currency: CurrencyCode;
  paymentType: PaymentType;
  discountInput: number;
  discountIsPercent: boolean;
  cashboxId?: string;
  cashboxName?: string;
  customerId?: string;
  customerName?: string;
  insurerName?: string;
  policyNumber?: string;
  coveragePercent?: number;
  prescriptionNumber?: string;
  doctorName?: string;
}

interface Props {
  medicines: Medicine[];
  customers: Customer[];
  cashboxes: Cashbox[];
  settings: PharmacySettings;
  todayRevenueSyp: number;
  todayInvoices: number;
  alertCount: number;
  onCheckout: (payload: PosCheckoutPayload) => void;
  onNavigateAlerts: () => void;
  onAddNewWithBarcode?: (barcode: string) => void;
  onOpenManualAdd?: () => void;
}

export function POSView({
  medicines,
  customers,
  cashboxes,
  settings,
  todayRevenueSyp,
  todayInvoices,
  alertCount,
  onCheckout,
  onNavigateAlerts,
  onAddNewWithBarcode,
  onOpenManualAdd,
}: Props) {
  const { tx, isEn, fmtSyp, fmtMoney, medName, trCompany, trCategory, trDosage, trCashbox, trInsurer } =
    useI18n();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('الكل');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.defaultCurrency);
  const [paymentType, setPaymentType] = useState<PaymentType>('cash');
  const [discountInput, setDiscountInput] = useState('');
  const [discountIsPercent, setDiscountIsPercent] = useState(false);
  const [selectedCashboxId, setSelectedCashboxId] = useState(
    settings.activeCashboxId || cashboxes[0]?.id || ''
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id || '');
  const [insurerName, setInsurerName] = useState(SYRIAN_INSURERS[0]);
  const [patientName, setPatientName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [coveragePercent, setCoveragePercent] = useState(80);

  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [prescriptionNumber, setPrescriptionNumber] = useState('');
  const [doctorName, setDoctorName] = useState('');

  const [inlineCamOpen, setInlineCamOpen] = useState(false);
  const [modalScannerOpen, setModalScannerOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [showCatalogGrid, setShowCatalogGrid] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [scanNotice, setScanNotice] = useState<{
    kind: 'found' | 'missing';
    text: string;
    barcode?: string;
  } | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(medicines.map((m) => m.category)));
    return ['الكل', ...unique.sort((a, b) => a.localeCompare(b, isEn ? 'en' : 'ar'))];
  }, [medicines, isEn]);

  const filteredMedicines = useMemo(() => {
    return medicines
      .filter((m) => category === 'الكل' || m.category === category)
      .filter((m) => matchesMedicineQuery(m, query))
      .slice(0, 60);
  }, [medicines, category, query]);

  const activeCashbox = cashboxes.find((c) => c.id === selectedCashboxId) || cashboxes[0];
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const totals = useMemo(
    () =>
      calculateInvoiceTotals(
        cart,
        Number(discountInput) || 0,
        discountIsPercent,
        coveragePercent,
        paymentType === 'insurance',
        settings.exchangeRate
      ),
    [cart, discountInput, discountIsPercent, coveragePercent, paymentType, settings.exchangeRate]
  );

  const addToCart = (med: Medicine) => {
    setErrorMsg('');
    if (med.stock <= 0) {
      setErrorMsg(
        tx(
          `الصنف «${med.tradeNameAr}» غير متوفر في المخزون حالياً.`,
          `"${medName(med)}" is currently out of stock.`
        )
      );
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.medicineId === med.id);
      if (existing) {
        if (existing.quantity >= med.stock) {
          setErrorMsg(
            tx(
              `الكمية المتوفرة من «${med.tradeNameAr}» هي ${med.stock} فقط.`,
              `Only ${med.stock} left in stock for "${medName(med)}".`
            )
          );
          return prev;
        }
        return prev.map((i) =>
          i.medicineId === med.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          medicineId: med.id,
          tradeNameAr: med.tradeNameAr,
          tradeNameEn: med.tradeNameEn,
          dosageForm: med.dosageForm,
          company: med.company,
          priceSyp: med.priceSyp,
          costSyp: med.costSyp,
          quantity: 1,
          maxStock: med.stock,
        },
      ];
    });
  };

  const handleBarcodeLookup = (rawCode: string) => {
    const code = normalizeBarcode(rawCode);
    if (!code) return;
    const found = findMedicineByBarcode(medicines, code);
    if (found) {
      if (found.stock <= 0) {
        setScanNotice({
          kind: 'missing',
          text: tx(
            `الصنف «${found.tradeNameAr}» موجود لكنه نفد من المخزون.`,
            `"${medName(found)}" was found but is out of stock.`
          ),
        });
        return;
      }
      addToCart(found);
      setQuery('');
      setScanNotice({
        kind: 'found',
        text: tx(
          `تمت إضافة «${found.tradeNameAr}» إلى الفاتورة.`,
          `Added "${medName(found)}" to the invoice.`
        ),
      });
    } else {
      setScanNotice({
        kind: 'missing',
        text: tx(
          `لم يُعثر على دواء بالباركود ${code}.`,
          `No medicine found with barcode ${code}.`
        ),
        barcode: code,
      });
    }
  };

  const updateQty = (medicineId: string, delta: number) => {
    setErrorMsg('');
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.medicineId !== medicineId) return i;
          const next = i.quantity + delta;
          if (next > i.maxStock) {
            setErrorMsg(
              tx(
                `أقصى كمية متاحة من «${i.tradeNameAr}» هي ${i.maxStock}.`,
                `Max available quantity for "${medName(i)}" is ${i.maxStock}.`
              )
            );
            return i;
          }
          return { ...i, quantity: next };
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const removeItem = (medicineId: string) => {
    setCart((prev) => prev.filter((i) => i.medicineId !== medicineId));
  };

  const handleCompleteSale = () => {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg(tx('أضف دواءً واحداً على الأقل لإتمام الفاتورة.', 'Add at least one medicine to complete the invoice.'));
      return;
    }
    if (paymentType === 'credit' && !selectedCustomerId) {
      setErrorMsg(tx('يرجى اختيار حساب العميل لتسجيل الفاتورة كدين.', 'Select a customer account for credit sales.'));
      return;
    }
    if (paymentType === 'insurance' && !patientName.trim()) {
      setErrorMsg(tx('يرجى إدخال اسم المريض المؤمّن عليه.', 'Enter the insured patient name.'));
      return;
    }

    onCheckout({
      cart,
      currency,
      paymentType,
      discountInput: Number(discountInput) || 0,
      discountIsPercent,
      cashboxId: activeCashbox?.id,
      cashboxName: activeCashbox?.name,
      customerId: paymentType === 'credit' ? selectedCustomerId : undefined,
      customerName:
        paymentType === 'credit'
          ? selectedCustomer?.name
          : paymentType === 'insurance'
            ? patientName.trim()
            : tx('عميل نقدي', 'Cash Customer'),
      insurerName: paymentType === 'insurance' ? insurerName : undefined,
      policyNumber: paymentType === 'insurance' ? policyNumber.trim() : undefined,
      coveragePercent: paymentType === 'insurance' ? coveragePercent : undefined,
      prescriptionNumber: prescriptionNumber.trim() || undefined,
      doctorName: doctorName.trim() || undefined,
    });

    setCart([]);
    setDiscountInput('');
    setPatientName('');
    setPolicyNumber('');
    setPrescriptionNumber('');
    setDoctorName('');
    setPrescriptionOpen(false);
    setMobileCartOpen(false);
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const renderInvoicePanel = (isSheet = false) => (
    <div
      className={`bg-[#0C1612] border border-[#1E332B] rounded-2xl flex flex-col overflow-hidden ${
        isSheet ? '' : 'lg:sticky lg:top-20'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-[#1E332B] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#EDF7F2]">{tx('فاتورة بيع', 'Sales Invoice')}</h2>
          <div className="text-xs text-[#8AA99B] mt-0.5 tabular-nums">
            {tx(`${cartCount} عبوة · ${cart.length} صنف`, `${cartCount} packs · ${cart.length} items`)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex items-center p-0.5 bg-[#060B09] border border-[#1E332B] rounded-lg"
            role="group"
            aria-label={tx('العملة', 'Currency')}
          >
            {(['SYP', 'USD'] as CurrencyCode[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrency(cur)}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  currency === cur
                    ? 'bg-[#10B981] text-[#04120C]'
                    : 'text-[#8AA99B] hover:text-[#EDF7F2]'
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
          {isSheet && (
            <button
              type="button"
              aria-label={tx('إغلاق الفاتورة', 'Close invoice')}
              onClick={() => setMobileCartOpen(false)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#172821] max-h-[300px] lg:max-h-[36vh]">
        {cart.length === 0 ? (
          <div className="px-5 py-8 text-center space-y-2.5">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/25 flex items-center justify-center text-[#34D399]">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#EDF7F2]">{tx('الفاتورة فارغة', 'Invoice is empty')}</p>
            <p className="text-xs text-[#8AA99B] leading-relaxed">
              {tx(
                'وجّه الكاميرا نحو باركود الدواء أو ابحث بالاسم وأضف الأصناف فوراً.',
                'Point the camera at a barcode or search by name to add medicines.'
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setInlineCamOpen(true);
                if (isSheet) setMobileCartOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 px-3.5 py-2 text-xs font-bold text-[#34D399] hover:bg-[#10B981]/20 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              {tx('تشغيل الكاميرا', 'Open Camera')}
            </button>
          </div>
        ) : (
          cart.map((item) => (
            <div
              key={item.medicineId}
              className="px-4 py-3 flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#EDF7F2] truncate">
                  {medName(item)}
                </div>
                <div className="text-xs text-[#8AA99B] font-mono tabular-nums mt-0.5">
                  {fmtMoney(item.priceSyp, currency, settings.exchangeRate)} × {item.quantity}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={tx(`إنقاص كمية ${medName(item)}`, `Decrease ${medName(item)}`)}
                  onClick={() => updateQty(item.medicineId, -1)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#1E332B] bg-[#08100D] text-[#EDF7F2] hover:border-[#10B981]/50 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-7 text-center text-sm font-mono tabular-nums font-bold text-[#EDF7F2]">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  aria-label={tx(`زيادة كمية ${medName(item)}`, `Increase ${medName(item)}`)}
                  onClick={() => updateQty(item.medicineId, 1)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#1E332B] bg-[#08100D] text-[#EDF7F2] hover:border-[#10B981]/50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={tx(`حذف ${medName(item)}`, `Remove ${medName(item)}`)}
                  onClick={() => removeItem(item.medicineId)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-4 border-t border-[#1E332B] space-y-3 bg-[#09120E]">
        <div
          className="grid grid-cols-3 gap-1 p-1 bg-[#060B09] border border-[#1E332B] rounded-xl"
          role="tablist"
          aria-label={tx('طريقة الدفع', 'Payment method')}
        >
          {[
            { id: 'cash', label: tx('نقدي', 'Cash') },
            { id: 'credit', label: tx('دين عميل', 'Credit') },
            { id: 'insurance', label: tx('تأمين ونقابة', 'Insurance') },
          ].map((pt) => (
            <button
              key={pt.id}
              type="button"
              role="tab"
              aria-selected={paymentType === pt.id}
              onClick={() => setPaymentType(pt.id as PaymentType)}
              className={`min-h-[36px] text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                paymentType === pt.id
                  ? 'bg-[#10B981] text-[#04120C]'
                  : 'text-[#8AA99B] hover:text-[#EDF7F2]'
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>

        {paymentType === 'credit' && (
          <select
            aria-label={tx('حساب العميل', 'Customer account')}
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
          >
            <option value="">{tx('اختر العميل', 'Select customer')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({tx('رصيد', 'Bal')}: {c.balanceSyp.toLocaleString('en-US')} {tx('ل.س', 'SYP')})
              </option>
            ))}
          </select>
        )}

        {paymentType === 'insurance' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label={tx('شركة التأمين أو النقابة', 'Insurer or Syndicate')}
                value={insurerName}
                onChange={(e) => setInsurerName(e.target.value)}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs text-[#EDF7F2]"
              >
                {SYRIAN_INSURERS.map((ins) => (
                  <option key={ins} value={ins}>
                    {trInsurer(ins)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                max={100}
                aria-label={tx('نسبة التغطية', 'Coverage %')}
                placeholder={tx('التغطية %', 'Coverage %')}
                value={coveragePercent}
                onChange={(e) =>
                  setCoveragePercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs font-mono text-[#EDF7F2]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder={tx('اسم المريض', 'Patient name')}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs text-[#EDF7F2]"
              />
              <input
                type="text"
                placeholder={tx('رقم البطاقة / الوصفة', 'Policy / Rx #')}
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs font-mono text-[#EDF7F2]"
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            aria-label={tx('قيمة الخصم', 'Discount')}
            placeholder={
              discountIsPercent ? tx('الخصم %', 'Discount %') : tx('الخصم بالليرة', 'Discount SYP')
            }
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            className="flex-1 min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs font-mono tabular-nums text-[#EDF7F2] focus:border-[#10B981] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setDiscountIsPercent((p) => !p)}
            className="min-h-[38px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-bold text-[#EDF7F2] hover:border-[#10B981]/50 whitespace-nowrap cursor-pointer"
          >
            {discountIsPercent ? '%' : tx('ل.س', 'SYP')}
          </button>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-[#1E332B] text-sm">
          {totals.discountSyp > 0 && (
            <div className="flex justify-between text-xs text-amber-300">
              <span>{tx('الخصم', 'Discount')}</span>
              <span className="font-mono tabular-nums">- {fmtSyp(totals.discountSyp)}</span>
            </div>
          )}
          <div className="flex justify-between items-baseline font-bold text-[#EDF7F2] text-base">
            <span>{tx('الإجمالي', 'Total')}</span>
            <div className="text-end">
              <div className="font-mono tabular-nums text-[#34D399]">
                {fmtSyp(totals.totalSyp)}
              </div>
              <div dir="ltr" className="text-[11px] font-mono tabular-nums text-[#7FA092]">
                {formatUsd(totals.totalUsd)}
              </div>
            </div>
          </div>
          {paymentType === 'insurance' && totals.totalSyp > 0 && (
            <div className="flex justify-between text-[11px] text-[#A7C4B8] pt-0.5">
              <span>
                {tx('حصة التأمين:', 'Insurer:')} {fmtSyp(totals.insuranceShareSyp)}
              </span>
              <span>
                {tx('حصة المريض:', 'Patient:')} {fmtSyp(totals.patientShareSyp)}
              </span>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="text-xs text-rose-300 font-medium" role="alert">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          onClick={handleCompleteSale}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold hover:bg-[#34D399] active:scale-[0.99] transition cursor-pointer"
        >
          <ReceiptText className="w-4 h-4" />
          {tx('حفظ الفاتورة', 'Save Invoice')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-32 lg:pb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl px-3.5 py-3">
          <div className="text-[11px] text-[#8AA99B]">{tx('مبيعات اليوم', "Today's Sales")}</div>
          <div className="text-base font-bold tabular-nums text-[#34D399] mt-0.5">
            {fmtSyp(todayRevenueSyp)}
          </div>
          <div dir="ltr" className="text-[10px] font-mono tabular-nums text-[#6B8C7E] text-start">
            {formatUsd(convertSypToUsd(todayRevenueSyp, settings.exchangeRate))}
          </div>
        </div>
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl px-3.5 py-3">
          <div className="text-[11px] text-[#8AA99B]">{tx('فواتير اليوم', "Today's Invoices")}</div>
          <div className="text-base font-bold font-mono tabular-nums text-[#EDF7F2] mt-0.5">
            {todayInvoices}
          </div>
          <div className="text-[10px] text-[#6B8C7E]">{tx('فاتورة مسجلة', 'recorded')}</div>
        </div>
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl px-3.5 py-3">
          <div className="text-[11px] text-[#8AA99B]">{tx('سعر الصرف', 'Exchange Rate')}</div>
          <div className="text-base font-bold font-mono tabular-nums text-[#EDF7F2] mt-0.5">
            {settings.exchangeRate.toLocaleString('en-US')}
          </div>
          <div className="text-[10px] text-[#6B8C7E]">{tx('ل.س / 1 USD', 'SYP / 1 USD')}</div>
        </div>
        <button
          type="button"
          onClick={onNavigateAlerts}
          className="text-start bg-[#0C1612] border border-[#1E332B] rounded-2xl px-3.5 py-3 hover:border-[#10B981]/50 transition cursor-pointer"
        >
          <div className="text-[11px] text-[#8AA99B]">{tx('تنبيهات المخزون', 'Stock Alerts')}</div>
          <div
            className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
              alertCount > 0 ? 'text-amber-300' : 'text-[#34D399]'
            }`}
          >
            {alertCount}
          </div>
          <div className="text-[10px] text-[#6B8C7E]">{tx('صلاحية / كمية', 'Expiry / Low stock')}</div>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-3.5">
          {inlineCamOpen ? (
            <InlineBarcodeScanner
              onDetected={(code) => handleBarcodeLookup(code)}
              onClose={() => setInlineCamOpen(false)}
            />
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#1E332B] bg-[#0C1612] px-4 py-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#EDF7F2]">
                  {tx('ماسح الباركود المباشر', 'Live Barcode Scanner')}
                </div>
                <div className="text-xs text-[#8AA99B] truncate">
                  {tx(
                    'وجّه الكاميرا نحو علبة الدواء لإضافتها فوراً للفاتورة',
                    'Point the camera at a medicine box to add it instantly'
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInlineCamOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2.5 text-xs font-bold text-[#04120C] hover:bg-[#34D399] transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                {tx('تشغيل الكاميرا', 'Open Camera')}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7FA092] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label={tx('أضف صنفاً — اسم أو باركود', 'Add item — name or barcode')}
                placeholder={tx('أضف صنفاً — اسم أو باركود', 'Add item — name or barcode')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim()) {
                    const clean = normalizeBarcode(query);
                    const exact = findMedicineByBarcode(medicines, clean);
                    if (exact || /^\d{6,14}$/.test(clean)) {
                      e.preventDefault();
                      handleBarcodeLookup(clean);
                    }
                  }
                }}
                className="w-full min-h-[46px] ps-10 pe-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <button
              type="button"
              onClick={() => (inlineCamOpen ? setInlineCamOpen(false) : setModalScannerOpen(true))}
              aria-label={tx('مسح رمز الباركود', 'Scan barcode')}
              title={tx('مسح رمز الباركود', 'Scan barcode')}
              className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 text-[#34D399] hover:bg-[#10B981]/20 shrink-0 cursor-pointer"
            >
              {inlineCamOpen ? <CameraOff className="w-5 h-5" /> : <ScanBarcode className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => (onOpenManualAdd ? onOpenManualAdd() : onAddNewWithBarcode?.(''))}
              aria-label={tx('إضافة صنف يدوي', 'Add medicine manually')}
              title={tx('إضافة صنف يدوي', 'Add medicine manually')}
              className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#EDF7F2] hover:border-[#10B981]/45 shrink-0 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setPrescriptionOpen((p) => !p)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                prescriptionOpen || prescriptionNumber
                  ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]'
                  : 'border-[#1E332B] bg-[#0C1612] text-[#A7C4B8] hover:text-[#EDF7F2]'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              {prescriptionNumber
                ? tx(`وصفة #${prescriptionNumber}`, `Rx #${prescriptionNumber}`)
                : tx('وصفة طبية', 'Prescription')}
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3 py-1.5 text-xs text-[#A7C4B8] shrink-0">
              <Wallet className="w-3.5 h-3.5 text-[#34D399]" />
              <select
                aria-label={tx('صندوق الفاتورة', 'Cashbox')}
                value={selectedCashboxId}
                onChange={(e) => setSelectedCashboxId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#EDF7F2] focus:outline-none"
              >
                {cashboxes.map((cb) => (
                  <option key={cb.id} value={cb.id} className="bg-[#0C1612]">
                    {trCashbox(cb.name)}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() =>
                setPaymentType((prev) =>
                  prev === 'cash' ? 'credit' : prev === 'credit' ? 'insurance' : 'cash'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3 py-2 text-xs font-semibold text-[#EDF7F2] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-sky-300" />
              {paymentType === 'cash'
                ? tx('نقدي', 'Cash')
                : paymentType === 'credit'
                  ? tx('آجل', 'Credit')
                  : tx('تأمين', 'Insurance')}
            </button>

            <button
              type="button"
              onClick={() => {
                setPaymentType('credit');
                setMobileCartOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3 py-2 text-xs font-semibold text-[#EDF7F2] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-[#A7C4B8]" />
              {paymentType === 'credit' && selectedCustomer
                ? selectedCustomer.name
                : tx('عميل نقدي', 'Cash Customer')}
            </button>

            <button
              type="button"
              onClick={() => setCurrency((c) => (c === 'SYP' ? 'USD' : 'SYP'))}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1E332B] bg-[#0C1612] px-3 py-2 font-mono text-xs font-bold text-[#34D399] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currency}
            </button>
          </div>

          {prescriptionOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-2xl border border-[#10B981]/30 bg-[#0D1A15] p-3">
              <input
                type="text"
                placeholder={tx('رقم الوصفة الطبية', 'Prescription number')}
                value={prescriptionNumber}
                onChange={(e) => setPrescriptionNumber(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#060B09] px-3 py-2 text-xs font-mono text-[#EDF7F2]"
              />
              <input
                type="text"
                placeholder={tx('اسم الطبيب المعالج (اختياري)', 'Doctor name (optional)')}
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                className="rounded-xl border border-[#1E332B] bg-[#060B09] px-3 py-2 text-xs text-[#EDF7F2]"
              />
            </div>
          )}

          {scanNotice && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs border ${
                scanNotice.kind === 'found'
                  ? 'bg-[#10B981]/12 border-[#10B981]/35 text-[#6EE7B7]'
                  : 'bg-amber-950/50 border-amber-700/60 text-amber-200'
              }`}
            >
              <span className="font-medium">{scanNotice.text}</span>
              <div className="flex items-center gap-2 shrink-0">
                {scanNotice.kind === 'missing' && scanNotice.barcode && onAddNewWithBarcode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = scanNotice.barcode!;
                      setScanNotice(null);
                      onAddNewWithBarcode(code);
                    }}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#10B981] text-[#04120C] font-bold whitespace-nowrap cursor-pointer"
                  >
                    {tx('إضافة كدواء جديد', 'Add as new')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={tx('إخفاء الإشعار', 'Dismiss notice')}
                  onClick={() => setScanNotice(null)}
                  className="p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-x-auto flex-nowrap pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition border cursor-pointer ${
                    category === cat
                      ? 'bg-[#10B981] text-[#04120C] border-[#10B981] font-bold'
                      : 'bg-[#0C1612] text-[#A7C4B8] border-[#1E332B] hover:border-[#10B981]/40'
                  }`}
                >
                  {cat === 'الكل' ? tx('الكل', 'All') : trCategory(cat)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowCatalogGrid((v) => !v)}
              className="hidden sm:inline-flex items-center rounded-lg border border-[#1E332B] bg-[#0C1612] px-2.5 py-1.5 text-xs text-[#A7C4B8] hover:text-[#34D399] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showCatalogGrid ? tx('إخفاء القائمة', 'Hide list') : tx('عرض القائمة', 'Show list')}
            </button>
          </div>

          {showCatalogGrid && (
            <>
              {filteredMedicines.length === 0 ? (
                <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#EDF7F2]">
                    {tx('لا توجد أدوية مطابقة للبحث', 'No matching medicines')}
                  </p>
                  <p className="text-xs text-[#8AA99B]">
                    {tx(
                      'جرّب البحث بالاسم التجاري أو المادة الفعالة أو وجّه الكاميرا للباركود.',
                      'Try searching by trade name, active ingredient, or scan a barcode.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {filteredMedicines.map((med) => {
                    const alert = evaluateMedicineAlerts(med, settings.expiryWarningDays);
                    const outOfStock = med.stock <= 0;
                    const inCartQty = cart.find((c) => c.medicineId === med.id)?.quantity || 0;
                    return (
                      <button
                        key={med.id}
                        type="button"
                        onClick={() => addToCart(med)}
                        disabled={outOfStock}
                        className={`text-start bg-[#0C1612] border rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 transition min-h-[118px] cursor-pointer ${
                          outOfStock
                            ? 'border-[#172821] opacity-55 cursor-not-allowed'
                            : inCartQty > 0
                              ? 'border-[#10B981] bg-[#0D1C16]'
                              : 'border-[#1E332B] hover:border-[#10B981]/60 active:scale-[0.99]'
                        }`}
                      >
                        <div className="space-y-1 w-full">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-[#EDF7F2] leading-snug">
                              {medName(med)}
                            </span>
                            {inCartQty > 0 && (
                              <span className="rounded-md bg-[#10B981] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#04120C] shrink-0">
                                ×{inCartQty}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#8AA99B] truncate">
                            {med.activeIngredient}
                          </div>
                          <div className="text-[11px] text-[#6B8C7E] truncate">
                            {trCompany(med.company)} · {trDosage(med.dosageForm)}
                          </div>
                        </div>

                        <div className="flex items-end justify-between gap-2 pt-2 border-t border-[#172821] w-full">
                          <div>
                            <div className="text-sm font-bold tabular-nums text-[#34D399]">
                              {fmtSyp(med.priceSyp)}
                            </div>
                            <div
                              dir="ltr"
                              className="text-[10px] font-mono tabular-nums text-[#6B8C7E] text-start"
                            >
                              {formatUsd(convertSypToUsd(med.priceSyp, settings.exchangeRate))}
                            </div>
                          </div>
                          <div className="text-end text-[11px] font-semibold tabular-nums">
                            {alert.stockStatus === 'out' ? (
                              <span className="text-rose-400">{tx('نفد', 'Out')}</span>
                            ) : alert.expiryStatus === 'expired' ? (
                              <span className="text-rose-400">{tx('منتهي', 'Expired')}</span>
                            ) : alert.expiryStatus === 'expiring_soon' ? (
                              <span className="text-amber-300">
                                {tx(`قريب · ${med.stock}`, `Soon · ${med.stock}`)}
                              </span>
                            ) : alert.stockStatus === 'low' ? (
                              <span className="text-amber-300">
                                {tx(`نقص · ${med.stock}`, `Low · ${med.stock}`)}
                              </span>
                            ) : (
                              <span className="text-[#A7C4B8]">
                                {tx(`متوفر ${med.stock}`, `Stock ${med.stock}`)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div className="hidden lg:block lg:col-span-4">{renderInvoicePanel(false)}</div>
      </div>

      {!mobileCartOpen && (
        <div className="lg:hidden fixed bottom-[62px] inset-x-0 z-30 border-t border-[#1E332B] bg-[#08100D]/95 backdrop-blur px-3 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="text-start min-w-0 flex-1 cursor-pointer"
          >
            <div className="text-[11px] text-[#8AA99B] flex items-center gap-1.5">
              <ShoppingCart className="w-3.5 h-3.5 text-[#34D399]" />
              <span>{tx(`الإجمالي (${cartCount} عبوة)`, `Total (${cartCount} packs)`)}</span>
            </div>
            <div className="text-base font-bold text-[#EDF7F2] tabular-nums truncate">
              {fmtSyp(totals.totalSyp)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => (cart.length > 0 ? handleCompleteSale() : setMobileCartOpen(true))}
            className="min-h-[44px] px-5 rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold hover:bg-[#34D399] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tx('حفظ الفاتورة', 'Save Invoice')}
          </button>
        </div>
      )}

      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 flex items-end">
          <div className="w-full max-h-[90vh] overflow-y-auto rounded-t-3xl bg-[#0C1612]">
            {renderInvoicePanel(true)}
          </div>
        </div>
      )}

      {modalScannerOpen && (
        <BarcodeScannerModal
          title={tx('مسح باركود للبيع السريع', 'Quick Sale Barcode Scan')}
          subtitle={tx(
            'عند قراءة باركود الدواء يُضاف مباشرةً إلى فاتورة البيع',
            'Scanned medicines are added directly to the sales invoice'
          )}
          onDetected={(code) => {
            setModalScannerOpen(false);
            handleBarcodeLookup(code);
          }}
          onClose={() => setModalScannerOpen(false)}
        />
      )}
    </div>
  );
}
