import React, { createContext, useContext, useEffect, useMemo } from 'react';
import type { AppLanguage, CurrencyCode } from '../types/pharmacy';
import { formatMoney, formatSyp } from '../utils/accounting';
import {
  getMedicineDisplayName,
  translateCashboxName,
  translateCategory,
  translateCity,
  translateCompany,
  translateCurrencyName,
  translateDosage,
  translateExpenseCategory,
  translateInsurer,
  translateRole,
  translateUnitName,
  translateUnitType,
} from './maps';

interface I18nContextValue {
  lang: AppLanguage;
  isEn: boolean;
  isAr: boolean;
  dir: 'rtl' | 'ltr';
  dateLocale: string;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  tx: (ar: string, en: string) => string;
  fmtSyp: (amount: number) => string;
  fmtMoney: (amountSyp: number, currency: CurrencyCode, exchangeRate: number) => string;
  medName: (med: { tradeNameAr: string; tradeNameEn?: string }) => string;
  trCompany: (company: string) => string;
  trCategory: (category: string) => string;
  trDosage: (dosage: string) => string;
  trRole: (role: string) => string;
  trExpenseCat: (cat: string) => string;
  trUnitName: (name: string) => string;
  trUnitType: (type: string) => string;
  trCashbox: (name: string) => string;
  trInsurer: (name: string) => string;
  trCity: (city: string) => string;
  trCurrencyName: (name: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'ar',
  isEn: false,
  isAr: true,
  dir: 'rtl',
  dateLocale: 'ar-SY',
  setLang: () => {},
  toggleLang: () => {},
  tx: (ar) => ar,
  fmtSyp: (amount) => formatSyp(amount, 'ar'),
  fmtMoney: (amount, cur, rate) => formatMoney(amount, cur, rate, 'ar'),
  medName: (med) => med.tradeNameAr,
  trCompany: (c) => c,
  trCategory: (c) => c,
  trDosage: (d) => d,
  trRole: (r) => r,
  trExpenseCat: (c) => c,
  trUnitName: (u) => u,
  trUnitType: (t) => t,
  trCashbox: (n) => n,
  trInsurer: (n) => n,
  trCity: (c) => c,
  trCurrencyName: (n) => n,
});

export function I18nProvider({
  lang,
  onChangeLang,
  children,
}: {
  lang: AppLanguage;
  onChangeLang: (next: AppLanguage) => void;
  children: React.ReactNode;
}) {
  const dir: 'rtl' | 'ltr' = lang === 'en' ? 'ltr' : 'rtl';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.title =
      lang === 'en'
        ? 'Saydaliyati — Syrian Pharmacy Accounting'
        : 'صيدلياتي — محاسبة الصيدليات السورية';
    try {
      localStorage.setItem('saydaliyati_lang', lang);
    } catch {
      // Ignore storage access errors
    }
  }, [lang, dir]);

  const value = useMemo<I18nContextValue>(() => {
    const isEn = lang === 'en';
    return {
      lang,
      isEn,
      isAr: !isEn,
      dir,
      dateLocale: isEn ? 'en-US' : 'ar-SY',
      setLang: onChangeLang,
      toggleLang: () => onChangeLang(isEn ? 'ar' : 'en'),
      tx: (ar, en) => (isEn ? en : ar),
      fmtSyp: (amount) => formatSyp(amount, lang),
      fmtMoney: (amountSyp, currency, exchangeRate) =>
        formatMoney(amountSyp, currency, exchangeRate, lang),
      medName: (med) => getMedicineDisplayName(med, lang),
      trCompany: (c) => translateCompany(c, lang),
      trCategory: (c) => translateCategory(c, lang),
      trDosage: (d) => translateDosage(d, lang),
      trRole: (r) => translateRole(r, lang),
      trExpenseCat: (c) => translateExpenseCategory(c, lang),
      trUnitName: (u) => translateUnitName(u, lang),
      trUnitType: (t) => translateUnitType(t, lang),
      trCashbox: (n) => translateCashboxName(n, lang),
      trInsurer: (n) => translateInsurer(n, lang),
      trCity: (c) => translateCity(c, lang),
      trCurrencyName: (n) => translateCurrencyName(n, lang),
    };
  }, [lang, dir, onChangeLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
