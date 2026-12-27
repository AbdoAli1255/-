import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  Globe,
  LayoutGrid,
  LogIn,
  Maximize2,
  Menu,
  Minimize2,
  Pill,
  RefreshCw,
  ShoppingBag,
  WifiOff,
} from 'lucide-react';
import { createInitialSeedState } from './data/seedState';
import type {
  AppLanguage,
  AppSection,
  Branch,
  ClaimStatus,
  Customer,
  InsuranceClaim,
  Medicine,
  PharmacySettings,
  PharmacyState,
  PharmacyUserRole,
  PrimaryTab,
  ReportId,
  Sale,
  StockMovement,
  Supplier,
  VoucherType,
} from './types/pharmacy';
import { I18nProvider, useI18n } from './i18n';
import {
  buildInvoiceNumber,
  calculateInvoiceTotals,
  evaluateMedicineAlerts,
  safeId,
  summarizeSalesProfit,
} from './utils/accounting';
import type { ImportInvoiceConfirmPayload } from './utils/invoiceImport';
import type { ExcelImportMode, PreparedExcelMedicineRow } from './utils/excelImport';
import {
  auth,
  completeEmailLinkSignInIfPresent,
  signOutPharmacy,
  testConnection,
} from './services/firebase';
import { pullStateFromCloud, pushStateToCloud } from './services/syncService';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { POSView, type PosCheckoutPayload } from './components/POSView';
import { InventoryView } from './components/InventoryView';
import { CatalogView } from './components/CatalogView';
import { SectionsHubView } from './components/SectionsHubView';
import { MoreHubView } from './components/MoreHubView';
import { PurchasesView } from './components/PurchasesView';
import { CustomersView } from './components/CustomersView';
import { InsuranceView } from './components/InsuranceView';
import { DetailedReportsView } from './components/DetailedReportsView';
import { ErpModulesView } from './components/ErpModulesView';
import { SettingsSyncView } from './components/SettingsSyncView';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { AuthModal } from './components/AuthModal';
import { OnboardingTour } from './components/OnboardingTour';
import { PWAInstallButton } from './components/PWAInstallButton';

const STORAGE_KEY = 'syrian_pharmacy_state_v1';

function loadState(): PharmacyState {
  const seed = createInitialSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PharmacyState>;
      if (parsed && parsed.settings && Array.isArray(parsed.medicines)) {
        return {
          ...seed,
          ...parsed,
          settings: {
            ...seed.settings,
            ...parsed.settings,
          },
          branches: parsed.branches?.length ? parsed.branches : seed.branches,
          cashboxes: parsed.cashboxes?.length ? parsed.cashboxes : seed.cashboxes,
          medicines: parsed.medicines,
          sales: Array.isArray(parsed.sales) ? parsed.sales : seed.sales,
          suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : seed.suppliers,
          purchases: Array.isArray(parsed.purchases) ? parsed.purchases : seed.purchases,
          customers: Array.isArray(parsed.customers) ? parsed.customers : seed.customers,
          claims: Array.isArray(parsed.claims) ? parsed.claims : seed.claims,
          movements: Array.isArray(parsed.movements) ? parsed.movements : seed.movements,
          vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : seed.vouchers,
          expenses: Array.isArray(parsed.expenses) ? parsed.expenses : seed.expenses,
          expenseCategories: parsed.expenseCategories?.length
            ? parsed.expenseCategories
            : seed.expenseCategories,
          returns: Array.isArray(parsed.returns) ? parsed.returns : seed.returns,
          prescriptions: Array.isArray(parsed.prescriptions)
            ? parsed.prescriptions
            : seed.prescriptions,
          staff: parsed.staff?.length ? parsed.staff : seed.staff,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : seed.notifications,
          units: parsed.units?.length ? parsed.units : seed.units,
          currencies: parsed.currencies?.length ? parsed.currencies : seed.currencies,
          syncQueue: Array.isArray(parsed.syncQueue) ? parsed.syncQueue : [],
          lastSyncedAt: parsed.lastSyncedAt ?? null,
        };
      }
    }
  } catch {
    // Fall back to clean seed state if localStorage is corrupted
  }
  return seed;
}

const PRIMARY_TABS: Array<{ id: PrimaryTab; labelAr: string; labelEn: string; icon: typeof ShoppingBag }> = [
  { id: 'pos', labelAr: 'المبيعات', labelEn: 'Sales', icon: ShoppingBag },
  { id: 'inventory', labelAr: 'أدويتي', labelEn: 'Inventory', icon: Pill },
  { id: 'catalog', labelAr: 'الكتالوج', labelEn: 'Catalog', icon: BookOpen },
  { id: 'sections', labelAr: 'الأقسام', labelEn: 'Sections', icon: LayoutGrid },
  { id: 'more', labelAr: 'المزيد', labelEn: 'More', icon: Menu },
];

const ERP_SECTIONS: AppSection[] = [
  'opening',
  'movements',
  'vouchers',
  'expenses',
  'returns',
  'accounts',
  'companies',
  'units',
  'currencies',
  'users',
  'profile',
  'notifications',
  'about',
  'support',
  'plans',
];

function getParentPrimaryTab(section: AppSection): PrimaryTab {
  if (section === 'pos' || section === 'inventory' || section === 'catalog' || section === 'sections' || section === 'more') {
    return section;
  }
  if (section === 'purchases' || section === 'opening' || section === 'movements' || section === 'vouchers' || section === 'reports' || section === 'insurance') {
    return 'sections';
  }
  return 'more';
}

function PharmacyApp() {
  const [state, setState] = useState<PharmacyState>(() => loadState());
  const activeLang: AppLanguage = state.settings.language === 'en' ? 'en' : 'ar';

  const handleSetLang = (next: AppLanguage) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, language: next },
    }));
  };

  return (
    <I18nProvider lang={activeLang} onChangeLang={handleSetLang}>
      <PharmacyAppShell state={state} setState={setState} />
    </I18nProvider>
  );
}

