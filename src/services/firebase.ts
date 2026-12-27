import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  RecaptchaVerifier,
  sendEmailVerification,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const EMAIL_LINK_STORAGE_KEY = 'saydaliyati_email_signin_pending';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function formatAuthError(err: unknown, lang: 'ar' | 'en' = 'ar'): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (lang === 'en') {
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in method is not enabled in Firebase Authentication. Enable Email/Password or Phone in Firebase Console (Authentication → Sign-in method), or use Google sign-in.';
    }
    if (code === 'auth/billing-not-enabled') {
      return 'Sending SMS verification codes requires billing or test phone numbers in Firebase Console. You can sign in with Google or Email instead.';
    }
    if (code === 'auth/invalid-phone-number') {
      return 'Invalid phone number format. Use international format such as +963933123456.';
    }
    if (code === 'auth/invalid-email') {
      return 'Invalid email address format.';
    }
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return 'Incorrect email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'This email is already registered. Switch to the Sign In tab.';
    }
    if (code === 'auth/weak-password') {
      return 'Weak password. Please use at least 6 characters.';
    }
    if (code === 'auth/invalid-verification-code') {
      return 'Invalid verification code. Please check and try again.';
    }
    if (code === 'auth/code-expired') {
      return 'Verification code expired. Please request a new one.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts temporarily. Please wait a moment and try again.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing.';
    }
    if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
      return 'reCAPTCHA verification failed for this domain. Make sure it is added under Authorized domains in Firebase Console.';
    }
    if (code === 'auth/network-request-failed') {
      return 'No internet connection. The app continues working offline.';
    }
    return msg || 'Unable to complete sign-in right now.';
  }

  if (code === 'auth/operation-not-allowed') {
    return 'هذه الطريقة غير مفعّلة حالياً في إعدادات Firebase Authentication. فعّل «Email/Password» أو «Phone» من لوحة تحكم Firebase Console (قسم Authentication → Sign-in method) أو استخدم تسجيل الدخول عبر Google.';
  }
  if (code === 'auth/billing-not-enabled') {
    return 'إرسال رسائل SMS لرقم الهاتف يتطلب تفعيل الفوترة أو استخدام أرقام اختبار في Firebase Console. يمكنك الآن تسجيل الدخول عبر Google أو البريد الإلكتروني.';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'صيغة رقم الهاتف غير صحيحة. أدخل الرقم بالصيغة الدولية مثل +963933123456.';
  }
  if (code === 'auth/invalid-email') {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'هذا البريد الإلكتروني مسجل مسبقاً. اختر تبويب «دخول» بدلاً من «إنشاء حساب».';
  }
  if (code === 'auth/weak-password') {
    return 'كلمة المرور ضعيفة. يجب أن تتكون من 6 أحرف على الأقل.';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'رمز التحقق غير صحيح. يرجى التأكد وإعادة المحاولة.';
  }
  if (code === 'auth/code-expired') {
    return 'انتهت صلاحية رمز التحقق. أعد إرسال رمز جديد.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تم تجاوز عدد المحاولات المسموح به مؤقتاً. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'تم إغلاق نافذة تسجيل الدخول قبل الإكمال.';
  }
  if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
    return 'تعذر التحقق من reCAPTCHA لهذا النطاق. تأكد من إضافة النطاق إلى Authorized domains في Firebase Console.';
  }
  if (code === 'auth/network-request-failed') {
    return 'لا يوجد اتصال بالإنترنت حالياً. التطبيق مستمر بالعمل أوفلاين.';
  }
  return msg || 'تعذر إتمام تسجيل الدخول حالياً.';
}

export function formatAuthErrorAr(err: unknown): string {
  return formatAuthError(err, 'ar');
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await sendEmailVerification(cred.user);
  return cred;
}

export async function sendEmailSignInVerificationLink(email: string) {
  const cleanEmail = email.trim();
  const actionCodeSettings = {
    url: window.location.origin,
    handleCodeInApp: true,
  };
  await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
  try {
    localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
  } catch {
    // Ignore storage quota errors
  }
}

export async function completeEmailLinkSignInIfPresent(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (!isSignInWithEmailLink(auth, window.location.href)) return null;
  let email = '';
  try {
    email = localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
  } catch {
    email = '';
  }
  if (!email) return null;
  await signInWithEmailLink(auth, email, window.location.href);
  try {
    localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return email;
}

let activeRecaptchaVerifier: RecaptchaVerifier | null = null;

export function clearPhoneRecaptcha() {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup errors
    }
    activeRecaptchaVerifier = null;
  }
}

export async function sendPhoneVerificationCode(
  phoneE164: string,
  containerId: string
): Promise<ConfirmationResult> {
  clearPhoneRecaptcha();
  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'normal',
  });
  activeRecaptchaVerifier = verifier;
  return signInWithPhoneNumber(auth, phoneE164.trim(), verifier);
}

export async function confirmPhoneVerificationCode(
  confirmation: ConfirmationResult,
  code: string
) {
  return confirmation.confirm(code.trim());
}

export async function signOutPharmacy() {
  return signOut(auth);
}
