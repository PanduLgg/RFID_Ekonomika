import { initializeApp, getApps } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc, 
  getDocFromServer,
  collection,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  query,
  where,
  Unsubscribe,
  Firestore
} from 'firebase/firestore';

export { query, where };

export const INTERNAL_AUTH_DOMAIN = 'presensi.ekonomika.local';

export function usernameToAuthEmail(username: string): string {
  const clean = (username || '').trim().toLowerCase();
  if (clean.includes('@')) {
    return clean;
  }
  return `${clean}@${INTERNAL_AUTH_DOMAIN}`;
}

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

import appletConfig from '../../firebase-applet-config.json';

// Konfigurasi Firebase dari Environment Variables atau firebase-applet-config.json
const rawConfig = appletConfig as {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
};

const envFirebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
};

const hasEnvConfig = Boolean(
  envFirebaseConfig.apiKey &&
  envFirebaseConfig.projectId
);

const fallbackFirebaseConfig = {
  apiKey: (rawConfig.apiKey || '').trim(),
  authDomain: (rawConfig.authDomain || '').trim(),
  projectId: (rawConfig.projectId || '').trim(),
  storageBucket: (rawConfig.storageBucket || '').trim(),
  messagingSenderId: (rawConfig.messagingSenderId || '').trim(),
  appId: (rawConfig.appId || '').trim(),
};

const isUsingAppletFallback = !hasEnvConfig && Boolean(
  fallbackFirebaseConfig.apiKey &&
  fallbackFirebaseConfig.projectId
);

if (import.meta.env.DEV && isUsingAppletFallback) {
  console.warn(
    '[Firebase] Menggunakan fallback sementara dari firebase-applet-config.json karena VITE_FIREBASE_* belum diisi.'
  );
}

const firebaseConfig = hasEnvConfig
  ? envFirebaseConfig
  : fallbackFirebaseConfig;

const rawEnvDbId = import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim();
export const firestoreDatabaseId: string | undefined = 
  rawEnvDbId && rawEnvDbId !== '(default)' ? rawEnvDbId : undefined;

// Cek apakah konfigurasi environment telah diisi
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId
);

if (!isFirebaseConfigured) {
  console.warn(
    '[Firebase] Variabel konfigurasi Firebase belum terisi. ' +
    'Aplikasi berjalan dalam mode penyimpanan lokal (offline/localStorage).'
  );
}

// Fallback dummy config agar initializeApp & getFirestore tidak crash saat env vars belum disetel
const activeConfig = isFirebaseConfigured
  ? firebaseConfig
  : {
      apiKey: 'dummy-api-key-for-local-mode',
      authDomain: 'local-app.firebaseapp.com',
      projectId: 'local-app',
      storageBucket: 'local-app.appspot.com',
      messagingSenderId: '000000000000',
      appId: '1:000000000000:web:000000000000',
    };

// Initialize Firebase App
const app = initializeApp(activeConfig);
export const auth = getAuth(app);

export function getSecondaryAuth(): Auth {
  const existingApp = getApps().find(a => a.name === 'SecondaryUserCreator');
  if (existingApp) {
    return getAuth(existingApp);
  }
  const secondaryApp = initializeApp(activeConfig, 'SecondaryUserCreator');
  return getAuth(secondaryApp);
}

// Inisialisasi Firestore dengan IndexedDB Persistent Cache bawaan (multi-tab support)
let dbInstance: Firestore;
try {
  const cacheSettings = {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  };
  dbInstance = firestoreDatabaseId && firestoreDatabaseId !== '(default)'
    ? initializeFirestore(app, cacheSettings, firestoreDatabaseId)
    : initializeFirestore(app, cacheSettings);
} catch {
  // Fallback jika Firestore sudah pernah diinisialisasi atau lingkungan tidak mendukung IndexedDB
  dbInstance = firestoreDatabaseId && firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firestoreDatabaseId)
    : getFirestore(app);
}
export const db = dbInstance;

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  if (!isFirebaseConfigured) {
    return {
      error: 'Firebase is not configured in environment variables (VITE_FIREBASE_*)',
      operationType,
      path,
      authInfo: { userId: null, email: null, emailVerified: null, isAnonymous: null, tenantId: null, providerInfo: [] }
    };
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

// Helper to recursively sanitize objects and arrays before sending to Firestore (removes undefined fields)
export function sanitizeForFirestore<T = any>(input: T): any {
  if (input === undefined) {
    return null;
  }
  if (input === null || typeof input !== 'object') {
    return input;
  }
  if (input instanceof Date) {
    return input;
  }
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => {
        if (item !== null && typeof item === 'object' && !(item instanceof Date)) {
          return sanitizeForFirestore(item);
        }
        return item ?? null;
      });
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
        result[key] = sanitizeForFirestore(value);
      } else {
        result[key] = value;
      }
    }
  }
  return result;
}

// Test Connection Helper
export async function testFirestoreConnection(): Promise<boolean> {
  if (!isFirebaseConfigured) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'settings', 'connection-test'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline, using local storage cache.');
    }
    return false;
  }
}
