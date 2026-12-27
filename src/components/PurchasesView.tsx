import React, { useState } from 'react';
import { FileUp, Plus, Wallet, X } from 'lucide-react';
import type { Medicine, Purchase, Supplier } from '../types/pharmacy';
import type { ImportInvoiceConfirmPayload } from '../utils/invoiceImport';
import { safeId } from '../utils/accounting';
import { useI18n } from '../i18n';
import { InvoiceImportModal } from './InvoiceImportModal';

interface Props {
  suppliers: Supplier[];
  purchases: Purchase[];
  medicines: Medicine[];
  activeBranchId: string;
  exchangeRate: number;
  onAddSupplier: (supplier: Supplier) => void;
  onPaySupplier: (supplierId: string, amountSyp: number) => void;
  onRecordPurchase: (payload: {
    supplierId: string;
    medicineId: string;
    quantity: number;
    unitCostSyp: number;
    paidSyp: number;
    newExpiryDate?: string;
    notes?: string;
  }) => void;
  onImportPurchaseInvoice: (payload: ImportInvoiceConfirmPayload) => void;
}

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]';

export function PurchasesView({
  suppliers,
  purchases,
  medicines,
  exchangeRate,
  onAddSupplier,
  onPaySupplier,
  onRecordPurchase,
  onImportPurchaseInvoice,
}: Props) {
  const { tx, fmtSyp, medName, trCompany, trCity, dir } = useI18n();

  const [tab, setTab] = useState<'invoices' | 'suppliers'>('invoices');
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [payingSupplier, setPayingSupplier] = useState<Supplier | null>(null);
  const [payAmount, setPayAmount] = useState('');

  const [supName, setSupName] = useState('');
  const [supCity, setSupCity] = useState('دمشق');
  const [supPhone, setSupPhone] = useState('');

  const [pSupplierId, setPSupplierId] = useState(suppliers[0]?.id || '');
  const [pMedId, setPMedId] = useState(medicines[0]?.id || '');
  const [pQty, setPQty] = useState('20');
  const [pCost, setPCost] = useState(String(medicines[0]?.costSyp || 10000));
  const [pPaid, setPPaid] = useState('0');
  const [pExpiry, setPExpiry] = useState('2028-09-01');
  const [pNotes, setPNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const totalDebtToSuppliers = suppliers.reduce((s, sup) => s + Math.max(0, sup.balanceSyp), 0);

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    onAddSupplier({
      id: safeId('sup'),
      name: supName.trim(),
      city: supCity.trim() || 'دمشق',
      phone: supPhone.trim(),
      balanceSyp: 0,
      updatedAt: new Date().toISOString(),
    });
    setSupName('');
    setSupPhone('');
    setShowSupplierModal(false);
  };

  const handleSubmitPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const qty = Number(pQty);
    const cost = Number(pCost);
    const paid = Number(pPaid) || 0;
    if (!pSupplierId || !pMedId) {
      setErrorMsg(tx('يرجى اختيار المورد والدواء.', 'Please select a supplier and medicine.'));
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) {
      setErrorMsg(tx('الكمية يجب أن تكون أكبر من صفر والسعر غير سالب.', 'Quantity must be > 0 and cost non-negative.'));
      return;
    }
    onRecordPurchase({
      supplierId: pSupplierId,
      medicineId: pMedId,
      quantity: qty,
      unitCostSyp: cost,
      paidSyp: Math.max(0, paid),
      newExpiryDate: pExpiry || undefined,
      notes: pNotes.trim() || undefined,
    });
    setPNotes('');
    setPPaid('0');
    setShowPurchaseModal(false);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingSupplier) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onPaySupplier(payingSupplier.id, amt);
    setPayingSupplier(null);
    setPayAmount('');
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#EDF7F2]">
            {tx('المشتريات ومستودعات الأدوية', 'Purchases & Suppliers')}
          </h1>
          <p className="text-xs text-[#8AA99B] mt-0.5 tabular-nums">
            {tx('إجمالي الذمم للموردين:', 'Total supplier dues:')}{' '}
            <strong className="font-mono text-amber-300 tabular-nums">
              {fmtSyp(totalDebtToSuppliers)}
            </strong>
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/12 text-xs font-bold text-[#34D399] hover:bg-[#10B981]/20 cursor-pointer whitespace-nowrap"
          >
            <FileUp className="w-4 h-4" />
            {tx('استيراد PDF / صورة', 'Import PDF / Image')}
          </button>
          <button
            type="button"
            onClick={() => setShowSupplierModal(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-semibold text-[#EDF7F2] hover:border-[#10B981]/45 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#34D399]" />
            {tx('إضافة مورد', 'Add Supplier')}
          </button>
          <button
            type="button"
            onClick={() => {
              const med = medicines.find((m) => m.id === pMedId) || medicines[0];
              if (med) setPCost(String(med.costSyp));
              setPSupplierId(suppliers[0]?.id || '');
              setShowPurchaseModal(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {tx('فاتورة شراء جديدة', 'New Purchase')}
          </button>
        </div>
      </div>

      <div
        className="flex items-center gap-1 p-1 bg-[#0C1612] border border-[#1E332B] rounded-xl w-fit"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'invoices'}
          onClick={() => setTab('invoices')}
          className={`min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
            tab === 'invoices' ? 'bg-[#10B981] text-[#04120C]' : 'text-[#8AA99B]'
          }`}
        >
          {tx(`فواتير الشراء (${purchases.length})`, `Invoices (${purchases.length})`)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'suppliers'}
          onClick={() => setTab('suppliers')}
          className={`min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
            tab === 'suppliers' ? 'bg-[#10B981] text-[#04120C]' : 'text-[#8AA99B]'
          }`}
        >
          {tx(`الموردون والمستودعات (${suppliers.length})`, `Suppliers (${suppliers.length})`)}
        </button>
      </div>

      {tab === 'invoices' ? (
        <div className="bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead className="bg-[#09120E] border-b border-[#1E332B] text-xs text-[#8AA99B]">
                <tr>
                  <th className="text-start px-4 py-3 font-semibold">{tx('رقم الفاتورة', 'Invoice #')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{tx('المورد / المستودع', 'Supplier')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{tx('التاريخ', 'Date')}</th>
                  <th className="text-center px-4 py-3 font-semibold">{tx('الكمية', 'Qty')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{tx('الإجمالي', 'Total')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{tx('المدفوع', 'Paid')}</th>
                  <th className="text-start px-4 py-3 font-semibold">{tx('المتبقي', 'Balance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172821]">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#8AA99B]">
                      {tx('لا توجد فواتير شراء مسجلة بعد.', 'No purchase invoices yet.')}
                    </td>
                  </tr>
                ) : (
                  purchases.map((p) => {
                    const remaining = Math.max(0, p.totalSyp - p.paidSyp);
                    return (
                      <tr key={p.id} className="hover:bg-[#101E19]">
                        <td className="px-4 py-3 text-xs font-medium text-[#34D399]">
                          <span dir="ltr" className="inline-block font-mono tabular-nums">
                            {p.invoiceNumber}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#EDF7F2]">{p.supplierName}</div>
                          {p.notes && <div className="text-xs text-[#8AA99B]">{p.notes}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#8AA99B]">
                          <span dir="ltr" className="inline-block font-mono tabular-nums">
                            {p.createdAt.slice(0, 10)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums text-xs text-[#EDF7F2]">
                          {p.itemsCount}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs font-bold text-[#EDF7F2]">
                          {fmtSyp(p.totalSyp)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs text-[#34D399]">
                          {fmtSyp(p.paidSyp)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-xs">
                          {remaining > 0 ? (
                            <span className="text-amber-300 font-bold">{fmtSyp(remaining)}</span>
                          ) : (
                            <span className="text-[#7FA092]">{tx('مسددة', 'Paid')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {suppliers.map((sup) => (
            <div
              key={sup.id}
              className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4 flex items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="font-bold text-[#EDF7F2]">{sup.name}</div>
                <div className="text-xs text-[#8AA99B]">
                  {trCity(sup.city)}
                  {sup.phone ? (
                    <>
                      {' · '}
                      <span dir="ltr" className="inline-block font-mono tabular-nums">
                        {sup.phone}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="text-end space-y-2 shrink-0">
                <div
                  className={`font-mono tabular-nums text-sm font-bold ${
                    sup.balanceSyp > 0 ? 'text-amber-300' : 'text-[#34D399]'
                  }`}
                >
                  {sup.balanceSyp > 0 ? fmtSyp(sup.balanceSyp) : tx('رصيد صفر', 'Zero balance')}
                </div>
                {sup.balanceSyp > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayingSupplier(sup);
                      setPayAmount(String(sup.balanceSyp));
                    }}
                    className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg border border-[#10B981]/35 bg-[#10B981]/12 text-xs font-semibold text-[#34D399] hover:bg-[#10B981]/20 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    {tx('تسديد دفعة', 'Pay')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showImportModal && (
        <InvoiceImportModal
          suppliers={suppliers}
          medicines={medicines}
          exchangeRate={exchangeRate}
          onConfirm={(payload) => {
            onImportPurchaseInvoice(payload);
            setShowImportModal(false);
          }}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {showPurchaseModal && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitPurchase}
            className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('تسجيل فاتورة شراء', 'Record Purchase Invoice')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setShowPurchaseModal(false)}
                className="p-2 text-[#A7C4B8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#A7C4B8] mb-1">
                {tx('المستودع / المورد', 'Supplier / Warehouse')}
              </label>
              <select
                value={pSupplierId}
                onChange={(e) => setPSupplierId(e.target.value)}
                className={INPUT_CLS}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A7C4B8] mb-1">
                {tx('الصنف الدوائي', 'Medicine')}
              </label>
              <select
                value={pMedId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPMedId(id);
                  const med = medicines.find((m) => m.id === id);
                  if (med) setPCost(String(med.costSyp));
                }}
                className={INPUT_CLS}
              >
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {medName(m)} — {trCompany(m.company)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#A7C4B8] mb-1">
                  {tx('الكمية الموردة', 'Quantity')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={pQty}
                  onChange={(e) => setPQty(e.target.value)}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#A7C4B8] mb-1">
                  {tx('سعر التكلفة للعبوة', 'Unit cost')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={pCost}
                  onChange={(e) => setPCost(e.target.value)}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#A7C4B8] mb-1">
                  {tx('المدفوع حالياً (ل.س)', 'Paid now (SYP)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={pPaid}
                  onChange={(e) => setPPaid(e.target.value)}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs text-[#A7C4B8] mb-1">
                  {tx('تاريخ الصلاحية الجديد', 'New expiry date')}
                </label>
                <input
                  type="date"
                  value={pExpiry}
                  onChange={(e) => setPExpiry(e.target.value)}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>
            <input
              type="text"
              placeholder={tx('ملاحظات (اختياري)', 'Notes (optional)')}
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              className={INPUT_CLS}
            />
            <div className="text-xs text-[#A7C4B8] tabular-nums">
              {tx('إجمالي الفاتورة:', 'Invoice total:')}{' '}
              <strong className="font-mono text-[#34D399]">
                {fmtSyp((Number(pQty) || 0) * (Number(pCost) || 0))}
              </strong>
            </div>
            {errorMsg && <div className="text-xs text-rose-300">{errorMsg}</div>}
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold cursor-pointer"
            >
              {tx('حفظ وزيادة المخزون تلقائياً', 'Save & Update Stock')}
            </button>
          </form>
        </div>
      )}

      {showSupplierModal && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddSupplier}
            className="w-full max-w-sm bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('إضافة مستودع / مورد', 'Add Supplier / Warehouse')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setShowSupplierModal(false)}
                className="p-2 text-[#A7C4B8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              placeholder={tx('اسم المستودع أو المورد', 'Supplier name')}
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              placeholder={tx('المدينة', 'City')}
              value={supCity}
              onChange={(e) => setSupCity(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              dir="ltr"
              placeholder={tx('رقم الهاتف', 'Phone number')}
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              className={`${INPUT_CLS} font-mono text-start`}
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold cursor-pointer"
            >
              {tx('حفظ المورد', 'Save Supplier')}
            </button>
          </form>
        </div>
      )}

      {payingSupplier && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePaySubmit}
            className="w-full max-w-sm bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('تسديد دفعة للمورد', 'Pay Supplier')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setPayingSupplier(null)}
                className="p-2 text-[#A7C4B8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#A7C4B8]">
              {payingSupplier.name} · {tx('الرصيد الحالي:', 'Current balance:')}{' '}
              <span className="font-mono text-amber-300 tabular-nums">
                {fmtSyp(payingSupplier.balanceSyp)}
              </span>
            </p>
            <input
              type="number"
              min={1}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={`${INPUT_CLS} font-mono`}
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold cursor-pointer"
            >
              {tx('تأكيد الدفع', 'Confirm Payment')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
