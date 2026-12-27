export type CurrencyCode = 'SYP' | 'USD';

export type PaymentType = 'cash' | 'credit' | 'insurance';

export type ClaimStatus = 'pending' | 'submitted' | 'collected';

export type ReceiptWidth = '58mm' | '80mm';

export type AppLanguage = 'ar' | 'en';

export type PrimaryTab = 'pos' | 'inventory' | 'catalog' | 'sections' | 'more';

export type ReportId =
  | 'sales'
  | 'profit'
  | 'purchases'
  | 'inventory'
  | 'expiry'
  | 'stocktake'
  | 'prescriptions'
  | 'debts';

export type AppSection =
  | PrimaryTab
  | 'purchases'
  | 'opening'
  | 'movements'
  | 'vouchers'
  | 'customers'
  | 'suppliers'
  | 'insurance'
  | 'reports'
  | 'returns'
  | 'expenses'
  | 'accounts'
  | 'companies'
  | 'units'
  | 'currencies'
  | 'users'
  | 'profile'
  | 'notifications'
  | 'about'
  | 'support'
  | 'plans'
  | 'settings';

export type NavTab = AppSection;

export interface Branch {
  id: string;
  name: string;
  city: string;
  address?: string;
  phone?: string;
  createdAt: string;
}

export interface Medicine {
  id: string;
  branchId: string;
  tradeNameAr: string;
  tradeNameEn: string;
  activeIngredient: string;
  company: string;
  category: string;
  dosageForm: string;
  packDetails?: string;
  unitName?: string;
  subUnitName?: string;
  subUnitFactor?: number;
  subUnitPriceSyp?: number;
  barcode: string;
  costSyp: number;
  priceSyp: number;
  stock: number;
  minStock: number;
  expiryDate: string; // YYYY-MM-DD
  batchNumber: string;
  updatedAt: string;
}

export interface CatalogReferenceItem {
  id: string;
  tradeNameAr: string;
  tradeNameEn: string;
  activeIngredient: string;
  company: string;
  category: string;
  dosageForm: string;
  packDetails: string;
  barcode: string;
  suggestedCostSyp: number;
  suggestedPriceSyp: number;
}

export interface CartItem {
  medicineId: string;
  tradeNameAr: string;
  tradeNameEn: string;
  dosageForm: string;
  company: string;
  priceSyp: number;
  costSyp: number;
  quantity: number;
  maxStock: number;
}

export interface SaleItem {
  medicineId: string;
  tradeNameAr: string;
  quantity: number;
  unitPriceSyp: number;
  unitCostSyp: number;
  lineTotalSyp: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  branchId: string;
  cashboxId?: string;
  cashboxName?: string;
  items: SaleItem[];
  itemsSummary: string;
  itemsCount: number;
  subtotalSyp: number;
  discountSyp: number;
  totalSyp: number;
  costTotalSyp: number;
  profitSyp: number;
  paidSyp: number;
  currency: CurrencyCode;
  exchangeRateUsed: number;
  paymentType: PaymentType;
  customerId?: string;
  customerName?: string;
  insurerName?: string;
  policyNumber?: string;
  coveragePercent?: number;
  insuranceShareSyp?: number;
  patientShareSyp?: number;
  prescriptionNumber?: string;
  doctorName?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  city: string;
  phone: string;
  balanceSyp: number; // positive = we owe supplier
  updatedAt: string;
}

export interface PurchaseItem {
  medicineId: string;
  tradeNameAr: string;
  quantity: number;
  unitCostSyp: number;
  newPriceSyp?: number;
  expiryDate?: string;
}

export interface Purchase {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  items: PurchaseItem[];
  totalSyp: number;
  paidSyp: number;
  itemsCount: number;
  isOpeningBalance?: boolean;
  notes?: string;
  createdAt: string;
}

export interface CustomerPayment {
  id: string;
  customerId: string;
  amountSyp: number;
  note: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string;
  balanceSyp: number; // positive = customer owes pharmacy
  payments: CustomerPayment[];
  updatedAt: string;
}

