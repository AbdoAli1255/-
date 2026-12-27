import React, { useEffect, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  CheckCircle2,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  clearPhoneRecaptcha,
  confirmPhoneVerificationCode,
  formatAuthError,
  registerWithEmail,
  sendEmailSignInVerificationLink,
  sendPhoneVerificationCode,
  signInWithEmail,
  signInWithGoogle,
} from '../services/firebase';
import { useI18n } from '../i18n';

interface Props {
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

type AuthTab = 'phone' | 'email' | 'google';
type EmailMode = 'link' | 'signin' | 'register';

const COUNTRY_CODES = [
  { code: '+963', ar: 'سوريا (+963)', en: 'Syria (+963)' },
  { code: '+961', ar: 'لبنان (+961)', en: 'Lebanon (+961)' },
  { code: '+962', ar: 'الأردن (+962)', en: 'Jordan (+962)' },
  { code: '+971', ar: 'الإمارات (+971)', en: 'UAE (+971)' },
  { code: '+966', ar: 'السعودية (+966)', en: 'Saudi Arabia (+966)' },
  { code: '+90', ar: 'تركيا (+90)', en: 'Turkey (+90)' },
];

export function AuthModal({ onClose, onSuccess }: Props) {
  const { tx, lang, isEn, dir } = useI18n();
  const [tab, setTab] = useState<AuthTab>('phone');
  const [emailMode, setEmailMode] = useState<EmailMode>('link');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [countryCode, setCountryCode] = useState('+963');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    return () => {
      clearPhoneRecaptcha();
    };
  }, []);

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleaned = phoneLocal.replace(/\D/g, '').replace(/^0+/, '');
    if (cleaned.length < 7) {
      setError(tx('أدخل رقم هاتف صحيح.', 'Enter a valid phone number.'));
      return;
    }
    const fullNumber = `${countryCode}${cleaned}`;
    setBusy(true);
    try {
      const conf = await sendPhoneVerificationCode(fullNumber, 'firebase-recaptcha-container');
      setConfirmation(conf);
      setInfo(
        tx(
          `تم إرسال رمز التحقق (SMS) إلى ${fullNumber}. أدخل الرمز المكوّن من 6 أرقام.`,
          `SMS verification code sent to ${fullNumber}. Enter the 6-digit code.`
        )
      );
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    resetMessages();
    const code = otpCode.replace(/\D/g, '');
    if (code.length < 4) {
      setError(tx('أدخل رمز التحقق كاملاً.', 'Enter the full verification code.'));
      return;
    }
    setBusy(true);
    try {
      await confirmPhoneVerificationCode(confirmation, code);
      clearPhoneRecaptcha();
      onSuccess?.(
        tx(
          'تم التحقق من رقم الهاتف وتسجيل الدخول بنجاح.',
          'Phone number verified and signed in.'
        )
      );
      onClose();
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!email.trim()) {
      setError(tx('أدخل البريد الإلكتروني.', 'Enter your email address.'));
      return;
    }
    setBusy(true);
    try {
      if (emailMode === 'link') {
        await sendEmailSignInVerificationLink(email);
        setInfo(
          tx(
            'تم إرسال رابط ورمز التحقق إلى بريدك الإلكتروني. افتح الرسالة من نفس الجهاز لإكمال الدخول.',
            'Verification link sent to your email. Open it on this device to finish signing in.'
          )
        );
      } else if (emailMode === 'register') {
        if (password.length < 6) {
          setError(tx('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 'Password must be at least 6 characters.'));
          setBusy(false);
          return;
        }
        await registerWithEmail(email, password);
        setInfo(
          tx(
            'تم إنشاء الحساب وإرسال رسالة تأكيد إلى بريدك الإلكتروني.',
            'Account created and confirmation email sent.'
          )
        );
        onSuccess?.(
          tx(
            'تم إنشاء الحساب بنجاح. يُرجى تأكيد بريدك الإلكتروني.',
            'Account created. Please verify your email.'
          )
        );
      } else {
        await signInWithEmail(email, password);
        onSuccess?.(tx('تم تسجيل الدخول عبر البريد الإلكتروني بنجاح.', 'Signed in with email.'));
        onClose();
      }
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    resetMessages();
    setBusy(true);
    try {
      await signInWithGoogle();
      onSuccess?.(tx('تم ربط حساب Google بنجاح.', 'Google account connected.'));
      onClose();
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={tx('تسجيل الدخول والتحقق', 'Sign in & Verification')}
    >
      <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden my-auto shadow-2xl">
        <div className="px-5 py-4 border-b border-[#1E332B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 text-[#34D399] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#EDF7F2]">
                {tx('تسجيل الدخول والمزامنة', 'Sign In & Sync')}
              </h2>
              <p className="text-[11px] text-[#8FAEA0]">
                {tx(
                  'عبر رقم الهاتف برمز تحقق أو البريد الإلكتروني',
                  'Via phone SMS OTP, email, or Google'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={tx('إغلاق نافذة تسجيل الدخول', 'Close sign in dialog')}
            onClick={() => {
              clearPhoneRecaptcha();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#8FAEA0] hover:bg-[#162720] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#060B09] border border-[#1E332B] rounded-xl" role="tablist">
            {[
              { id: 'phone', label: tx('رقم الهاتف', 'Phone'), icon: Phone },
              { id: 'email', label: tx('البريد الإلكتروني', 'Email'), icon: Mail },
              { id: 'google', label: 'Google', icon: LogIn },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(item.id as AuthTab);
                    resetMessages();
                  }}
                  className={`min-h-[40px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#10B981] text-[#04140D] font-bold'
                      : 'text-[#8FAEA0] hover:text-[#EDF7F2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab === 'phone' && (
            <div className="space-y-3">
              {!confirmation ? (
                <form onSubmit={handleSendPhoneOtp} className="space-y-3">
                  <div className="grid grid-cols-5 gap-2">
                    <div className="col-span-2">
                      <label htmlFor="auth-cc" className="block text-[11px] text-[#8FAEA0] mb-1">
                        {tx('رمز الدولة', 'Country')}
                      </label>
                      <select
                        id="auth-cc"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#1E332B] bg-[#060B09] text-xs text-[#EDF7F2]"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {isEn ? c.en : c.ar}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-3">
                      <label htmlFor="auth-phone" className="block text-[11px] text-[#8FAEA0] mb-1">
                        {tx('رقم الهاتف', 'Phone number')}
                      </label>
                      <input
                        id="auth-phone"
                        type="tel"
                        dir="ltr"
                        required
                        placeholder="933123456"
                        value={phoneLocal}
                        onChange={(e) => setPhoneLocal(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm font-mono tabular-nums text-[#EDF7F2] text-start"
                      />
                    </div>
                  </div>

                  <div id="firebase-recaptcha-container" className="flex justify-center overflow-x-auto" />

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {tx('إرسال رمز التحقق (SMS)', 'Send SMS Code')}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyPhoneOtp} className="space-y-3">
                  <div>
                    <label htmlFor="auth-otp" className="block text-xs text-[#A7C4B8] mb-1">
                      {tx('رمز التحقق المرسل برسالة SMS', 'Verification code sent via SMS')}
                    </label>
                    <input
                      id="auth-otp"
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={8}
                      required
                      placeholder="123456"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-[#10B981] bg-[#060B09] text-center text-lg font-mono tracking-[0.35em] text-[#EDF7F2]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {tx('تأكيد الرمز والدخول', 'Verify & Sign In')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmation(null);
                      setOtpCode('');
                      resetMessages();
                    }}
                    className="w-full min-h-[40px] rounded-xl border border-[#1E332B] text-xs text-[#A7C4B8] hover:bg-[#162720] cursor-pointer"
                  >
                    {tx('تغيير رقم الهاتف', 'Change phone number')}
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'email' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="flex items-center gap-1 p-1 bg-[#060B09] border border-[#1E332B] rounded-xl">
                {[
                  { id: 'link', label: tx('رابط تحقق', 'Email link') },
                  { id: 'signin', label: tx('دخول بكلمة مرور', 'Password') },
                  { id: 'register', label: tx('حساب جديد', 'Register') },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setEmailMode(m.id as EmailMode);
                      resetMessages();
                    }}
                    className={`flex-1 min-h-[34px] rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      emailMode === m.id
                        ? 'bg-[#162720] text-[#34D399]'
                        : 'text-[#8FAEA0] hover:text-[#EDF7F2]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-xs text-[#A7C4B8] mb-1">
                  {tx('البريد الإلكتروني', 'Email address')}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  dir="ltr"
                  required
                  placeholder="pharmacy@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] text-start"
                />
              </div>

              {emailMode !== 'link' && (
                <div>
                  <label htmlFor="auth-pass" className="block text-xs text-[#A7C4B8] mb-1">
                    {tx('كلمة المرور', 'Password')}
                  </label>
                  <input
                    id="auth-pass"
                    type="password"
                    dir="ltr"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm text-[#EDF7F2] text-start"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                {emailMode === 'link'
                  ? tx('إرسال رابط التحقق للبريد', 'Send verification link')
                  : emailMode === 'register'
                  ? tx('إنشاء حساب وإرسال التأكيد', 'Create account & verify')
                  : tx('تسجيل الدخول', 'Sign In')}
              </button>

              <p className="text-[11px] text-[#7A9A8C] leading-relaxed">
                {tx(
                  'عند إنشاء حساب أو اختيار «رابط تحقق» يرسل Firebase رسالة تأكيد حقيقية إلى بريدك الإلكتروني.',
                  'When registering or selecting Email Link, Firebase sends a real verification message to your inbox.'
                )}
              </p>
            </form>
          )}

          {tab === 'google' && (
            <div className="space-y-3 py-2 text-center">
              <p className="text-xs text-[#A7C4B8] leading-relaxed">
                {tx(
                  'طريقة سريعة ومفعّلة مباشرةً لمزامنة الفروع وحفظ نسخة احتياطية سحابية آمنة لحساب الصيدلية.',
                  'Fast, direct sign-in to sync branches and keep a secure cloud backup for your pharmacy.'
                )}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[46px] rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#04140D] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                {tx('المتابعة عبر حساب Google', 'Continue with Google')}
              </button>
            </div>
          )}

          {info && (
            <div role="status" className="text-xs leading-relaxed text-[#6EE7B7] bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl px-3.5 py-2.5">
              {info}
            </div>
          )}

          {error && (
            <div role="alert" className="text-xs leading-relaxed text-amber-200 bg-amber-950/60 border border-amber-700/60 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-[#1E332B] text-center">
            <button
              type="button"
              onClick={() => {
                clearPhoneRecaptcha();
                onClose();
              }}
              className="text-xs text-[#8FAEA0] hover:text-[#EDF7F2] min-h-[36px] px-3 cursor-pointer"
            >
              {tx('متابعة العمل بدون اتصال (لاحقاً)', 'Continue offline (later)')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