function PharmacyAppShell({
  state,
  setState,
}: {
  state: PharmacyState;
  setState: React.Dispatch<React.SetStateAction<PharmacyState>>;
}) {
  const { tx, dir, isEn, toggleLang, medName } = useI18n();
  const [activeSection, setActiveSection] = useState<AppSection>('pos');
  const [activeReport, setActiveReport] = useState<ReportId>('sales');
  const [inventoryInitialFilter, setInventoryInitialFilter] = useState<'all' | 'expiry' | 'low' | 'out'>('all');
  const [pendingAddBarcode, setPendingAddBarcode] = useState<string | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [globalScannerOpen, setGlobalScannerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState<boolean>(() => !state.settings.onboardingCompleted);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [state]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    void completeEmailLinkSignInIfPresent()
      .then((email) => {
        if (email) {
          showToast(
            isEn
              ? `Email sign-in verified: ${email}`
              : `تم تأكيد الدخول عبر البريد: ${email}`
          );
        }
      })
      .catch(() => {
        // Ignore if URL is not a valid email link
      });

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      unsub();
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in sandboxed iframes
    }
  };

  const activeBranch = useMemo(
    () => state.branches.find((b) => b.id === state.settings.activeBranchId) || state.branches[0],
    [state.branches, state.settings.activeBranchId]
  );

  const todaySummary = useMemo(
    () => summarizeSalesProfit(state.sales, 'today'),
    [state.sales]
  );

  const alertCount = useMemo(
    () =>
      state.medicines.filter(
        (m) => evaluateMedicineAlerts(m, state.settings.expiryWarningDays).hasAlert
      ).length,
    [state.medicines, state.settings.expiryWarningDays]
  );

  const expiringCount = useMemo(
    () =>
      state.medicines.filter(
        (m) => evaluateMedicineAlerts(m, state.settings.expiryWarningDays).expiryStatus !== 'ok'
      ).length,
    [state.medicines, state.settings.expiryWarningDays]
  );

  const unreadNotifications = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const userLabel = user?.email || user?.phoneNumber || null;

  const queueSync = (
    prev: PharmacyState,
    collection: PharmacyState['syncQueue'][number]['collection'],
    docId: string,
    action: 'upsert' | 'delete' = 'upsert'
  ) => [
    ...prev.syncQueue.slice(-199),
    { id: safeId('sq'), collection, docId, action, timestamp: new Date().toISOString() },
  ];

  const handleCheckout = (payload: PosCheckoutPayload) => {
    const totals = calculateInvoiceTotals(
      payload.cart,
      payload.discountInput,
      payload.discountIsPercent,
      payload.coveragePercent ?? 0,
      payload.paymentType === 'insurance',
      state.settings.exchangeRate
    );

    const nowIso = new Date().toISOString();
    const branchCode = activeBranch?.city === 'حلب' ? 'ALP' : 'BR1';
    const invoiceNumber = buildInvoiceNumber(state.sales.length + 1, branchCode);
    const saleId = safeId('sale');
    const paidSyp =
      payload.paymentType === 'cash'
        ? totals.totalSyp
        : payload.paymentType === 'insurance'
          ? totals.patientShareSyp
          : 0;

    const newSale: Sale = {
      id: saleId,
      invoiceNumber,
      branchId: state.settings.activeBranchId,
      cashboxId: payload.cashboxId,
      cashboxName: payload.cashboxName,
      items: payload.cart.map((c) => ({
        medicineId: c.medicineId,
        tradeNameAr: c.tradeNameAr,
        quantity: c.quantity,
        unitPriceSyp: c.priceSyp,
        unitCostSyp: c.costSyp,
        lineTotalSyp: c.priceSyp * c.quantity,
      })),
      itemsSummary: payload.cart.map((c) => `${c.tradeNameAr} ×${c.quantity}`).join('، ').slice(0, 580),
      itemsCount: payload.cart.reduce((s, c) => s + c.quantity, 0),
      subtotalSyp: totals.subtotalSyp,
      discountSyp: totals.discountSyp,
      totalSyp: totals.totalSyp,
      costTotalSyp: totals.costTotalSyp,
      profitSyp: totals.profitSyp,
      paidSyp,
      currency: payload.currency,
      exchangeRateUsed: state.settings.exchangeRate,
      paymentType: payload.paymentType,
      customerId: payload.customerId,
      customerName: payload.customerName,
      insurerName: payload.insurerName,
      policyNumber: payload.policyNumber,
      coveragePercent: payload.coveragePercent,
      insuranceShareSyp: totals.insuranceShareSyp,
      patientShareSyp: totals.patientShareSyp,
      prescriptionNumber: payload.prescriptionNumber,
      doctorName: payload.doctorName,
      createdAt: nowIso,
    };

    setState((prev) => {
      const qtyById = new Map(payload.cart.map((c) => [c.medicineId, c.quantity]));
      const nextMedicines = prev.medicines.map((m) => {
        const sold = qtyById.get(m.id);
        if (!sold) return m;
        return { ...m, stock: Math.max(0, m.stock - sold), updatedAt: nowIso };
      });

      const saleMovements: StockMovement[] = payload.cart.map((c) => ({
        id: safeId('mv'),
        medicineId: c.medicineId,
        medicineName: c.tradeNameAr,
        type: 'sale',
        quantityDelta: -c.quantity,
        unitCostSyp: c.costSyp,
        reference: invoiceNumber,
        note: payload.customerName || 'عميل نقدي',
        createdAt: nowIso,
      }));

      let nextCashboxes = prev.cashboxes;
      if (paidSyp > 0 && payload.cashboxId) {
        nextCashboxes = prev.cashboxes.map((cb) =>
          cb.id === payload.cashboxId ? { ...cb, balanceSyp: cb.balanceSyp + paidSyp } : cb
        );
      }

      let nextCustomers = prev.customers;
      if (payload.paymentType === 'credit' && payload.customerId) {
        nextCustomers = prev.customers.map((c) =>
          c.id === payload.customerId
            ? { ...c, balanceSyp: c.balanceSyp + totals.totalSyp, updatedAt: nowIso }
            : c
        );
      }

      let nextClaims = prev.claims;
      if (payload.paymentType === 'insurance' && totals.insuranceShareSyp > 0) {
        const claim: InsuranceClaim = {
          id: safeId('clm'),
          saleId,
          invoiceNumber,
          branchId: prev.settings.activeBranchId,
          insurerName: payload.insurerName || 'نقابة',
          patientName: payload.customerName || 'مريض',
          policyNumber: payload.policyNumber || '',
          amountSyp: totals.insuranceShareSyp,
          coveragePercent: payload.coveragePercent ?? 0,
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        nextClaims = [claim, ...prev.claims];
      }

      let nextPrescriptions = prev.prescriptions;
      if (payload.prescriptionNumber) {
        nextPrescriptions = [
          {
            id: safeId('rx'),
            prescriptionNumber: payload.prescriptionNumber,
            patientName: payload.customerName || 'مريض',
            doctorName: payload.doctorName || '',
            invoiceNumber,
            itemsSummary: newSale.itemsSummary,
            totalSyp: totals.totalSyp,
            createdAt: nowIso,
          },
          ...prev.prescriptions,
        ];
      }

      return {
        ...prev,
        medicines: nextMedicines,
        cashboxes: nextCashboxes,
        customers: nextCustomers,
        claims: nextClaims,
        prescriptions: nextPrescriptions,
        movements: [...saleMovements, ...prev.movements].slice(0, 400),
        sales: [newSale, ...prev.sales],
        syncQueue: queueSync(prev, 'sales', saleId),
      };
    });

    setReceiptSale(newSale);
  };

  const handleSaveMedicine = (med: Medicine, isNew: boolean) => {
    setState((prev) => ({
      ...prev,
      medicines: isNew
        ? [med, ...prev.medicines]
        : prev.medicines.map((m) => (m.id === med.id ? med : m)),
      syncQueue: queueSync(prev, 'medicines', med.id),
    }));
    showToast(
      isNew
        ? tx(`تمت إضافة «${med.tradeNameAr}»`, `Added "${medName(med)}"`)
        : tx(`تم تحديث «${med.tradeNameAr}»`, `Updated "${medName(med)}"`)
    );
  };

  const handleAddFromCatalog = (med: Medicine) => {
    handleSaveMedicine(med, true);
  };

  const handleUpdatePrice = (medicineId: string, newPriceSyp: number) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m) =>
        m.id === medicineId ? { ...m, priceSyp: newPriceSyp, updatedAt: nowIso } : m
      ),
      syncQueue: queueSync(prev, 'medicines', medicineId),
    }));
  };

  const handleBulkUpdatePrices = (updates: Array<{ id: string; priceSyp: number }>) => {
    const nowIso = new Date().toISOString();
    const map = new Map(updates.map((u) => [u.id, u.priceSyp]));
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m) => {
        const nextPrice = map.get(m.id);
        return nextPrice !== undefined ? { ...m, priceSyp: nextPrice, updatedAt: nowIso } : m;
      }),
      syncQueue: queueSync(prev, 'medicines', updates[0]?.id || 'bulk'),
    }));
  };

  const handleDeleteMedicine = (id: string) => {
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((m) => m.id !== id),
      syncQueue: queueSync(prev, 'medicines', id, 'delete'),
    }));
  };

  const handleImportMedicines = (meds: Medicine[]) => {
    setState((prev) => ({
      ...prev,
      medicines: [...meds, ...prev.medicines],
      syncQueue: queueSync(prev, 'medicines', meds[0]?.id || 'batch'),
    }));
  };

  const handleExcelImport = (rows: PreparedExcelMedicineRow[], mode: ExcelImportMode) => {
    if (rows.length === 0) return;
    const nowIso = new Date().toISOString();
    let addedCount = 0;
    let updatedCount = 0;

    setState((prev) => {
      const nextMedicines = [...prev.medicines];
      const newMovements: StockMovement[] = [];

      for (const row of rows) {
        const existingIdx = row.matchedMedicineId
          ? nextMedicines.findIndex((m) => m.id === row.matchedMedicineId)
          : -1;

        if (existingIdx >= 0) {
          if (mode === 'new_only') continue;
          const existing = nextMedicines[existingIdx];
          const nextStock =
            mode === 'replace_stock' ? row.stock : existing.stock + row.stock;
          const delta = nextStock - existing.stock;
          nextMedicines[existingIdx] = {
            ...existing,
            stock: nextStock,
            costSyp: row.costSyp > 0 ? row.costSyp : existing.costSyp,
            priceSyp: row.priceSyp > 0 ? row.priceSyp : existing.priceSyp,
            expiryDate: row.expiryDate || existing.expiryDate,
            batchNumber: row.batchNumber || existing.batchNumber,
            barcode: existing.barcode || row.barcode,
            activeIngredient: existing.activeIngredient || row.activeIngredient,
            updatedAt: nowIso,
          };
          updatedCount++;
          if (delta !== 0) {
            newMovements.push({
              id: safeId('mv'),
              medicineId: existing.id,
              medicineName: existing.tradeNameAr,
              type: mode === 'replace_stock' ? 'adjustment' : 'purchase',
              quantityDelta: delta,
              unitCostSyp: row.costSyp > 0 ? row.costSyp : existing.costSyp,
              reference: 'XLS-IMP',
              note: tx('استيراد Excel', 'Excel import'),
              createdAt: nowIso,
            });
          }
        } else {
          const newMed: Medicine = {
            id: safeId('med'),
            branchId: prev.settings.activeBranchId,
            tradeNameAr: row.tradeNameAr,
            tradeNameEn: row.tradeNameEn,
            activeIngredient: row.activeIngredient || '-',
            company: row.company || 'محلي',
            category: row.category || 'أدوية عامة',
            dosageForm: row.dosageForm || '',
            barcode: row.barcode,
            costSyp: row.costSyp,
            priceSyp: row.priceSyp,
            stock: row.stock,
            minStock: row.minStock,
            expiryDate: row.expiryDate,
            batchNumber: row.batchNumber,
            updatedAt: nowIso,
          };
          nextMedicines.unshift(newMed);
          addedCount++;
          if (row.stock > 0) {
            newMovements.push({
              id: safeId('mv'),
              medicineId: newMed.id,
              medicineName: newMed.tradeNameAr,
              type: 'opening',
              quantityDelta: row.stock,
              unitCostSyp: row.costSyp,
              reference: 'XLS-IMP',
              note: tx('استيراد Excel', 'Excel import'),
              createdAt: nowIso,
            });
          }
        }
      }

      return {
        ...prev,
        medicines: nextMedicines,
        movements: [...newMovements, ...prev.movements].slice(0, 400),
        syncQueue: queueSync(prev, 'medicines', nextMedicines[0]?.id || 'excel-batch'),
      };
    });

    showToast(
      tx(
        `استيراد Excel: أُضيف ${addedCount} وتحدّث ${updatedCount} صنف`,
        `Excel import: ${addedCount} added, ${updatedCount} updated`
      )
    );
  };

  const handleAddSupplier = (supplier: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
      syncQueue: queueSync(prev, 'suppliers', supplier.id),
    }));
  };

  const handlePaySupplier = (supplierId: string, amountSyp: number) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === supplierId
          ? { ...s, balanceSyp: Math.max(0, s.balanceSyp - amountSyp), updatedAt: nowIso }
          : s
      ),
      syncQueue: queueSync(prev, 'suppliers', supplierId),
    }));
  };

  const handleRecordPurchase = (payload: {
    supplierId: string;
    medicineId: string;
    quantity: number;
    unitCostSyp: number;
    paidSyp: number;
    newExpiryDate?: string;
    notes?: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const supplier = prev.suppliers.find((s) => s.id === payload.supplierId);
      const med = prev.medicines.find((m) => m.id === payload.medicineId);
      if (!supplier || !med) return prev;
      const totalSyp = payload.quantity * payload.unitCostSyp;
      const addedDebt = Math.max(0, totalSyp - payload.paidSyp);
      const purchaseId = safeId('pur');
      const invNum = `PUR-${String(prev.purchases.length + 1).padStart(4, '0')}`;

      const mv: StockMovement = {
        id: safeId('mv'),
        medicineId: med.id,
        medicineName: med.tradeNameAr,
        type: 'purchase',
        quantityDelta: payload.quantity,
        unitCostSyp: payload.unitCostSyp,
        reference: invNum,
        note: supplier.name,
        createdAt: nowIso,
      };

      return {
        ...prev,
        medicines: prev.medicines.map((m) =>
          m.id === med.id
            ? {
                ...m,
                stock: m.stock + payload.quantity,
                costSyp: payload.unitCostSyp,
                expiryDate: payload.newExpiryDate || m.expiryDate,
                updatedAt: nowIso,
              }
            : m
        ),
        suppliers: prev.suppliers.map((s) =>
          s.id === supplier.id
            ? { ...s, balanceSyp: s.balanceSyp + addedDebt, updatedAt: nowIso }
            : s
        ),
        movements: [mv, ...prev.movements].slice(0, 400),
        purchases: [
          {
            id: purchaseId,
            invoiceNumber: invNum,
            supplierId: supplier.id,
            supplierName: supplier.name,
            branchId: prev.settings.activeBranchId,
            items: [
              {
                medicineId: med.id,
                tradeNameAr: med.tradeNameAr,
                quantity: payload.quantity,
                unitCostSyp: payload.unitCostSyp,
                expiryDate: payload.newExpiryDate,
              },
            ],
            totalSyp,
            paidSyp: payload.paidSyp,
            itemsCount: payload.quantity,
            notes: payload.notes,
            createdAt: nowIso,
          },
          ...prev.purchases,
        ],
        syncQueue: queueSync(prev, 'purchases', purchaseId),
      };
    });
  };

  const handleImportPurchaseInvoice = (payload: ImportInvoiceConfirmPayload) => {
    const nowIso = new Date().toISOString();
    const activeItems = payload.items.filter((i) => i.include && i.tradeName.trim() && i.quantity > 0);
    if (activeItems.length === 0) return;

    setState((prev) => {
      let supplier = payload.supplierId
        ? prev.suppliers.find((s) => s.id === payload.supplierId)
        : undefined;
      let nextSuppliers = prev.suppliers;
      if (!supplier) {
        const newSup: Supplier = {
          id: safeId('sup'),
          name: payload.supplierName.trim() || tx('مورّد مستورد', 'Imported Supplier'),
          city: activeBranch?.city || 'دمشق',
          phone: '',
          balanceSyp: 0,
          updatedAt: nowIso,
        };
        supplier = newSup;
        nextSuppliers = [newSup, ...prev.suppliers];
      }

      const invNum =
        payload.invoiceNumber || `PUR-${String(prev.purchases.length + 1).padStart(4, '0')}`;
      const purchaseId = safeId('pur');
      const nextMedicines = [...prev.medicines];
      const newMovements: StockMovement[] = [];
      const purchaseItems: PharmacyState['purchases'][number]['items'] = [];
      let totalSyp = 0;
      let totalQty = 0;

      for (const row of activeItems) {
        const qty = Math.max(1, Math.round(row.quantity));
        const cost = Math.max(0, Math.round(row.unitCostSyp));
        const price = Math.max(cost, Math.round(row.suggestedPriceSyp || cost * 1.25));
        totalSyp += qty * cost;
        totalQty += qty;

        const existingIdx = row.medicineId
          ? nextMedicines.findIndex((m) => m.id === row.medicineId)
          : -1;

        let targetMed: Medicine;
        if (existingIdx >= 0) {
          const existing = nextMedicines[existingIdx];
          targetMed = {
            ...existing,
            stock: existing.stock + qty,
            costSyp: cost > 0 ? cost : existing.costSyp,
            priceSyp: row.suggestedPriceSyp > 0 ? price : existing.priceSyp,
            expiryDate: row.expiryDate || existing.expiryDate,
            barcode: existing.barcode || row.barcode || existing.barcode,
            updatedAt: nowIso,
          };
          nextMedicines[existingIdx] = targetMed;
        } else {
          const fallbackExpiry = new Date();
          fallbackExpiry.setFullYear(fallbackExpiry.getFullYear() + 1);
          targetMed = {
            id: safeId('med'),
            branchId: prev.settings.activeBranchId,
            tradeNameAr: row.tradeName.trim(),
            tradeNameEn: row.tradeName.trim(),
            activeIngredient: row.activeIngredient.trim() || '-',
            company: row.company.trim() || supplier.name,
            category: 'أدوية عامة',
            dosageForm: '',
            barcode: row.barcode.trim(),
            priceSyp: price,
            costSyp: cost,
            stock: qty,
            minStock: 5,
            expiryDate: row.expiryDate || fallbackExpiry.toISOString().slice(0, 10),
            batchNumber: '',
            updatedAt: nowIso,
          };
          nextMedicines.unshift(targetMed);
        }

        purchaseItems.push({
          medicineId: targetMed.id,
          tradeNameAr: targetMed.tradeNameAr,
          quantity: qty,
          unitCostSyp: cost,
          expiryDate: row.expiryDate || undefined,
        });

        newMovements.push({
          id: safeId('mv'),
          medicineId: targetMed.id,
          medicineName: targetMed.tradeNameAr,
          type: 'purchase',
          quantityDelta: qty,
          unitCostSyp: cost,
          reference: invNum,
          note: `${supplier.name} (${tx('استيراد PDF/صورة', 'PDF/Image import')})`,
          createdAt: nowIso,
        });
      }

      const addedDebt = Math.max(0, totalSyp - Math.max(0, payload.paidSyp));
      nextSuppliers = nextSuppliers.map((s) =>
        s.id === supplier!.id
          ? { ...s, balanceSyp: s.balanceSyp + addedDebt, updatedAt: nowIso }
          : s
      );

      return {
        ...prev,
        medicines: nextMedicines,
        suppliers: nextSuppliers,
        movements: [...newMovements, ...prev.movements].slice(0, 400),
        purchases: [
          {
            id: purchaseId,
            invoiceNumber: invNum,
            supplierId: supplier.id,
            supplierName: supplier.name,
            branchId: prev.settings.activeBranchId,
            items: purchaseItems,
            totalSyp,
            paidSyp: Math.max(0, payload.paidSyp),
            itemsCount: totalQty,
            notes: payload.notes || tx('مستوردة من ملف PDF/صورة', 'Imported from PDF/image'),
            createdAt: nowIso,
          },
          ...prev.purchases,
        ],
        syncQueue: queueSync(prev, 'purchases', purchaseId),
      };
    });

    showToast(
      tx(
        `تم استيراد فاتورة المشتريات (${activeItems.length} صنف) وتحديث المخزون`,
        `Imported purchase invoice (${activeItems.length} items) and updated stock`
      )
    );
  };

  const handleRecordOpeningInvoice = (
    entries: Array<{ medicineId: string; quantity: number; unitCostSyp: number }>,
    note: string
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const purchaseId = safeId('opn');
      const invNum = `OPN-${String(prev.purchases.filter((p) => p.isOpeningBalance).length + 1).padStart(4, '0')}`;
      const resolved = entries
        .map((e) => {
          const med = prev.medicines.find((m) => m.id === e.medicineId);
          return med ? { ...e, med } : null;
        })
        .filter((x): x is { medicineId: string; quantity: number; unitCostSyp: number; med: Medicine } => x !== null);
      if (resolved.length === 0) return prev;

      const totalSyp = resolved.reduce((s, r) => s + r.quantity * r.unitCostSyp, 0);
      const itemsCount = resolved.reduce((s, r) => s + r.quantity, 0);
      const deltaMap = new Map(resolved.map((r) => [r.medicineId, r]));

      const mvs: StockMovement[] = resolved.map((r) => ({
        id: safeId('mv'),
        medicineId: r.medicineId,
        medicineName: r.med.tradeNameAr,
        type: 'opening',
        quantityDelta: r.quantity,
        unitCostSyp: r.unitCostSyp,
        reference: invNum,
        note: note || 'رصيد أول المدة مقابل رأس المال',
        createdAt: nowIso,
      }));

      return {
        ...prev,
        medicines: prev.medicines.map((m) => {
          const hit = deltaMap.get(m.id);
          return hit
            ? { ...m, stock: m.stock + hit.quantity, costSyp: hit.unitCostSyp, updatedAt: nowIso }
            : m;
        }),
        movements: [...mvs, ...prev.movements].slice(0, 400),
        purchases: [
          {
            id: purchaseId,
            invoiceNumber: invNum,
            supplierId: 'capital',
            supplierName: 'رأس المال (أول المدة)',
            branchId: prev.settings.activeBranchId,
            items: resolved.map((r) => ({
              medicineId: r.medicineId,
              tradeNameAr: r.med.tradeNameAr,
              quantity: r.quantity,
              unitCostSyp: r.unitCostSyp,
            })),
            totalSyp,
            paidSyp: totalSyp,
            itemsCount,
            isOpeningBalance: true,
            notes: note || 'رصيد افتتاحي',
            createdAt: nowIso,
          },
          ...prev.purchases,
        ],
      };
    });
  };

  const handleAddVoucher = (input: {
    type: VoucherType;
    amountSyp: number;
    cashboxId: string;
    targetCashboxId?: string;
    partyName: string;
    note: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const box = prev.cashboxes.find((c) => c.id === input.cashboxId);
      const targetBox = input.targetCashboxId
        ? prev.cashboxes.find((c) => c.id === input.targetCashboxId)
        : undefined;
      if (!box) return prev;
      const voucherNumber = `VCH-${String(prev.vouchers.length + 1).padStart(4, '0')}`;

      const nextCashboxes = prev.cashboxes.map((cb) => {
        if (input.type === 'receipt' && cb.id === box.id) {
          return { ...cb, balanceSyp: cb.balanceSyp + input.amountSyp };
        }
        if (input.type === 'payment' && cb.id === box.id) {
          return { ...cb, balanceSyp: Math.max(0, cb.balanceSyp - input.amountSyp) };
        }
        if (input.type === 'transfer' && targetBox && targetBox.id !== box.id) {
          if (cb.id === box.id) return { ...cb, balanceSyp: Math.max(0, cb.balanceSyp - input.amountSyp) };
          if (cb.id === targetBox.id) return { ...cb, balanceSyp: cb.balanceSyp + input.amountSyp };
        }
        return cb;
      });

      return {
        ...prev,
        cashboxes: nextCashboxes,
        vouchers: [
          {
            id: safeId('vch'),
            voucherNumber,
            type: input.type,
            amountSyp: input.amountSyp,
            cashboxId: box.id,
            cashboxName: box.name,
            targetCashboxId: targetBox?.id,
            targetCashboxName: targetBox?.name,
            partyName: input.partyName,
            note: input.note,
            createdAt: nowIso,
          },
          ...prev.vouchers,
        ],
      };
    });
  };

  const handleAddExpense = (input: {
    category: string;
    amountSyp: number;
    cashboxId: string;
    note: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cashboxes: prev.cashboxes.map((cb) =>
        cb.id === input.cashboxId
          ? { ...cb, balanceSyp: Math.max(0, cb.balanceSyp - input.amountSyp) }
          : cb
      ),
      expenses: [
        {
          id: safeId('exp'),
          category: input.category,
          amountSyp: input.amountSyp,
          cashboxId: input.cashboxId,
          note: input.note,
          createdAt: nowIso,
        },
        ...prev.expenses,
      ],
    }));
  };

  const handleAddExpenseCategory = (name: string) => {
    setState((prev) =>
      prev.expenseCategories.includes(name)
        ? prev
        : { ...prev, expenseCategories: [...prev.expenseCategories, name] }
    );
  };

  const handleRecordReturn = (input: {
    kind: 'sale_return' | 'purchase_return';
    medicineId: string;
    quantity: number;
    partyName: string;
    reason: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const med = prev.medicines.find((m) => m.id === input.medicineId);
      if (!med) return prev;
      const delta = input.kind === 'sale_return' ? input.quantity : -input.quantity;
      const amountSyp =
        input.kind === 'sale_return'
          ? med.priceSyp * input.quantity
          : med.costSyp * input.quantity;
      const returnNumber = `RET-${String(prev.returns.length + 1).padStart(4, '0')}`;

      const mv: StockMovement = {
        id: safeId('mv'),
        medicineId: med.id,
        medicineName: med.tradeNameAr,
        type: input.kind === 'sale_return' ? 'return_in' : 'return_out',
        quantityDelta: delta,
        unitCostSyp: med.costSyp,
        reference: returnNumber,
        note: `${input.partyName} · ${input.reason}`,
        createdAt: nowIso,
      };

      return {
        ...prev,
        medicines: prev.medicines.map((m) =>
          m.id === med.id ? { ...m, stock: Math.max(0, m.stock + delta), updatedAt: nowIso } : m
        ),
        movements: [mv, ...prev.movements].slice(0, 400),
        returns: [
          {
            id: safeId('ret'),
            returnNumber,
            kind: input.kind,
            medicineId: med.id,
            medicineName: med.tradeNameAr,
            quantity: input.quantity,
            amountSyp,
            partyName: input.partyName,
            reason: input.reason,
            createdAt: nowIso,
          },
          ...prev.returns,
        ],
      };
    });
  };

  const handleMarkNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const handleAddStaff = (input: { name: string; contact: string; role: PharmacyUserRole['role'] }) => {
    setState((prev) => ({
      ...prev,
      staff: [{ id: safeId('stf'), ...input, active: true }, ...prev.staff],
    }));
  };

  const handleToggleStaff = (id: string) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((st) => (st.id === id ? { ...st, active: !st.active } : st)),
    }));
  };

  const handleAddUnit = (input: { name: string; type: 'أساسية' | 'فرعية'; description: string }) => {
    setState((prev) => ({
      ...prev,
      units: [...prev.units, { id: safeId('unt'), ...input }],
    }));
  };

  const handleUpdateCurrencyRate = (code: string, rateToSyp: number) => {
    setState((prev) => ({
      ...prev,
      settings: code === 'USD' ? { ...prev.settings, exchangeRate: rateToSyp } : prev.settings,
      currencies: prev.currencies.map((c) => (c.code === code ? { ...c, rateToSyp } : c)),
    }));
  };

  const handleAddCustomer = (customer: Customer) => {
    setState((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
      syncQueue: queueSync(prev, 'customers', customer.id),
    }));
  };

  const handleCollectPayment = (customerId: string, amountSyp: number, note: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? {
              ...c,
              balanceSyp: Math.max(0, c.balanceSyp - amountSyp),
              payments: [
                { id: safeId('cp'), customerId, amountSyp, note, createdAt: nowIso },
                ...c.payments,
              ],
              updatedAt: nowIso,
            }
          : c
      ),
      syncQueue: queueSync(prev, 'customers', customerId),
    }));
  };

  const handleUpdateClaimStatus = (claimId: string, status: ClaimStatus) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      claims: prev.claims.map((c) =>
        c.id === claimId && c.status !== 'collected'
          ? { ...c, status, updatedAt: nowIso }
          : c
      ),
      syncQueue: queueSync(prev, 'claims', claimId),
    }));
  };

  const handleUpdateSettings = (patch: Partial<PharmacySettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleAddBranch = (branch: Branch) => {
    setState((prev) => ({
      ...prev,
      branches: [...prev.branches, branch],
      syncQueue: queueSync(prev, 'branches', branch.id),
    }));
  };

  const handleSignOut = async () => {
    await signOutPharmacy();
    setSyncMessage(
      tx(
        'تم تسجيل الخروج. التطبيق مستمر بالعمل محلياً بدون إنترنت.',
        'Signed out. The app continues working offline locally.'
      )
    );
    showToast(tx('تم تسجيل الخروج', 'Signed out'));
  };

  const handlePushSync = async () => {
    setSyncBusy(true);
    setSyncMessage('');
    try {
      const { pushedCount } = await pushStateToCloud(state);
      const nowIso = new Date().toISOString();
      setState((prev) => ({ ...prev, syncQueue: [], lastSyncedAt: nowIso }));
      const msg = tx(
        `تمت مزامنة ورفع ${pushedCount} سجل إلى السحابة.`,
        `Synced and uploaded ${pushedCount} records to the cloud.`
      );
      setSyncMessage(msg);
      showToast(msg);
    } catch (err) {
      setSyncMessage(
        err instanceof Error ? err.message : tx('تعذرت المزامنة حالياً.', 'Sync failed right now.')
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullSync = async () => {
    setSyncBusy(true);
    setSyncMessage('');
    try {
      const pulled = await pullStateFromCloud(state);
      if (pulled.pulledCount === 0) {
        setSyncMessage(
          tx(
            'لا توجد بيانات مرفوعة بعد في السحابة لهذا الحساب.',
            'No cloud data uploaded yet for this account.'
          )
        );
      } else {
        const nowIso = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          branches: pulled.branches ?? prev.branches,
          medicines: pulled.medicines ?? prev.medicines,
          suppliers: pulled.suppliers ?? prev.suppliers,
          customers: pulled.customers ?? prev.customers,
          sales: pulled.sales ?? prev.sales,
          purchases: pulled.purchases ?? prev.purchases,
          claims: pulled.claims ?? prev.claims,
          lastSyncedAt: nowIso,
        }));
        const msg = tx(
          `تم جلب ${pulled.pulledCount} سجل محدث من السحابة.`,
          `Fetched ${pulled.pulledCount} updated records from the cloud.`
        );
        setSyncMessage(msg);
        showToast(msg);
      }
    } catch (err) {
      setSyncMessage(
        err instanceof Error
          ? err.message
          : tx('تعذر جلب التحديثات من السحابة.', 'Could not fetch cloud updates.')
      );
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRefreshData = async () => {
    if (!isOnline) {
      showToast(
        tx(
          'أنت تعمل دون اتصال — ستتم المزامنة فور عودة الإنترنت.',
          'You are offline — changes will sync once back online.'
        )
      );
      return;
    }
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await handlePullSync();
  };

  const activePrimaryTab = getParentPrimaryTab(activeSection);

  const navigatePrimary = (tab: PrimaryTab) => {
    if (tab === 'inventory') setInventoryInitialFilter('all');
    setActiveSection(tab);
  };

  return (
    <div dir={dir} className="min-h-screen bg-[#060B09] text-[#EDF7F2] flex">
      {/* Desktop Sidebar — 5 Primary Tabs matching mobile bottom bar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-[#09120E] border-e border-[#1E332B] sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-[#172821]">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt={tx('صيدلياتي', 'Saydaliyati')} className="w-9 h-9 rounded-xl shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-lg text-[#EDF7F2] leading-tight truncate">
                {tx('صيدلياتي', 'Saydaliyati')}
              </div>
              <div className="text-[11px] text-[#7FA092] truncate">{activeBranch?.name}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label={tx('التنقل الرئيسي', 'Main navigation')}>
          {PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = activePrimaryTab === item.id;
            const label = isEn ? item.labelEn : item.labelAr;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigatePrimary(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30'
                    : 'text-[#A7C4B8] border border-transparent hover:bg-[#101E19] hover:text-[#EDF7F2]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{label}</span>
                </span>
                {item.id === 'more' && unreadNotifications > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#172821] space-y-2.5">
          <button
            type="button"
            onClick={() => (user ? setActiveSection('profile') : setAuthModalOpen(true))}
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-semibold text-[#EDF7F2] hover:border-[#10B981]/45 flex items-center gap-2 truncate cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="truncate">{userLabel || tx('تسجيل الدخول / حساب', 'Sign in / Account')}</span>
          </button>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Header (mobile 52px + desktop 58px) */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-[58px] px-3.5 lg:px-6 bg-[#09120E]/95 backdrop-blur border-b border-[#1E332B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/icon.svg"
              alt={tx('صيدلياتي', 'Saydaliyati')}
              className="w-7 h-7 rounded-lg shrink-0 lg:hidden"
            />
            <span className="font-bold text-base text-[#EDF7F2] truncate lg:hidden">
              {tx('صيدلياتي', 'Saydaliyati')}
            </span>
            <div className="hidden lg:flex items-center gap-2 text-sm text-[#A7C4B8] truncate">
              <span>{state.settings.pharmacyName}</span>
              <span aria-hidden="true" className="text-[#3A5A4C]">/</span>
              <span className="font-bold text-[#EDF7F2]">
                {(() => {
                  const found = PRIMARY_TABS.find((t) => t.id === activePrimaryTab);
                  return found ? (isEn ? found.labelEn : found.labelAr) : '';
                })()}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              dir="ltr"
              className="hidden md:inline-block font-mono text-xs text-[#7FA092] tabular-nums me-2"
            >
              1$ = {state.settings.exchangeRate.toLocaleString('en-US')} SYP
            </span>

            {/* Language Switcher (Arabic <-> English) */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={tx('التبديل إلى اللغة الإنجليزية', 'Switch to Arabic')}
              title={tx('English', 'العربية')}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-bold text-[#EDF7F2] hover:border-[#10B981]/50 hover:text-[#34D399] whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#34D399]" />
              <span>{isEn ? 'عربي' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRefreshData()}
              disabled={syncBusy}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 rounded-xl border border-[#1E332B] bg-[#0C1612] text-xs font-semibold text-[#34D399] hover:border-[#10B981]/50 whitespace-nowrap cursor-pointer disabled:opacity-50"
              aria-label={tx('تحديث البيانات', 'Refresh Data')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{tx('تحديث البيانات', 'Refresh')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('notifications')}
              aria-label={tx('الإشعارات', 'Notifications')}
              className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#EDF7F2] hover:border-[#10B981]/45 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={tx('توسيع الشاشة', 'Toggle fullscreen')}
              title={tx('توسيع الشاشة', 'Toggle fullscreen')}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#1E332B] bg-[#0C1612] text-[#A7C4B8] hover:text-[#EDF7F2] cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => (user ? setActiveSection('profile') : setAuthModalOpen(true))}
              aria-label={tx('الحساب وتسجيل الدخول', 'Account & Sign in')}
              className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-[#10B981]/35 bg-[#10B981]/12 text-[#34D399] cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Fixed Blue Offline Banner (per spec) */}
        {!isOnline && (
          <div className="sticky top-[52px] lg:top-[58px] z-20 bg-[#1D4ED8] text-white px-4 py-2 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span className="font-bold truncate">
                {tx('أنت تعمل دون اتصال', 'You are working offline')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshData()}
              className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tx('تحديث البيانات', 'Refresh Data')}
            </button>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="fixed top-16 start-4 end-4 sm:start-auto sm:w-96 z-50 rounded-xl border border-[#10B981]/45 bg-[#0D2118] px-4 py-3 text-xs font-semibold text-[#6EE7B7] shadow-xl"
          >
            {toast}
          </div>
        )}

        <main className="flex-1 p-3.5 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'pos' && (
            <POSView
              medicines={state.medicines}
              customers={state.customers}
              cashboxes={state.cashboxes}
              settings={state.settings}
              todayRevenueSyp={todaySummary.revenueSyp}
              todayInvoices={todaySummary.invoiceCount}
              alertCount={alertCount}
              onCheckout={handleCheckout}
              onNavigateAlerts={() => {
                setInventoryInitialFilter('expiry');
                setActiveSection('inventory');
              }}
              onAddNewWithBarcode={(code) => {
                setPendingAddBarcode(code || ' ');
                setInventoryInitialFilter('all');
                setActiveSection('inventory');
              }}
              onOpenManualAdd={() => {
                setPendingAddBarcode(' ');
                setInventoryInitialFilter('all');
                setActiveSection('inventory');
              }}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              key={inventoryInitialFilter}
              medicines={state.medicines}
              settings={state.settings}
              initialFilter={inventoryInitialFilter}
              pendingAddBarcode={pendingAddBarcode}
              onConsumePendingBarcode={() => setPendingAddBarcode(null)}
              onSaveMedicine={handleSaveMedicine}
              onDeleteMedicine={handleDeleteMedicine}
              onImportMedicines={handleImportMedicines}
              onExcelImport={handleExcelImport}
              onUpdatePrice={handleUpdatePrice}
              onBulkUpdatePrices={handleBulkUpdatePrices}
            />
          )}

          {activeSection === 'catalog' && (
            <CatalogView
              medicines={state.medicines}
              settings={state.settings}
              onAddFromCatalog={handleAddFromCatalog}
            />
          )}

          {activeSection === 'sections' && (
            <SectionsHubView
              onNavigateSection={(sec) => setActiveSection(sec)}
              onOpenReport={(reportId) => {
                setActiveReport(reportId);
                setActiveSection('reports');
              }}
              onOpenScanner={() => setGlobalScannerOpen(true)}
              stats={{
                purchasesCount: state.purchases.length,
                movementsCount: state.movements.length,
                vouchersCount: state.vouchers.length,
                debtsCount: state.customers.filter((c) => c.balanceSyp > 0).length,
                salesCount: state.sales.length,
                expiringCount,
                prescriptionsCount: state.prescriptions.length,
              }}
            />
          )}

          {activeSection === 'more' && (
            <MoreHubView
              onNavigateSection={(sec) => setActiveSection(sec)}
              onStartTour={() => setTourOpen(true)}
              unreadNotifications={unreadNotifications}
              pharmacyName={state.settings.pharmacyName}
              userLabel={userLabel}
            />
          )}

          {activeSection === 'reports' && (
            <DetailedReportsView
              activeReport={activeReport}
              onSelectReport={setActiveReport}
              onBack={() => setActiveSection('sections')}
              sales={state.sales}
              purchases={state.purchases}
              medicines={state.medicines}
              customers={state.customers}
              suppliers={state.suppliers}
              claims={state.claims}
              prescriptions={state.prescriptions}
              expenses={state.expenses}
              currency={state.settings.defaultCurrency}
              exchangeRate={state.settings.exchangeRate}
              expiryWarningDays={state.settings.expiryWarningDays}
              onPrintSale={(s) => setReceiptSale(s)}
            />
          )}

          {activeSection === 'purchases' && (
            <PurchasesView
              suppliers={state.suppliers}
              purchases={state.purchases}
              medicines={state.medicines}
              activeBranchId={state.settings.activeBranchId}
              exchangeRate={state.settings.exchangeRate}
              onAddSupplier={handleAddSupplier}
              onPaySupplier={handlePaySupplier}
              onRecordPurchase={handleRecordPurchase}
              onImportPurchaseInvoice={handleImportPurchaseInvoice}
            />
          )}

          {(activeSection === 'customers' || activeSection === 'suppliers') &&
            (activeSection === 'suppliers' ? (
              <PurchasesView
                suppliers={state.suppliers}
                purchases={state.purchases}
                medicines={state.medicines}
                activeBranchId={state.settings.activeBranchId}
                exchangeRate={state.settings.exchangeRate}
                onAddSupplier={handleAddSupplier}
                onPaySupplier={handlePaySupplier}
                onRecordPurchase={handleRecordPurchase}
                onImportPurchaseInvoice={handleImportPurchaseInvoice}
              />
            ) : (
              <CustomersView
                customers={state.customers}
                settings={state.settings}
                onAddCustomer={handleAddCustomer}
                onCollectPayment={handleCollectPayment}
              />
            ))}

          {activeSection === 'insurance' && (
            <InsuranceView
              claims={state.claims}
              settings={state.settings}
              onUpdateClaimStatus={handleUpdateClaimStatus}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsSyncView
              state={state}
              user={user}
              isOnline={isOnline}
              syncBusy={syncBusy}
              syncMessage={syncMessage}
              onUpdateSettings={handleUpdateSettings}
              onAddBranch={handleAddBranch}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={handleSignOut}
              onPushSync={handlePushSync}
              onPullSync={handlePullSync}
              onRestoreBackup={(restored) => setState(restored)}
            />
          )}

          {ERP_SECTIONS.includes(activeSection) && (
            <ErpModulesView
              section={activeSection}
              state={state}
              userEmailOrPhone={userLabel}
              onBack={() =>
                setActiveSection(
                  activeSection === 'opening' ||
                    activeSection === 'movements' ||
                    activeSection === 'vouchers'
                    ? 'sections'
                    : 'more'
                )
              }
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={() => void handleSignOut()}
              onStartTour={() => setTourOpen(true)}
              onRecordOpeningInvoice={handleRecordOpeningInvoice}
              onAddVoucher={handleAddVoucher}
              onAddExpense={handleAddExpense}
              onAddExpenseCategory={handleAddExpenseCategory}
              onRecordReturn={handleRecordReturn}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onAddStaff={handleAddStaff}
              onToggleStaff={handleToggleStaff}
              onAddUnit={handleAddUnit}
              onUpdateCurrencyRate={handleUpdateCurrencyRate}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label={tx('تنقل الهاتف', 'Mobile navigation')}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-[62px] bg-[#09120E]/95 backdrop-blur-md border-t border-[#1E332B] grid grid-cols-5 items-center pb-safe"
      >
        {PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = activePrimaryTab === item.id;
          const label = isEn ? item.labelEn : item.labelAr;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigatePrimary(item.id)}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
                active ? 'text-[#34D399]' : 'text-[#7FA092]'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {item.id === 'more' && unreadNotifications > 0 && (
                  <span className="absolute -top-0.5 -end-1 w-2 h-2 rounded-full bg-rose-500" />
                )}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Thermal Receipt Modal */}
      {receiptSale && (
        <ThermalReceiptModal
          sale={receiptSale}
          settings={state.settings}
          branch={activeBranch}
          onWidthChange={(width) => handleUpdateSettings({ receiptWidth: width })}
          onClose={() => setReceiptSale(null)}
        />
      )}

      {/* Global Barcode Scanner from Sections Hub */}
      {globalScannerOpen && (
        <BarcodeScannerModal
          title={tx('مسح باركود الدواء', 'Scan Medicine Barcode')}
          subtitle={tx(
            'ابحث عن الدواء في مخزونك أو أضفه مباشرةً',
            'Find this medicine in inventory or add it directly'
          )}
          onDetected={(code) => {
            setGlobalScannerOpen(false);
            setPendingAddBarcode(code);
            setInventoryInitialFilter('all');
            setActiveSection('inventory');
          }}
          onClose={() => setGlobalScannerOpen(false)}
        />
      )}

      {/* Email / Phone OTP / Google Auth Modal */}
      {authModalOpen && (
        <AuthModal
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}

      {/* Interactive First-Run Onboarding Tour */}
      {tourOpen && (
        <OnboardingTour
          onFinish={(targetTab) => {
            setTourOpen(false);
            handleUpdateSettings({ onboardingCompleted: true });
            if (targetTab) setActiveSection(targetTab);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PharmacyApp />
    </ErrorBoundary>
  );
}