export interface InsuranceClaim {
  id: string;
  saleId?: string;
  invoiceNumber: string;
  branchId: string;
  insurerName: string;
  patientName: string;
  policyNumber: string;
  amountSyp: number;
  coveragePercent: number;
  status: ClaimStatus;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'sale'
  | 'purchase'
  | 'opening'
  | 'return_in'
  | 'return_out'
  | 'adjustment';

export interface StockMovement {
  id: string;
  medicineId: string;
  medicineName: string;
  type: StockMovementType;
  quantityDelta: number; // + for incoming, - for outgoing
  unitCostSyp: number;
  reference: string;
  note: string;
  createdAt: string;
}

export type VoucherType = 'receipt' | 'payment' | 'transfer';

export interface Voucher {
  id: string;
  voucherNumber: string;
  type: VoucherType;
  amountSyp: number;
  cashboxId: string;
  cashboxName: string;
  targetCashboxId?: string;
  targetCashboxName?: string;
  partyName: string;
  note: string;
  createdAt: string;
}

export interface Cashbox {
  id: string;
  name: string;
  balanceSyp: number;
}

export interface Expense {
  id: string;
  category: string;
  amountSyp: number;
  cashboxId: string;
  note: string;
  createdAt: string;
}

export interface ReturnRecord {
  id: string;
  returnNumber: string;
  kind: 'sale_return' | 'purchase_return';
  medicineId: string;
  medicineName: string;
  quantity: number;
  amountSyp: number;
  partyName: string;
  reason: string;
  createdAt: string;
}

export interface PrescriptionRecord {
  id: string;
  prescriptionNumber: string;
  patientName: string;
  doctorName: string;
  invoiceNumber: string;
  itemsSummary: string;
  totalSyp: number;
  createdAt: string;
}

export interface PharmacyUserRole {
  id: string;
  name: string;
  contact: string;
  role: 'مدير الصيدلية' | 'صيدلي' | 'محاسب' | 'كاشير';
  active: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  kind: 'expiry' | 'stock' | 'sync' | 'system';
  read: boolean;
  createdAt: string;
}

export interface CurrencyConfig {
  code: string;
  name: string;
  symbol: string;
  rateToSyp: number;
  isBase: boolean;
}

export interface UnitConfig {
  id: string;
  name: string;
  type: 'أساسية' | 'فرعية';
  description: string;
}

export interface PharmacySettings {
  pharmacyName: string;
  licenseNumber: string;
  address: string;
  phone: string;
  receiptFooter: string;
  exchangeRate: number; // SYP per 1 USD
  receiptWidth: ReceiptWidth;
  defaultCurrency: CurrencyCode;
  activeBranchId: string;
  activeCashboxId: string;
  expiryWarningDays: number;
  onboardingCompleted: boolean;
  language?: AppLanguage;
}

export interface SyncQueueItem {
  id: string;
  collection: 'branches' | 'medicines' | 'sales' | 'suppliers' | 'purchases' | 'customers' | 'claims';
  docId: string;
  action: 'upsert' | 'delete';
  timestamp: string;
}

export interface PharmacyState {
  settings: PharmacySettings;
  branches: Branch[];
  cashboxes: Cashbox[];
  medicines: Medicine[];
  sales: Sale[];
  suppliers: Supplier[];
  purchases: Purchase[];
  customers: Customer[];
  claims: InsuranceClaim[];
  movements: StockMovement[];
  vouchers: Voucher[];
  expenses: Expense[];
  expenseCategories: string[];
  returns: ReturnRecord[];
  prescriptions: PrescriptionRecord[];
  staff: PharmacyUserRole[];
  notifications: AppNotification[];
  units: UnitConfig[];
  currencies: CurrencyConfig[];
  syncQueue: SyncQueueItem[];
  lastSyncedAt: string | null;
}
