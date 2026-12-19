/**
 * Firestore Core Services & Multi-Tenant Path Resolvers
 * Menyediakan utilitas path resolusi standar dan pembungkus akses database
 */

import { 
  doc, 
  collection, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  onSnapshot, 
  writeBatch,
  getDocFromServer,
  query,
  where,
  limit,
  Unsubscribe
} from 'firebase/firestore';

import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
  sanitizeForFirestore,
  isFirebaseConfigured,
  testFirestoreConnection
} from '../lib/firebase';

// Multi-tenant configuration
export const DEFAULT_TENANT_ID = import.meta.env.VITE_TENANT_ID || 'default_school';

/**
 * Mendapatkan Tenant ID aktif untuk multi-tenant Firestore
 */
export function getActiveTenantId(): string {
  try {
    const customTenant = localStorage.getItem('active_tenant_id');
    if (customTenant && customTenant.trim()) {
      return customTenant.trim();
    }
  } catch {
    // Ignore localStorage access errors
  }
  return DEFAULT_TENANT_ID;
}

/**
 * Menyelesaikan path koleksi Firestore yang siap multi-tenant
 * @param collectionName Nama koleksi dasar (e.g., 'early_checkout_tickets', 'attendance_records')
 */
export function resolveCollectionPath(collectionName: string): string {
  const cleanName = collectionName.replace(/^\/+|\/+$/g, '');
  // Default direct collection for seamless backward compatibility
  return cleanName;
}

/**
 * Menyelesaikan path dokumen Firestore yang siap multi-tenant
 * @param collectionName Nama koleksi dasar
 * @param docId ID dokumen
 */
export function resolveDocPath(collectionName: string, docId: string): string {
  const cleanCollection = resolveCollectionPath(collectionName);
  const cleanDocId = docId.replace(/^\/+|\/+$/g, '');
  return `${cleanCollection}/${cleanDocId}`;
}

/**
 * Menyelesaikan kunci penyimpanan lokal (localStorage) dengan namespace multi-tenant
 * @param key Kunci dasar penyimpanan
 */
export function resolveStorageKey(key: string): string {
  const cleanKey = key.replace(/^\/+|\/+$/g, '');
  return `presensi_rfid_${cleanKey}`;
}

// Re-export Firestore instance dan method esensial
export {
  db,
  auth,
  OperationType,
  handleFirestoreError,
  sanitizeForFirestore,
  isFirebaseConfigured,
  testFirestoreConnection,
  doc,
  collection,
  setDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocFromServer,
  query,
  where,
  limit
};
export type { Unsubscribe };
