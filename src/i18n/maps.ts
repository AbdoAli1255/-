import type { AppLanguage } from '../types/pharmacy';

export const COMPANY_EN_MAP: Record<string, string> = {
  'الكل': 'All',
  'آسيا': 'Asia Pharma',
  'ألترا ميديكا': 'Ultramedica',
  'التراميديكا': 'Ultramedica',
  'ألفا': 'Alpha Pharma',
  'أوبري': 'Oubari Pharma',
  'أوغاريت': 'Ugarit Pharma',
  'ابن النفيس': 'Ibn Al-Nafees',
  'ابن الهيثم': 'Ibn Al-Haytham',
  'ابن حيان': 'Ibn Hayyan',
  'افاميا': 'Avamia',
  'أفاميا': 'Avamia',
  'الرازي': 'Al-Razi',
  'باراك': 'Baraka Pharma',
  'بحري': 'Bahri Pharma',
  'بي بي آي': 'BPI',
  'بيليزا': 'Belleza',
  'تاميكو': 'Tameco',
  'حلب فارما': 'Aleppo Pharma',
  'دلتا': 'Delta Pharma',
  'دياموند': 'Diamond Pharma',
  'سيتي فارما': 'City Pharma',
  'شفاء': 'Shifa Pharma',
  'غلوبال فارما': 'Global Pharma',
  'فارمكس': 'Pharmax',
  'ميديكو': 'Medico',
  'يونيفارما': 'Unipharma',
  'محلي': 'Local',
  'شركة محلية': 'Local Pharma',
};

export const CATEGORY_EN_MAP: Record<string, string> = {
  'الكل': 'All',
  'أطفال': 'Pediatrics',
  'أعصاب ونفسية': 'Neuro & Psych',
  'أمراض هضمية': 'Gastrointestinal',
  'جلدية وموضعية': 'Dermatology',
  'حساسية وتنفس': 'Allergy & Respiratory',
  'سكري وغدد': 'Diabetes & Endocrine',
  'عينية وأذنية': 'Eye & ENT',
  'فيتامينات ومكملات': 'Vitamins & Supplements',
  'قلب وضغط': 'Heart & BP',
  'مسالك بولية': 'Urology',
  'مستلزمات طبية': 'Medical Supplies',
  'مسكنات وخافضات حرارة': 'Pain & Fever',
  'مضادات حيوية': 'Antibiotics',
  'نسائية وحمل': 'Women & Prenatal',
  'عام': 'General',
};

const DOSAGE_WORD_EN: Array<[RegExp, string]> = [
  [/أقراص فوارة/g, 'Efferv. Tabs'],
  [/مضغوطات/g, 'Tablets'],
  [/مضغوطة/g, 'Tablet'],
  [/أقراص/g, 'Tablets'],
  [/كبسولات/g, 'Capsules'],
  [/كبسولة/g, 'Capsule'],
  [/شراب/g, 'Syrup'],
  [/أمبولات/g, 'Ampoules'],
  [/أمبول/g, 'Ampoule'],
  [/فيال/g, 'Vial'],
  [/أكياس/g, 'Sachets'],
  [/ظرف/g, 'Sachet'],
  [/قطرة/g, 'Drops'],
  [/بخاخ/g, 'Spray'],
  [/كريم/g, 'Cream'],
  [/مرهم/g, 'Ointment'],
  [/جل/g, 'Gel'],
  [/فوار/g, 'Efferv.'],
  [/جهاز/g, 'Device'],
  [/ملغ/g, 'mg'],
  [/مل/g, 'ml'],
  [/غ/g, 'g'],
];

export const ROLE_EN_MAP: Record<string, string> = {
  'مدير الصيدلية': 'Pharmacy Manager',
  'صيدلي': 'Pharmacist',
  'محاسب': 'Accountant',
  'كاشير': 'Cashier',
};

export const EXPENSE_CAT_EN_MAP: Record<string, string> = {
  'إيجار': 'Rent',
  'كهرباء وطاقة بديلة': 'Electricity & Solar',
  'رواتب وأجور': 'Salaries & Wages',
  'مواصلات ونقل': 'Transport & Delivery',
  'قرطاسية ومطبوعات': 'Stationery & Print',
  'صيانة ومستلزمات': 'Maintenance & Supplies',
  'مصروفات عامة': 'General Expenses',
};

export const UNIT_EN_MAP: Record<string, string> = {
  'علبة': 'Box',
  'شريط': 'Strip',
  'ظرف': 'Sachet',
  'أمبول': 'Ampoule',
  'حبة': 'Tablet',
  'قطعة': 'Piece',
};

