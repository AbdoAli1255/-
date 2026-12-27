import React, { useMemo, useState } from 'react';
import { Banknote, Plus, Search, X } from 'lucide-react';
import type { Customer, PharmacySettings } from '../types/pharmacy';
import { convertSypToUsd, formatUsd, safeId } from '../utils/accounting';
import { useI18n } from '../i18n';

interface Props {
  customers: Customer[];
  settings: PharmacySettings;
  onAddCustomer: (customer: Customer) => void;
  onCollectPayment: (customerId: string, amountSyp: number, note: string) => void;
}

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]';

export function CustomersView({
  customers,
  settings,
  onAddCustomer,
  onCollectPayment,
}: Props) {
  const { tx, fmtSyp, dir } = useI18n();
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [collecting, setCollecting] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('دفعة نقدية');

  const totalReceivables = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.balanceSyp), 0),
    [customers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
    );
  }, [customers, query]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddCustomer({
      id: safeId('cus'),
      name: name.trim(),
      phone: phone.trim(),
      notes: notes.trim() || undefined,
      balanceSyp: Math.max(0, Number(openingBalance) || 0),
      payments: [],
      updatedAt: new Date().toISOString(),
    });
    setName('');
    setPhone('');
    setNotes('');
    setOpeningBalance('0');
    setShowAdd(false);
  };

  const handleCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collecting) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onCollectPayment(collecting.id, amt, payNote.trim() || tx('دفعة نقدية', 'Cash payment'));
    setCollecting(null);
    setPayAmount('');
    setPayNote(tx('دفعة نقدية', 'Cash payment'));
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#EDF7F2]">
            {tx('الزبائن والذمم', 'Customers & Receivables')}
          </h1>
          <p className="text-xs text-[#8AA99B] mt-0.5 tabular-nums">
            {tx('إجمالي الديون المستحقة للصيدلية:', 'Total receivables owed:')}{' '}
            <strong className="font-mono text-amber-300 tabular-nums">
              {fmtSyp(totalReceivables)}
            </strong>{' '}
            (
            <span dir="ltr" className="inline-block font-mono tabular-nums text-[#A7C4B8]">
              {formatUsd(convertSypToUsd(totalReceivables, settings.exchangeRate))}
            </span>
            )
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {tx('إضافة عميل', 'Add Customer')}
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#7FA092] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label={tx('بحث عن عميل', 'Search customer')}
          placeholder={tx('ابحث باسم العميل أو رقم الهاتف...', 'Search by name or phone...')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full min-h-[44px] ps-10 pe-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-sm text-[#EDF7F2] placeholder:text-[#6B8C7E] focus:outline-none focus:border-[#10B981]"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 bg-[#0C1612] border border-[#1E332B] rounded-2xl p-8 text-center text-sm text-[#8AA99B]">
            {tx('لا توجد حسابات مطابقة للبحث.', 'No matching customer accounts.')}
          </div>
        ) : (
          filtered.map((cus) => (
            <div
              key={cus.id}
              className="bg-[#0C1612] border border-[#1E332B] rounded-2xl p-4 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-1">
                <div className="font-bold text-[#EDF7F2]">{cus.name}</div>
                <div className="text-xs text-[#8AA99B]">
                  {cus.phone ? (
                    <span dir="ltr" className="inline-block font-mono tabular-nums">
                      {cus.phone}
                    </span>
                  ) : (
                    tx('بدون رقم', 'No phone')
                  )}
                </div>
                {cus.notes && <div className="text-xs text-[#6B8C7E]">{cus.notes}</div>}
              </div>

              <div className="pt-3 border-t border-[#172821] flex items-end justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[#7FA092]">{tx('الرصيد المستحق', 'Balance due')}</div>
                  <div
                    className={`font-mono tabular-nums text-base font-bold ${
                      cus.balanceSyp > 0 ? 'text-amber-300' : 'text-[#34D399]'
                    }`}
                  >
                    {cus.balanceSyp > 0 ? fmtSyp(cus.balanceSyp) : tx('لا يوجد دين', 'Settled')}
                  </div>
                </div>
                {cus.balanceSyp > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollecting(cus);
                      setPayAmount(String(cus.balanceSyp));
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] cursor-pointer"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    {tx('قبض دفعة', 'Collect')}
                  </button>
                )}
              </div>

              {cus.payments.length > 0 && (
                <div className="text-[11px] text-[#7FA092] border-t border-[#172821] pt-2">
                  {tx('آخر دفعة:', 'Last payment:')}{' '}
                  <span className="font-mono text-[#A7C4B8] tabular-nums">
                    {fmtSyp(cus.payments[0].amountSyp)}
                  </span>{' '}
                  ·{' '}
                  <span dir="ltr" className="inline-block font-mono tabular-nums">
                    {cus.payments[0].createdAt.slice(0, 10)}
                  </span>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showAdd && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAdd}
            className="w-full max-w-sm bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('إضافة حساب عميل', 'Add Customer Account')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setShowAdd(false)}
                className="p-2 text-[#A7C4B8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              placeholder={tx('الاسم الكامل', 'Full name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              dir="ltr"
              placeholder={tx('رقم الهاتف', 'Phone number')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={`${INPUT_CLS} font-mono text-start`}
            />
            <input
              type="number"
              min={0}
              placeholder={tx('رصيد افتتاحي (ل.س)', 'Opening balance (SYP)')}
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              className={`${INPUT_CLS} font-mono`}
            />
            <input
              placeholder={tx('ملاحظات', 'Notes')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={INPUT_CLS}
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold cursor-pointer"
            >
              {tx('حفظ الحساب', 'Save Account')}
            </button>
          </form>
        </div>
      )}

      {collecting && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCollect}
            className="w-full max-w-sm bg-[#0C1612] border border-[#1E332B] rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('قبض دفعة من عميل', 'Collect Payment')}
              </h2>
              <button
                type="button"
                aria-label={tx('إغلاق', 'Close')}
                onClick={() => setCollecting(null)}
                className="p-2 text-[#A7C4B8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#A7C4B8]">
              {collecting.name} · {tx('الرصيد المستحق:', 'Balance due:')}{' '}
              <span className="font-mono text-amber-300 tabular-nums">
                {fmtSyp(collecting.balanceSyp)}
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
            <input
              placeholder={tx('بيان الدفعة', 'Payment note')}
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className={INPUT_CLS}
            />
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-[#10B981] text-[#04120C] text-sm font-bold cursor-pointer"
            >
              {tx('تأكيد القبض', 'Confirm Receipt')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
