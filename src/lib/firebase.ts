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
  category?: string;
  pageNumber?: number | string;
  isPopular?: boolean;
  popularLink?: string;
  createdAt?: { toMillis?: () => number; seconds?: number } | number | string | null;
  updatedAt?: { toMillis?: () => number; seconds?: number } | number | string | null;
}

export interface PageConfig {
  number: number;
  title: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  icon?: string;
}

export const DEFAULT_USERS_COUNT = 25000;

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'web-development', name: 'Web Development', icon: 'fa-solid fa-code' },
  { id: 'freelancing', name: 'Freelancing', icon: 'fa-solid fa-briefcase' },
  { id: 'seo', name: 'SEO', icon: 'fa-solid fa-magnifying-glass-chart' },
  { id: 'graphic-design', name: 'Graphic Design', icon: 'fa-solid fa-pen-nib' },
  { id: 'programming', name: 'Programming', icon: 'fa-solid fa-terminal' },
  { id: 'ai-tools', name: 'AI Tools', icon: 'fa-solid fa-wand-magic-sparkles' },
  { id: 'digital-marketing', name: 'Digital Marketing', icon: 'fa-solid fa-chart-line' },
  { id: 'student-resources', name: 'Student Resources', icon: 'fa-solid fa-book-open' },
];

