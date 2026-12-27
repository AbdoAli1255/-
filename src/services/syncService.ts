import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  Branch,
  Customer,
  InsuranceClaim,
  Medicine,
  PharmacyState,
  Purchase,
  Sale,
  Supplier,
} from '../types/pharmacy';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `id-${Date.now()}`;
}

export async function ensureWorkspace(state: PharmacyState): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('يجب تسجيل الدخول أولاً لتفعيل المزامنة السحابية.');
  const wsPath = `workspaces/${user.uid}`;
  const wsRef = doc(db, 'workspaces', user.uid);

  try {
    const snap = await getDoc(wsRef);
    const payload = {
      ownerId: user.uid,
      name: state.settings.pharmacyName.slice(0, 120) || 'صيدلياتي',
      exchangeRate: Math.max(1, state.settings.exchangeRate || 13500),
      defaultBranchId: sanitizeId(state.settings.activeBranchId),
      receiptWidth: state.settings.receiptWidth === '58mm' ? '58mm' : '80mm',
      licenseNumber: (state.settings.licenseNumber || '').slice(0, 80),
      address: (state.settings.address || '').slice(0, 200),
      phone: (state.settings.phone || '').slice(0, 40),
    };
    if (!snap.exists()) {
      await setDoc(wsRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(wsRef, {
        name: payload.name,
        exchangeRate: payload.exchangeRate,
        defaultBranchId: payload.defaultBranchId,
        receiptWidth: payload.receiptWidth,
        licenseNumber: payload.licenseNumber,
        address: payload.address,
        phone: payload.phone,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function pushStateToCloud(state: PharmacyState): Promise<{ pushedCount: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('يجب تسجيل الدخول بحساب Google للمزامنة.');
  const uid = user.uid;

  await ensureWorkspace(state);

  let pushedCount = 0;

  // Use safe batches (<= 400 ops per batch)
  const commitOps = async (ops: Array<(batch: ReturnType<typeof writeBatch>) => void>) => {
    for (let i = 0; i < ops.length; i += 350) {
      const batch = writeBatch(db);
      for (const fn of ops.slice(i, i + 350)) {
        fn(batch);
      }
      await batch.commit();
      pushedCount += Math.min(350, ops.length - i);
    }
  };

  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const b of state.branches.slice(0, 25)) {
      const bId = sanitizeId(b.id);
      const ref = doc(db, 'workspaces', uid, 'branches', bId);
      ops.push((batch) =>
        batch.set(ref, {
          ownerId: uid,
          name: b.name.slice(0, 100),
          city: (b.city || '').slice(0, 60),
          address: (b.address || '').slice(0, 200),
          phone: (b.phone || '').slice(0, 40),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    // Push medicines (up to 250 most relevant)
    for (const m of state.medicines.slice(0, 250)) {
      const mId = sanitizeId(m.id);
      const ref = doc(db, 'workspaces', uid, 'medicines', mId);
      ops.push((batch) =>
        batch.set(ref, {
          ownerId: uid,
          branchId: sanitizeId(m.branchId || state.settings.activeBranchId),
          tradeNameAr: m.tradeNameAr.slice(0, 140),
          tradeNameEn: (m.tradeNameEn || '').slice(0, 140),
          activeIngredient: (m.activeIngredient || '').slice(0, 160),
          company: (m.company || 'محلي').slice(0, 100),
          category: (m.category || 'عام').slice(0, 80),
          dosageForm: (m.dosageForm || 'أقراص').slice(0, 60),
          barcode: (m.barcode || '').slice(0, 64),
          costSyp: Math.max(0, Number(m.costSyp) || 0),
          priceSyp: Math.max(0, Number(m.priceSyp) || 0),
          stock: Math.max(0, Number(m.stock) || 0),
          minStock: Math.max(0, Number(m.minStock) || 0),
          expiryDate: (m.expiryDate || '2028-01-01').slice(0, 20),
          batchNumber: (m.batchNumber || '').slice(0, 60),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const sup of state.suppliers.slice(0, 100)) {
      const sId = sanitizeId(sup.id);
      const ref = doc(db, 'workspaces', uid, 'suppliers', sId);
      ops.push((batch) =>
        batch.set(ref, {
          ownerId: uid,
          name: sup.name.slice(0, 120),
          city: (sup.city || '').slice(0, 60),
          phone: (sup.phone || '').slice(0, 40),
          balanceSyp: Number(sup.balanceSyp) || 0,
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const cus of state.customers.slice(0, 100)) {
      const cId = sanitizeId(cus.id);
      const ref = doc(db, 'workspaces', uid, 'customers', cId);
      ops.push((batch) =>
        batch.set(ref, {
          ownerId: uid,
          name: cus.name.slice(0, 120),
          phone: (cus.phone || '').slice(0, 40),
          notes: (cus.notes || '').slice(0, 300),
          balanceSyp: Number(cus.balanceSyp) || 0,
          updatedAt: serverTimestamp(),
        })
      );
    }

    await commitOps(ops);

    // Push immutable sales / purchases / claims only if not yet present in cloud
    for (const s of state.sales.slice(0, 50)) {
      const sId = sanitizeId(s.id);
      const sRef = doc(db, 'workspaces', uid, 'sales', sId);
      const exists = await getDoc(sRef);
      if (!exists.exists()) {
        await setDoc(sRef, {
          ownerId: uid,
          branchId: sanitizeId(s.branchId),
          invoiceNumber: s.invoiceNumber.slice(0, 60),
          itemsSummary: (s.itemsSummary || '').slice(0, 600),
          itemsCount: Math.max(1, s.itemsCount || 1),
          subtotalSyp: Math.max(0, s.subtotalSyp),
          discountSyp: Math.max(0, s.discountSyp),
          totalSyp: Math.max(0, s.totalSyp),
          costTotalSyp: Math.max(0, s.costTotalSyp),
          profitSyp: s.profitSyp,
          paidSyp: Math.max(0, s.paidSyp),
          currency: s.currency === 'USD' ? 'USD' : 'SYP',
          exchangeRateUsed: Math.max(1, s.exchangeRateUsed),
          paymentType: s.paymentType,
          customerName: (s.customerName || '').slice(0, 120),
          insurerName: (s.insurerName || '').slice(0, 120),
          coveragePercent: Math.min(100, Math.max(0, s.coveragePercent ?? 0)),
          insuranceShareSyp: Math.max(0, s.insuranceShareSyp ?? 0),
          patientShareSyp: Math.max(0, s.patientShareSyp ?? 0),
          createdAt: serverTimestamp(),
        });
        pushedCount++;
      }
    }

    for (const p of state.purchases.slice(0, 50)) {
      const pId = sanitizeId(p.id);
      const pRef = doc(db, 'workspaces', uid, 'purchases', pId);
      const exists = await getDoc(pRef);
      if (!exists.exists()) {
        await setDoc(pRef, {
          ownerId: uid,
          branchId: sanitizeId(p.branchId),
          invoiceNumber: p.invoiceNumber.slice(0, 60),
          supplierId: sanitizeId(p.supplierId),
          supplierName: p.supplierName.slice(0, 120),
          totalSyp: Math.max(0, p.totalSyp),
          paidSyp: Math.max(0, p.paidSyp),
          itemsCount: Math.max(1, p.itemsCount || 1),
          notes: (p.notes || '').slice(0, 300),
          createdAt: serverTimestamp(),
        });
        pushedCount++;
      }
    }

    for (const cl of state.claims.slice(0, 50)) {
      const clId = sanitizeId(cl.id);
      const clRef = doc(db, 'workspaces', uid, 'claims', clId);
      const exists = await getDoc(clRef);
      if (!exists.exists()) {
        await setDoc(clRef, {
          ownerId: uid,
          branchId: sanitizeId(cl.branchId),
          invoiceNumber: cl.invoiceNumber.slice(0, 60),
          insurerName: cl.insurerName.slice(0, 120),
          patientName: (cl.patientName || '').slice(0, 120),
          policyNumber: (cl.policyNumber || '').slice(0, 60),
          amountSyp: Math.max(0, cl.amountSyp),
          coveragePercent: Math.min(100, Math.max(0, cl.coveragePercent)),
          status: cl.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushedCount++;
      } else if (exists.data().status !== 'collected' && exists.data().status !== cl.status) {
        await updateDoc(clRef, {
          status: cl.status,
          updatedAt: serverTimestamp(),
        });
        pushedCount++;
      }
    }

    return { pushedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${uid}`);
  }
}

export async function pullStateFromCloud(
  current: PharmacyState
): Promise<Partial<PharmacyState> & { pulledCount: number }> {
  const user = auth.currentUser;
  if (!user) throw new Error('يجب تسجيل الدخول بحساب Google للمزامنة.');
  const uid = user.uid;

  try {
    const readSub = async (sub: string) => {
      const q = query(
        collection(db, 'workspaces', uid, sub),
        where('ownerId', '==', uid),
        limit(250)
      );
      return getDocs(q);
    };

    const [branchesSnap, medsSnap, supSnap, cusSnap, salesSnap, purSnap, claimsSnap] =
      await Promise.all([
        readSub('branches'),
        readSub('medicines'),
        readSub('suppliers'),
        readSub('customers'),
        readSub('sales'),
        readSub('purchases'),
        readSub('claims'),
      ]);

    const pulledCount =
      branchesSnap.size +
      medsSnap.size +
      supSnap.size +
      cusSnap.size +
      salesSnap.size +
      purSnap.size +
      claimsSnap.size;

    if (pulledCount === 0) {
      return { pulledCount: 0 };
    }

    const toIso = (val: unknown): string => {
      if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
        return (val as { toDate: () => Date }).toDate().toISOString();
      }
      return new Date().toISOString();
    };

    const branches: Branch[] = branchesSnap.empty
      ? current.branches
      : branchesSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            city: String(data.city || ''),
            address: data.address ? String(data.address) : undefined,
            phone: data.phone ? String(data.phone) : undefined,
            createdAt: toIso(data.createdAt),
          };
        });

    const medicines: Medicine[] = medsSnap.empty
      ? current.medicines
      : medsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            branchId: String(data.branchId || current.settings.activeBranchId),
            tradeNameAr: String(data.tradeNameAr || ''),
            tradeNameEn: String(data.tradeNameEn || ''),
            activeIngredient: String(data.activeIngredient || ''),
            company: String(data.company || ''),
            category: String(data.category || 'عام'),
            dosageForm: String(data.dosageForm || 'أقراص'),
            barcode: String(data.barcode || ''),
            costSyp: Number(data.costSyp) || 0,
            priceSyp: Number(data.priceSyp) || 0,
            stock: Number(data.stock) || 0,
            minStock: Number(data.minStock) || 0,
            expiryDate: String(data.expiryDate || '2028-01-01'),
            batchNumber: String(data.batchNumber || ''),
            updatedAt: toIso(data.updatedAt),
          };
        });

    const suppliers: Supplier[] = supSnap.empty
      ? current.suppliers
      : supSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            city: String(data.city || ''),
            phone: String(data.phone || ''),
            balanceSyp: Number(data.balanceSyp) || 0,
            updatedAt: toIso(data.updatedAt),
          };
        });

    const existingCustomersById = new Map(current.customers.map((c) => [c.id, c]));
    const customers: Customer[] = cusSnap.empty
      ? current.customers
      : cusSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            phone: String(data.phone || ''),
            notes: data.notes ? String(data.notes) : undefined,
            balanceSyp: Number(data.balanceSyp) || 0,
            payments: existingCustomersById.get(d.id)?.payments || [],
            updatedAt: toIso(data.updatedAt),
          };
        });

    const existingSalesById = new Map(current.sales.map((s) => [s.id, s]));
    const sales: Sale[] = salesSnap.empty
      ? current.sales
      : salesSnap.docs.map((d) => {
          const data = d.data();
          const prev = existingSalesById.get(d.id);
          return {
            id: d.id,
            invoiceNumber: String(data.invoiceNumber || ''),
            branchId: String(data.branchId || current.settings.activeBranchId),
            items: prev?.items || [],
            itemsSummary: String(data.itemsSummary || ''),
            itemsCount: Number(data.itemsCount) || 1,
            subtotalSyp: Number(data.subtotalSyp) || 0,
            discountSyp: Number(data.discountSyp) || 0,
            totalSyp: Number(data.totalSyp) || 0,
            costTotalSyp: Number(data.costTotalSyp) || 0,
            profitSyp: Number(data.profitSyp) || 0,
            paidSyp: Number(data.paidSyp) || 0,
            currency: data.currency === 'USD' ? 'USD' : 'SYP',
            exchangeRateUsed: Number(data.exchangeRateUsed) || current.settings.exchangeRate,
            paymentType: data.paymentType as Sale['paymentType'],
            customerName: data.customerName ? String(data.customerName) : undefined,
            insurerName: data.insurerName ? String(data.insurerName) : undefined,
            coveragePercent: Number(data.coveragePercent) || 0,
            insuranceShareSyp: Number(data.insuranceShareSyp) || 0,
            patientShareSyp: Number(data.patientShareSyp) || 0,
            createdAt: toIso(data.createdAt),
          };
        });

    const existingPurById = new Map(current.purchases.map((p) => [p.id, p]));
    const purchases: Purchase[] = purSnap.empty
      ? current.purchases
      : purSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            invoiceNumber: String(data.invoiceNumber || ''),
            branchId: String(data.branchId || current.settings.activeBranchId),
            supplierId: String(data.supplierId || ''),
            supplierName: String(data.supplierName || ''),
            items: existingPurById.get(d.id)?.items || [],
            totalSyp: Number(data.totalSyp) || 0,
            paidSyp: Number(data.paidSyp) || 0,
            itemsCount: Number(data.itemsCount) || 1,
            notes: data.notes ? String(data.notes) : undefined,
            createdAt: toIso(data.createdAt),
          };
        });

    const claims: InsuranceClaim[] = claimsSnap.empty
      ? current.claims
      : claimsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            invoiceNumber: String(data.invoiceNumber || ''),
            branchId: String(data.branchId || current.settings.activeBranchId),
            insurerName: String(data.insurerName || ''),
            patientName: String(data.patientName || ''),
            policyNumber: String(data.policyNumber || ''),
            amountSyp: Number(data.amountSyp) || 0,
            coveragePercent: Number(data.coveragePercent) || 0,
            status: data.status as InsuranceClaim['status'],
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          };
        });

    return { branches, medicines, suppliers, customers, sales, purchases, claims, pulledCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `workspaces/${uid}`);
  }
}