export const UNIT_TYPE_EN_MAP: Record<string, string> = {
  'أساسية': 'Base',
  'فرعية': 'Sub-unit',
};

export const CASHBOX_EN_MAP: Record<string, string> = {
  'الصندوق الرئيسي': 'Main Cashbox',
  'صندوق الوردية المسائية': 'Evening Shift Cashbox',
};

export const INSURER_EN_MAP: Record<string, string> = {
  'نقابة الأطباء': 'Doctors Syndicate',
  'نقابة المهندسين': 'Engineers Syndicate',
  'نقابة الصيادلة': 'Pharmacists Syndicate',
  'نقابة المحامين': 'Lawyers Syndicate',
  'المؤسسة العامة للتأمين': 'General Insurance Corp',
  'تأمين غلوب ميد': 'GlobeMed Insurance',
  'تأمين ميديكسا': 'Medexa Insurance',
  'تأمين الشركة السورية': 'Syrian Insurance Co.',
  'نقابة': 'Syndicate',
};

export const CITY_EN_MAP: Record<string, string> = {
  'دمشق': 'Damascus',
  'حلب': 'Aleppo',
  'حمص': 'Homs',
  'حماة': 'Hama',
  'اللاذقية': 'Latakia',
  'طرطوس': 'Tartous',
};

export const CURRENCY_NAME_EN_MAP: Record<string, string> = {
  'الليرة السورية': 'Syrian Pound',
  'الدولار الأمريكي': 'US Dollar',
};

export const ACCOUNT_NAME_EN_MAP: Record<string, string> = {
  '1100': 'Cash & Cashboxes',
  '1200': 'Medicine Inventory',
  '1300': 'Customer Receivables',
  '1350': 'Insurance & Syndicate Claims',
  '2100': 'Supplier Payables',
  '3100': 'Opening Capital',
  '4100': 'Sales Revenue',
  '5200': 'Operating Expenses',
};

export const ACCOUNT_GROUP_EN_MAP: Record<string, string> = {
  'الأصول': 'Assets',
  'الالتزامات': 'Liabilities',
  'حقوق الملكية': 'Equity',
  'الإيرادات': 'Revenue',
  'المصاريف': 'Expenses',
};

export function translateCompany(company: string, lang: AppLanguage): string {
  if (lang === 'ar') return company;
  return COMPANY_EN_MAP[company] || company;
}

export function translateCategory(category: string, lang: AppLanguage): string {
  if (lang === 'ar') return category;
  return CATEGORY_EN_MAP[category] || category;
}

export function translateDosage(dosage: string, lang: AppLanguage): string {
  if (lang === 'ar' || !dosage) return dosage;
  let out = dosage;
  for (const [re, replacement] of DOSAGE_WORD_EN) {
    out = out.replace(re, replacement);
  }
  return out;
}

export function translateRole(role: string, lang: AppLanguage): string {
  if (lang === 'ar') return role;
  return ROLE_EN_MAP[role] || role;
}

export function translateExpenseCategory(cat: string, lang: AppLanguage): string {
  if (lang === 'ar') return cat;
  return EXPENSE_CAT_EN_MAP[cat] || cat;
}

export function translateUnitName(unit: string, lang: AppLanguage): string {
  if (lang === 'ar') return unit;
  return UNIT_EN_MAP[unit] || unit;
}

export function translateUnitType(type: string, lang: AppLanguage): string {
  if (lang === 'ar') return type;
  return UNIT_TYPE_EN_MAP[type] || type;
}

export function translateCashboxName(name: string, lang: AppLanguage): string {
  if (lang === 'ar') return name;
  return CASHBOX_EN_MAP[name] || name;
}

export function translateInsurer(name: string, lang: AppLanguage): string {
  if (lang === 'ar') return name;
  return INSURER_EN_MAP[name] || name;
}

export function translateCity(city: string, lang: AppLanguage): string {
  if (lang === 'ar') return city;
  return CITY_EN_MAP[city] || city;
}

export function translateCurrencyName(name: string, lang: AppLanguage): string {
  if (lang === 'ar') return name;
  return CURRENCY_NAME_EN_MAP[name] || name;
}

export function getMedicineDisplayName(
  med: { tradeNameAr: string; tradeNameEn?: string },
  lang: AppLanguage
): string {
  if (lang === 'en') {
    return (med.tradeNameEn || '').trim() || med.tradeNameAr;
  }
  return med.tradeNameAr;
}

export function getStoredLanguage(): AppLanguage {
  try {
    const val = localStorage.getItem('saydaliyati_lang');
    if (val === 'en' || val === 'ar') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'ar';
}
