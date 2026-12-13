import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp,
  type Query,
  type QuerySnapshot,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBdLHVyUXUB0aN3cWlOEzrH9uD195ZCNKE',
  authDomain: 'arslan-courses.firebaseapp.com',
  projectId: 'arslan-courses',
  storageBucket: 'arslan-courses.firebasestorage.app',
  messagingSenderId: '157166640929',
  appId: '1:157166640929:web:33a5ee467a8261fd12a860',
  measurementId: 'G-SPVSQ2WDVK',
};

export const ALLOWED_ADMIN_UID = 'zWzLAjJjevTN3DGtp1erpjIL3lx1';
export const DEFAULT_WHATSAPP_LINK = 'https://whatsapp.com/channel/0029Vb87LRw0G0XYH0zxCA1K';
export const MAX_COURSES_PER_PAGE = 10;

export const app = initializeApp(firebaseConfig);
isSupported()
  .then((ok) => {
    if (ok) getAnalytics(app);
  })
  .catch(() => {});

export const auth = getAuth(app);
export const db = getFirestore(app);

export interface CourseItem {
  id: string;
  title: string;
  description?: string;
  imageUrl: string;
  courseLink: string;
  pageNumber?: number;
  createdAt?: { toMillis?: () => number } | null;
  updatedAt?: { toMillis?: () => number } | null;
}

export interface PageConfig {
  number: number;
  title: string;
}

export interface PopupSettings {
  enabled: boolean;
  title: string;
  description: string;
  whatsappLink: string;
}

export const DEFAULT_POPUP_SETTINGS: PopupSettings = {
  enabled: true,
  title: 'Join Our WhatsApp Channel',
  description:
    'Get instant updates whenever new premium courses and exclusive resources are added to Arslan Courses!',
  whatsappLink: DEFAULT_WHATSAPP_LINK,
};

export function safeUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return 'https://' + trimmed;
  return '';
}

export function getTimestampMillis(item: { createdAt?: { toMillis?: () => number } | null }): number {
  return item.createdAt && typeof item.createdAt.toMillis === 'function'
    ? item.createdAt.toMillis()
    : 0;
}

export function sortCoursesNewestFirst(items: CourseItem[]): CourseItem[] {
  return [...items].sort((a, b) => getTimestampMillis(b) - getTimestampMillis(a));
}

export async function fetchTotalCourseCount(): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, 'courses'));
    return snap.data().count;
  } catch {
    const snap = await getDocs(collection(db, 'courses'));
    return snap.size;
  }
}

export async function fetchPagesConfig(): Promise<PageConfig[]> {
  try {
    const pagesDoc = await getDoc(doc(db, 'settings', 'pages'));
    if (pagesDoc.exists()) {
      const items = pagesDoc.data()?.items;
      if (Array.isArray(items) && items.length > 0) {
        return [...items].sort((a, b) => a.number - b.number);
      }
    }
  } catch {
    // Fallback to settings/popup if settings/pages is restricted
  }

  try {
    const popupDoc = await getDoc(doc(db, 'settings', 'popup'));
    if (popupDoc.exists()) {
      const items = popupDoc.data()?.pages;
      if (Array.isArray(items) && items.length > 0) {
        return [...items].sort((a, b) => a.number - b.number);
      }
    }
  } catch {
    // Fallback to default
  }

  return [{ number: 1, title: 'Page 1' }];
}

export async function savePagesConfig(pages: PageConfig[]): Promise<void> {
  const normalized = [...pages]
    .map((p) => ({ number: Number(p.number), title: p.title.trim() || `Page ${p.number}` }))
    .sort((a, b) => a.number - b.number);

  try {
    await setDoc(
      doc(db, 'settings', 'pages'),
      { items: normalized, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    // Fallback into settings/popup if Firestore rules restrict settings/pages
    await setDoc(
      doc(db, 'settings', 'popup'),
      { pages: normalized, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
}

/**
 * Fetches at most MAX_COURSES_PER_PAGE (10) courses for a specific page on startup/page switch.
 * Uses single-field Firestore queries only (no undeployed composite indexes required)
 * while seamlessly supporting both legacy un-paged courses and page-assigned courses.
 */
export async function fetchCoursesForPage(pageNumber: number): Promise<CourseItem[]> {
  const byId = new Map<string, CourseItem>();

  // 1. Fetch courses explicitly assigned to this page (limit 10)
  try {
    const explicitSnap = await getDocs(
      query(
        collection(db, 'courses'),
        where('pageNumber', '==', pageNumber),
        limit(MAX_COURSES_PER_PAGE)
      )
    );
    explicitSnap.forEach((docSnap) => {
      byId.set(docSnap.id, { id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
    });
  } catch (err) {
    console.warn('Explicit page query skipped:', err);
  }

  // 2. If under 10 courses, fill remaining slots from legacy un-paged courses (pageNumber == null)
  if (byId.size < MAX_COURSES_PER_PAGE) {
    const legacyTargetOffset = (pageNumber - 1) * MAX_COURSES_PER_PAGE;
    let legacyCollectedBeforeTarget = 0;
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
    let exhausted = false;

    while (byId.size < MAX_COURSES_PER_PAGE && !exhausted) {
      const batchQuery: Query<DocumentData> = cursor
        ? query(
            collection(db, 'courses'),
            orderBy('createdAt', 'desc'),
            startAfter(cursor),
            limit(MAX_COURSES_PER_PAGE)
          )
        : query(collection(db, 'courses'), orderBy('createdAt', 'desc'), limit(MAX_COURSES_PER_PAGE));

      const batchSnap: QuerySnapshot<DocumentData> = await getDocs(batchQuery);
      if (batchSnap.empty) {
        exhausted = true;
        break;
      }

      batchSnap.forEach((docSnap: QueryDocumentSnapshot<DocumentData>) => {
        const data = docSnap.data() as Omit<CourseItem, 'id'>;
        if (data.pageNumber === undefined || data.pageNumber === null) {
          if (legacyCollectedBeforeTarget < legacyTargetOffset) {
            legacyCollectedBeforeTarget += 1;
          } else if (byId.size < MAX_COURSES_PER_PAGE && !byId.has(docSnap.id)) {
            byId.set(docSnap.id, { id: docSnap.id, ...data });
          }
        }
      });

      if (batchSnap.docs.length < MAX_COURSES_PER_PAGE) {
        exhausted = true;
      } else {
        cursor = batchSnap.docs[batchSnap.docs.length - 1];
      }
    }
  }

  return sortCoursesNewestFirst(Array.from(byId.values())).slice(0, MAX_COURSES_PER_PAGE);
}

export async function fetchAllCoursesForSearch(): Promise<CourseItem[]> {
  const snap = await getDocs(collection(db, 'courses'));
  const items: CourseItem[] = [];
  snap.forEach((docSnap) => {
    items.push({ id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
  });
  return sortCoursesNewestFirst(items);
}