export interface PopupSettings {
  enabled: boolean;
  title: string;
  description: string;
  whatsappLink: string;
  popularStripEnabled?: boolean;
  categories?: CategoryItem[];
  usersCount?: number;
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

export function slugifyCourseTitle(title?: string | null): string {
  if (!title || typeof title !== 'string') return '';
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getCourseShareUrl(course: CourseItem): string {
  const slug = slugifyCourseTitle(course.title) || `course-${course.id}`;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://arslancourses.cv';
  return `${origin}/${slug}`;
}

export function findCourseBySlug(courses: CourseItem[], slug: string): CourseItem | undefined {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return undefined;
  return (
    courses.find((c) => slugifyCourseTitle(c.title) === normalized) ||
    courses.find((c) => c.id.toLowerCase() === normalized) ||
    courses.find((c) => `course-${c.id}`.toLowerCase() === normalized)
  );
}

function parseAnyTimestamp(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export function getTimestampMillis(item: {
  createdAt?: unknown;
  updatedAt?: unknown;
}): number {
  return parseAnyTimestamp(item.createdAt) || parseAnyTimestamp(item.updatedAt);
}

export function sortCoursesNewestFirst(items: CourseItem[]): CourseItem[] {
  return [...items].sort((a, b) => getTimestampMillis(b) - getTimestampMillis(a));
}

export async function fetchTotalCourseCount(): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, 'courses'));
    return snap.data().count;
  } catch {
    try {
      const snap = await getDocs(collection(db, 'courses'));
      return snap.size;
    } catch {
      return 0;
    }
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

export function normalizeCoursePageNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

export function resolveCoursePageNumber(course: CourseItem, allSorted: CourseItem[]): number {
  const explicit = normalizeCoursePageNumber(course.pageNumber);
  if (explicit !== null) return explicit;
  const unpaged = allSorted.filter((c) => normalizeCoursePageNumber(c.pageNumber) === null);
  const idx = unpaged.findIndex((c) => c.id === course.id);
  return idx >= 0 ? Math.floor(idx / MAX_COURSES_PER_PAGE) + 1 : 1;
}

/**
 * Fetches at most MAX_COURSES_PER_PAGE (10) courses for a specific page on startup/page switch.
 * Uses single-field Firestore queries first for speed, with a direct collection fallback so
 * courses missing `createdAt` or having string `pageNumber` always render reliably.
 */
export async function fetchCoursesForPage(pageNumber: number): Promise<CourseItem[]> {
  const byId = new Map<string, CourseItem>();
  let legacyScanFailed = false;

  // 1. Fetch courses explicitly assigned to this page
  try {
    const explicitSnap = await getDocs(
      query(collection(db, 'courses'), where('pageNumber', '==', pageNumber))
    );
    explicitSnap.forEach((docSnap) => {
      byId.set(docSnap.id, { id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
    });
  } catch (err) {
    console.warn('Explicit page query skipped:', err);
  }

  // 2. If under 10 courses, fill remaining slots from legacy un-paged courses (pageNumber == null)
  if (byId.size < MAX_COURSES_PER_PAGE) {
    try {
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
          if (normalizeCoursePageNumber(data.pageNumber) === null) {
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
    } catch (err) {
      console.warn('Ordered legacy scan failed, using full fallback:', err);
      legacyScanFailed = true;
    }
  }

  // 3. Universal safety fallback: covers courses without `createdAt` or string `pageNumber`
  if (byId.size === 0 || legacyScanFailed) {
    try {
      const allSnap = await getDocs(collection(db, 'courses'));
      const allCourses: CourseItem[] = [];
      allSnap.forEach((docSnap) => {
        allCourses.push({ id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
      });
      const sorted = sortCoursesNewestFirst(allCourses);

      const explicitMatches = sorted.filter(
        (c) => normalizeCoursePageNumber(c.pageNumber) === pageNumber
      );
      explicitMatches.forEach((c) => {
        if (!byId.has(c.id)) byId.set(c.id, c);
      });

      if (byId.size < MAX_COURSES_PER_PAGE) {
        const unpaged = sorted.filter((c) => normalizeCoursePageNumber(c.pageNumber) === null);
        const startIdx = (pageNumber - 1) * MAX_COURSES_PER_PAGE;
        const slice = unpaged.slice(startIdx, startIdx + (MAX_COURSES_PER_PAGE - byId.size));
        slice.forEach((c) => {
          if (!byId.has(c.id)) byId.set(c.id, c);
        });
      }
    } catch (err) {
      console.error('Direct courses fetch failed:', err);
      if (byId.size === 0) throw err;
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

export async function fetchPopularStripEnabled(): Promise<boolean> {
  try {
    const popDoc = await getDoc(doc(db, 'settings', 'popular'));
    if (popDoc.exists() && typeof popDoc.data()?.enabled === 'boolean') {
      return popDoc.data()!.enabled;
    }
  } catch {
    // Fallback to settings/popup
  }

  try {
    const popupDoc = await getDoc(doc(db, 'settings', 'popup'));
    if (popupDoc.exists() && typeof popupDoc.data()?.popularStripEnabled === 'boolean') {
      return popupDoc.data()!.popularStripEnabled;
    }
  } catch {
    // Default true (renders only when popular courses exist)
  }

  return true;
}

export async function savePopularStripEnabled(enabled: boolean): Promise<void> {
  try {
    await setDoc(
      doc(db, 'settings', 'popular'),
      { enabled, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    await setDoc(
      doc(db, 'settings', 'popup'),
      { popularStripEnabled: enabled, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
}

export async function fetchPopularCourses(): Promise<CourseItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'courses'), where('isPopular', '==', true)));
    const items: CourseItem[] = [];
    snap.forEach((docSnap) => {
      items.push({ id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
    });
    return sortCoursesNewestFirst(items);
  } catch {
    try {
      const all = await fetchAllCoursesForSearch();
      return all.filter((c) => Boolean(c.isPopular));
    } catch {
      return [];
    }
  }
}

export async function fetchCategoriesConfig(): Promise<CategoryItem[]> {
  try {
    const catDoc = await getDoc(doc(db, 'settings', 'categories'));
    if (catDoc.exists()) {
      const items = catDoc.data()?.items;
      if (Array.isArray(items) && items.length > 0) {
        return items;
      }
    }
  } catch {
    // Fallback to settings/popup
  }

  try {
    const popupDoc = await getDoc(doc(db, 'settings', 'popup'));
    if (popupDoc.exists()) {
      const items = popupDoc.data()?.categories;
      if (Array.isArray(items) && items.length > 0) {
        return items;
      }
    }
  } catch {
    // Fallback to defaults
  }

  return DEFAULT_CATEGORIES;
}

export async function saveCategoriesConfig(categories: CategoryItem[]): Promise<void> {
  const normalized = categories
    .map((c) => ({
      id: (c.id || slugifyCourseTitle(c.name) || 'category').trim(),
      name: c.name.trim(),
      icon: (c.icon || 'fa-solid fa-folder-open').trim(),
    }))
    .filter((c) => c.name.length > 0);

  try {
    await setDoc(
      doc(db, 'settings', 'categories'),
      { items: normalized, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    await setDoc(
      doc(db, 'settings', 'popup'),
      { categories: normalized, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
}

export async function fetchUsersCount(): Promise<number> {
  try {
    const statsDoc = await getDoc(doc(db, 'settings', 'stats'));
    if (statsDoc.exists() && typeof statsDoc.data()?.usersCount === 'number') {
      return statsDoc.data()!.usersCount;
    }
  } catch {
    // Fallback to settings/popup
  }

  try {
    const popupDoc = await getDoc(doc(db, 'settings', 'popup'));
    if (popupDoc.exists() && typeof popupDoc.data()?.usersCount === 'number') {
      return popupDoc.data()!.usersCount;
    }
  } catch {
    // Fallback to default
  }

  return DEFAULT_USERS_COUNT;
}

export async function saveUsersCount(count: number): Promise<void> {
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));
  try {
    await setDoc(
      doc(db, 'settings', 'stats'),
      { usersCount: safeCount, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    await setDoc(
      doc(db, 'settings', 'popup'),
      { usersCount: safeCount, updatedAt: serverTimestamp() },
      { merge: true }
    );
  }
}

