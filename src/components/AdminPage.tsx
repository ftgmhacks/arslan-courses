import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail,
  verifyBeforeUpdateEmail,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  ALLOWED_ADMIN_UID,
  DEFAULT_POPUP_SETTINGS,
  DEFAULT_WHATSAPP_LINK,
  DEFAULT_CATEGORIES,
  DEFAULT_USERS_COUNT,
  MAX_COURSES_PER_PAGE,
  safeUrl,
  slugifyCourseTitle,
  sortCoursesNewestFirst,
  fetchPagesConfig,
  savePagesConfig,
  fetchPopularStripEnabled,
  savePopularStripEnabled,
  fetchCategoriesConfig,
  saveCategoriesConfig,
  fetchUsersCount,
  saveUsersCount,
  type CourseItem,
  type PageConfig,
  type CategoryItem,
} from '../lib/firebase';

type AdminTab = 'courses' | 'pages' | 'categories' | 'popular' | 'popup' | 'security';

const CATEGORY_ICON_OPTIONS: { label: string; value: string }[] = [
  { label: 'Code / Web Dev', value: 'fa-solid fa-code' },
  { label: 'Briefcase / Freelancing', value: 'fa-solid fa-briefcase' },
  { label: 'SEO / Analytics', value: 'fa-solid fa-magnifying-glass-chart' },
  { label: 'Design / Pen Nib', value: 'fa-solid fa-pen-nib' },
  { label: 'Terminal / Programming', value: 'fa-solid fa-terminal' },
  { label: 'AI / Magic Sparkles', value: 'fa-solid fa-wand-magic-sparkles' },
  { label: 'Marketing / Chart', value: 'fa-solid fa-chart-line' },
  { label: 'Books / Student', value: 'fa-solid fa-book-open' },
  { label: 'Video / Editing', value: 'fa-solid fa-film' },
  { label: 'Mobile / Apps', value: 'fa-solid fa-mobile-screen-button' },
  { label: 'Cyber / Security', value: 'fa-solid fa-shield-halved' },
  { label: 'Folder / General', value: 'fa-solid fa-folder-open' },
];

interface ToastState {
  id: number;
  message: string;
  isError: boolean;
}

export const AdminPage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Dashboard Navigation
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const showToast = (message: string, isError = false) => {
    const id = Date.now();
    setToast({ id, message, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  };

  // Courses & Pages State
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [pages, setPages] = useState<PageConfig[]>([{ number: 1, title: 'Page 1' }]);
  const [pageFilter, setPageFilter] = useState<number | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [adminSearch, setAdminSearch] = useState('');

  // Categories & Users Count State
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('fa-solid fa-folder-open');
  const [savingCategories, setSavingCategories] = useState(false);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<CategoryItem | null>(null);

  const [usersCount, setUsersCount] = useState<number>(DEFAULT_USERS_COUNT);
  const [usersCountInput, setUsersCountInput] = useState<string>(String(DEFAULT_USERS_COUNT));
  const [savingUsersCount, setSavingUsersCount] = useState(false);

  // Course Form State
  const [editingCourseId, setEditingCourseId] = useState('');
  const [courseImageUrl, setCourseImageUrl] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseLink, setCourseLink] = useState('');
  const [coursePopularLink, setCoursePopularLink] = useState('');
  const [coursePageNumber, setCoursePageNumber] = useState<number>(1);
  const [courseCategory, setCourseCategory] = useState<string>('');
  const [courseIsPopular, setCourseIsPopular] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  // Popular Strip State
  const [popularStripEnabled, setPopularStripEnabled] = useState(true);
  const [togglingPopularId, setTogglingPopularId] = useState('');
  const [popularLinkDrafts, setPopularLinkDrafts] = useState<Record<string, string>>({});

  // Delete Course Modal
  const [pendingDeleteCourse, setPendingDeleteCourse] = useState<CourseItem | null>(null);
  const [deletingCourse, setDeletingCourse] = useState(false);

  // Pages Manager State
  const [newPageTitle, setNewPageTitle] = useState('');
  const [savingPages, setSavingPages] = useState(false);
  const [pendingDeletePage, setPendingDeletePage] = useState<PageConfig | null>(null);

  // Popup & WhatsApp State
  const [popupEnabled, setPopupEnabled] = useState(true);
  const [popupTitle, setPopupTitle] = useState(DEFAULT_POPUP_SETTINGS.title);
  const [popupDesc, setPopupDesc] = useState(DEFAULT_POPUP_SETTINGS.description);
  const [whatsappLink, setWhatsappLink] = useState(DEFAULT_WHATSAPP_LINK);
  const [savingPopup, setSavingPopup] = useState(false);

  // Account & Security State
  const [emailCurrentPass, setEmailCurrentPass] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState(false);

  const [passCurrentPass, setPassCurrentPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [updatingPass, setUpdatingPass] = useState(false);

  useEffect(() => {
    document.title = 'Admin Panel — Arslan Courses';
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser?.email) {
        setNewAdminEmail(currentUser.email);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setCourses([]);
      return;
    }

    setCoursesLoading(true);
    const unsubCourses = onSnapshot(
      collection(db, 'courses'),
      (snap) => {
        const list: CourseItem[] = [];
        snap.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
        });
        setCourses(sortCoursesNewestFirst(list));
        setCoursesLoading(false);
      },
      (err) => {
        console.error('Courses listener error:', err);
        setCoursesLoading(false);
      }
    );

    fetchPagesConfig().then((loadedPages) => {
      setPages(loadedPages);
    });

    fetchPopularStripEnabled().then((enabled) => {
      setPopularStripEnabled(enabled);
    });

    fetchCategoriesConfig().then((loadedCats) => {
      setCategories(loadedCats);
    });

    fetchUsersCount().then((cnt) => {
      setUsersCount(cnt);
      setUsersCountInput(String(cnt));
    });

    getDoc(doc(db, 'settings', 'popup'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setPopupEnabled(data.enabled !== false);
          setPopupTitle(data.title || DEFAULT_POPUP_SETTINGS.title);
          setPopupDesc(data.description || DEFAULT_POPUP_SETTINGS.description);
          setWhatsappLink(data.whatsappLink || DEFAULT_WHATSAPP_LINK);
        }
      })
      .catch(console.error);

    return () => unsubCourses();
  }, [user]);

  const courseCountByPage = useMemo(() => {
    const map = new Map<number, number>();
    pages.forEach((p) => map.set(p.number, 0));
    courses.forEach((c) => {
      const pNum = Number(c.pageNumber ?? 1) || 1;
      map.set(pNum, (map.get(pNum) || 0) + 1);
    });
    return map;
  }, [courses, pages]);

  const courseCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    categories.forEach((cat) => map.set(cat.name.toLowerCase(), 0));
    courses.forEach((c) => {
      const key = (c.category || '').trim().toLowerCase();
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return map;
  }, [courses, categories]);

  const filteredCourses = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return courses.filter((c) => {
      const cPage = Number(c.pageNumber ?? 1) || 1;
      if (pageFilter !== 'all' && cPage !== pageFilter) return false;
      if (categoryFilter !== 'all') {
        const cCat = (c.category || '').trim().toLowerCase();
        if (categoryFilter === '__uncategorized__') {
          if (cCat !== '') return false;
        } else if (cCat !== categoryFilter.toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        (c.title || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q)
      );
    });
  }, [courses, pageFilter, categoryFilter, adminSearch]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);
      setLoginPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password.';
      setLoginError(msg);
    } finally {
      setLoginBusy(false);
    }
  };

  const resetCourseForm = () => {
    setEditingCourseId('');
    setCourseImageUrl('');
    setCourseTitle('');
    setCourseDesc('');
    setCourseLink('');
    setCoursePopularLink('');
    setCourseCategory('');
    setCourseIsPopular(false);
    setPreviewBroken(false);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const imgUrl = safeUrl(courseImageUrl);
    const linkUrl = safeUrl(courseLink);
    const customPopularUrl = coursePopularLink.trim() ? safeUrl(coursePopularLink) : '';
    const title = courseTitle.trim();
    const desc = courseDesc.trim();

    if (!imgUrl || !linkUrl || !title) {
      showToast('Please enter valid URLs and a Course Title.', true);
      return;
    }

    if (coursePopularLink.trim() && !customPopularUrl) {
      showToast('Please enter a valid Popular Strip Click Link or leave it blank.', true);
      return;
    }

    const currentInTarget = courseCountByPage.get(coursePageNumber) || 0;
    const editingTarget = editingCourseId
      ? courses.find((c) => c.id === editingCourseId)
      : undefined;
    const alreadyOnTargetPage = editingTarget && (editingTarget.pageNumber ?? 1) === coursePageNumber;

    if (!alreadyOnTargetPage && currentInTarget >= MAX_COURSES_PER_PAGE) {
      showToast(
        `Page ${coursePageNumber} already has ${MAX_COURSES_PER_PAGE} courses. Select or create another page.`,
        true
      );
      return;
    }

    setSavingCourse(true);
    try {
      if (editingCourseId) {
        await updateDoc(doc(db, 'courses', editingCourseId), {
          title,
          description: desc,
          imageUrl: imgUrl,
          courseLink: linkUrl,
          popularLink: customPopularUrl,
          category: courseCategory.trim(),
          pageNumber: coursePageNumber,
          isPopular: courseIsPopular,
          updatedAt: serverTimestamp(),
        });
        showToast('Course updated successfully!');
      } else {
        await addDoc(collection(db, 'courses'), {
          title,
          description: desc,
          imageUrl: imgUrl,
          courseLink: linkUrl,
          popularLink: customPopularUrl,
          category: courseCategory.trim(),
          pageNumber: coursePageNumber,
          isPopular: courseIsPopular,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Course added to Page ${coursePageNumber}!`);
      }
      resetCourseForm();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save course.';
      showToast(msg, true);
    } finally {
      setSavingCourse(false);
    }
  };

  const handleStartEditCourse = (course: CourseItem) => {
    setEditingCourseId(course.id);
    setCourseImageUrl(course.imageUrl || '');
    setCourseTitle(course.title || '');
    setCourseDesc(course.description || '');
    setCourseLink(course.courseLink || '');
    setCoursePopularLink(course.popularLink || '');
    setCourseCategory(course.category || '');
    setCoursePageNumber(Number(course.pageNumber ?? 1) || 1);
    setCourseIsPopular(Boolean(course.isPopular));
    setPreviewBroken(false);
    setActiveTab('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDeleteCourse = async () => {
    if (!pendingDeleteCourse) return;
    setDeletingCourse(true);
    try {
      await deleteDoc(doc(db, 'courses', pendingDeleteCourse.id));
      if (editingCourseId === pendingDeleteCourse.id) {
        resetCourseForm();
      }
      showToast('Course deleted!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete course.';
      showToast(msg, true);
    } finally {
      setDeletingCourse(false);
      setPendingDeleteCourse(null);
    }
  };

  const handleAddPage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const maxNum = pages.reduce((acc, p) => Math.max(acc, p.number), 0);
    const nextNum = maxNum + 1;
    const title = newPageTitle.trim() || `Page ${nextNum}`;
    const updated = [...pages, { number: nextNum, title }];

    setSavingPages(true);
    try {
      await savePagesConfig(updated);
      setPages(updated);
      setNewPageTitle('');
      setCoursePageNumber(nextNum);
      showToast(`${title} added!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save new page.';
      showToast(msg, true);
    } finally {
      setSavingPages(false);
    }
  };

  const handleDeletePage = async () => {
    if (!pendingDeletePage) return;
    if (pages.length <= 1) {
      showToast('At least one page must remain.', true);
      setPendingDeletePage(null);
      return;
    }

    const targetNum = pendingDeletePage.number;
    const remaining = pages.filter((p) => p.number !== targetNum);
    const fallbackPage = remaining[0].number;

    setSavingPages(true);
    try {
      const affected = courses.filter((c) => (c.pageNumber ?? 1) === targetNum);
      if (affected.length > 0) {
        const batch = writeBatch(db);
        affected.forEach((c) => {
          batch.update(doc(db, 'courses', c.id), {
            pageNumber: fallbackPage,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      await savePagesConfig(remaining);
      setPages(remaining);
      if (coursePageNumber === targetNum) setCoursePageNumber(fallbackPage);
      if (pageFilter === targetNum) setPageFilter('all');
      showToast(`Deleted ${pendingDeletePage.title}!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete page.';
      showToast(msg, true);
    } finally {
      setSavingPages(false);
      setPendingDeletePage(null);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategoryName.trim();
    if (!name) {
      showToast('Please enter a category name.', true);
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      showToast(`Category "${name}" already exists.`, true);
      return;
    }

    const idBase = slugifyCourseTitle(name) || `cat-${Date.now()}`;
    const nextCategory: CategoryItem = {
      id: categories.some((c) => c.id === idBase) ? `${idBase}-${Date.now()}` : idBase,
      name,
      icon: newCategoryIcon || 'fa-solid fa-folder-open',
    };
    const updated = [...categories, nextCategory];

    setSavingCategories(true);
    try {
      await saveCategoriesConfig(updated);
      setCategories(updated);
      setNewCategoryName('');
      showToast(`Category "${name}" added!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save category.';
      showToast(msg, true);
    } finally {
      setSavingCategories(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!pendingDeleteCategory) return;
    if (categories.length <= 1) {
      showToast('At least one category must remain.', true);
      setPendingDeleteCategory(null);
      return;
    }

    const remaining = categories.filter((c) => c.id !== pendingDeleteCategory.id);
    setSavingCategories(true);
    try {
      await saveCategoriesConfig(remaining);
      setCategories(remaining);
      if (categoryFilter.toLowerCase() === pendingDeleteCategory.name.toLowerCase()) {
        setCategoryFilter('all');
      }
      if (courseCategory.toLowerCase() === pendingDeleteCategory.name.toLowerCase()) {
        setCourseCategory('');
      }
      showToast(`Category "${pendingDeleteCategory.name}" deleted!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete category.';
      showToast(msg, true);
    } finally {
      setSavingCategories(false);
      setPendingDeleteCategory(null);
    }
  };

  const handleSaveUsersCount = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(0, Math.floor(Number(usersCountInput)));
    if (!Number.isFinite(parsed)) {
      showToast('Please enter a valid number for Users count.', true);
      return;
    }
    setSavingUsersCount(true);
    try {
      await saveUsersCount(parsed);
      setUsersCount(parsed);
      setUsersCountInput(String(parsed));
      showToast(`Users count updated to ${parsed.toLocaleString()}+!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save users count.';
      showToast(msg, true);
    } finally {
      setSavingUsersCount(false);
    }
  };

  const handleTogglePopup = async (nextState: boolean) => {
    setPopupEnabled(nextState);
    try {
      await setDoc(
        doc(db, 'settings', 'popup'),
        { enabled: nextState, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast(nextState ? 'Startup Pop-up Started!' : 'Startup Pop-up Stopped!');
    } catch {
      setPopupEnabled(!nextState);
      showToast('Permission denied or save failed.', true);
    }
  };

  const handleTogglePopularStrip = async (nextState: boolean) => {
    setPopularStripEnabled(nextState);
    try {
      await savePopularStripEnabled(nextState);
      showToast(
        nextState
          ? 'Most Popular Courses Strip turned ON!'
          : 'Most Popular Courses Strip turned OFF!'
      );
    } catch {
      setPopularStripEnabled(!nextState);
      showToast('Permission denied or save failed.', true);
    }
  };

  const handleToggleCoursePopular = async (course: CourseItem) => {
    const nextPopular = !course.isPopular;
    setTogglingPopularId(course.id);
    try {
      await updateDoc(doc(db, 'courses', course.id), {
        isPopular: nextPopular,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextPopular
          ? `"${course.title}" added to Most Popular Strip!`
          : `"${course.title}" removed from Most Popular Strip.`
      );
    } catch {
      showToast('Failed to update Popular status.', true);
    } finally {
      setTogglingPopularId('');
    }
  };

  const handleSavePopularCourseLink = async (course: CourseItem) => {
    const raw = (popularLinkDrafts[course.id] ?? course.popularLink ?? '').trim();
    const cleaned = raw ? safeUrl(raw) : '';
    if (raw && !cleaned) {
      showToast('Please enter a valid URL or leave blank to use the course link.', true);
      return;
    }
    setTogglingPopularId(course.id);
    try {
      await updateDoc(doc(db, 'courses', course.id), {
        popularLink: cleaned,
        updatedAt: serverTimestamp(),
      });
      showToast(
        cleaned
          ? `Click link saved for "${course.title}"!`
          : `"${course.title}" now uses its default course link.`
      );
    } catch {
      showToast('Failed to save click link.', true);
    } finally {
      setTogglingPopularId('');
    }
  };

  const handleSavePopupSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const link = safeUrl(whatsappLink);
    if (!link) {
      showToast('Please enter a valid WhatsApp link.', true);
      return;
    }
    setSavingPopup(true);
    try {
      await setDoc(
        doc(db, 'settings', 'popup'),
        {
          enabled: popupEnabled,
          title: popupTitle.trim(),
          description: popupDesc.trim(),
          whatsappLink: link,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      showToast('Pop-up & WhatsApp settings saved!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save settings.';
      showToast(msg, true);
    } finally {
      setSavingPopup(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    if (!emailCurrentPass || !newAdminEmail.trim()) {
      showToast('Enter your current password and new email.', true);
      return;
    }

    setUpdatingEmail(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, emailCurrentPass);
      await reauthenticateWithCredential(user, cred);
      try {
        await updateEmail(user, newAdminEmail.trim());
        showToast('Admin email updated successfully!');
      } catch (innerErr: unknown) {
        const code = (innerErr as { code?: string })?.code;
        if (code === 'auth/operation-not-allowed') {
          await verifyBeforeUpdateEmail(user, newAdminEmail.trim());
          showToast('Verification link sent to new email! Confirm it to complete change.');
        } else {
          throw innerErr;
        }
      }
      setEmailCurrentPass('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update email.';
      showToast(msg, true);
    } finally {
      setUpdatingEmail(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    if (newAdminPass.length < 6) {
      showToast('New password must be at least 6 characters.', true);
      return;
    }
    if (newAdminPass !== confirmAdminPass) {
      showToast('New passwords do not match.', true);
      return;
    }

    setUpdatingPass(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, passCurrentPass);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newAdminPass);
      setPassCurrentPass('');
      setNewAdminPass('');
      setConfirmAdminPass('');
      showToast('Admin password updated! Make sure to remember it.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      showToast(msg, true);
    } finally {
      setUpdatingPass(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EEF3EF]">
        <div className="w-11 h-11 rounded-full border-4 border-emerald-200 border-t-emerald-600 animate-spin" />
      </div>
    );
  }

  // Professional Login Screen
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EEF3EF] bg-grid-dots px-4 py-10 relative overflow-hidden">
        <motion.div
          animate={{ x: [0, 20, 0], y: [0, 15, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden="true"
          className="pointer-events-none fixed -top-20 -right-20 w-96 h-96 rounded-full bg-emerald-400/20 blur-3xl"
        />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md glass-surface rounded-3xl p-7 sm:p-9 shadow-2xl border-2 border-white"
        >
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src="/icons/icon-192x192.png"
              alt="Arslan Courses"
              className="w-16 h-16 rounded-2xl border-2 border-emerald-400 shadow-md mb-3 object-cover"
            />
            <img
              src="/assets/aistudio/arslan_520ea747.png"
              alt="Arslan Courses"
              className="h-10 w-auto object-contain mb-2"
            />
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-zinc-950">
              Admin Control Panel
            </h1>
            <p className="text-xs sm:text-sm font-bold text-zinc-500 mt-1">
              Sign in with your administrator credentials
            </p>
          </div>

          <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-amber-50 border-2 border-amber-200 px-4 py-3 text-xs font-extrabold text-amber-900">
            <i className="fa-solid fa-triangle-exclamation text-amber-600 text-base shrink-0 mt-0.5" />
            <span>Must Remember This! There Is No Forgot Option.</span>
          </div>

          {loginError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl bg-red-50 border-2 border-red-200 px-4 py-3 text-xs font-bold text-red-700">
              <i className="fa-solid fa-circle-xmark text-red-600 text-base shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="loginEmail" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <i className="fa-solid fa-envelope text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  id="loginEmail"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@arslancourses.cv"
                  className="w-full pl-11 pr-4 py-3 rounded-xl border-2 border-zinc-200 bg-white/95 text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="loginPass" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                Password
              </label>
              <div className="relative">
                <i className="fa-solid fa-lock text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  id="loginPass"
                  type={showLoginPass ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-11 pr-11 py-3 rounded-xl border-2 border-zinc-200 bg-white/95 text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 cursor-pointer"
                >
                  <i className={`fa-solid ${showLoginPass ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-3.5 px-5 rounded-xl bg-zinc-950 text-white font-black text-sm hover:bg-emerald-600 disabled:opacity-60 transition-all cursor-pointer shadow-lg"
            >
              <i className="fa-solid fa-right-to-bracket mr-2" />
              {loginBusy ? 'Signing In...' : 'Sign In to Admin Panel'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-zinc-200/80 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-xs font-extrabold text-zinc-600 hover:text-emerald-700 transition-colors"
            >
              <span>Back to Storefront</span>
              <i className="fa-solid fa-arrow-up-right-from-square" />
            </a>
          </div>
        </motion.div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: string }[] = [
    { id: 'courses', label: 'Courses', icon: 'fa-solid fa-table-cells-large' },
    { id: 'pages', label: 'Pages Manager', icon: 'fa-solid fa-layer-group' },
    { id: 'categories', label: 'Categories & Users', icon: 'fa-solid fa-tags' },
    { id: 'popular', label: 'Popular Strip', icon: 'fa-solid fa-fire' },
    { id: 'popup', label: 'Pop-up & WhatsApp', icon: 'fa-brands fa-whatsapp' },
    { id: 'security', label: 'Email & Password', icon: 'fa-solid fa-shield-halved' },
  ];

  const popularCoursesCount = courses.filter((c) => c.isPopular).length;
  const validPreviewUrl = safeUrl(courseImageUrl);
  const selectedPageCount = courseCountByPage.get(coursePageNumber) || 0;
  const editingTarget = editingCourseId
    ? courses.find((c) => c.id === editingCourseId)
    : undefined;
  const isTargetPageFull =
    selectedPageCount >= MAX_COURSES_PER_PAGE &&
    !(editingTarget && (editingTarget.pageNumber ?? 1) === coursePageNumber);

  return (
    <div className="min-h-screen bg-[#EEF3EF] bg-grid-dots text-zinc-950 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/icon-192x192.png"
              alt="Arslan Courses"
              className="w-10 h-10 rounded-xl border-2 border-emerald-400 shrink-0 object-cover"
            />
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-black tracking-tight text-zinc-950 truncate">
                Arslan Courses Admin
              </p>
              <p className="text-[11px] font-bold text-zinc-500 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-zinc-200 text-xs font-extrabold text-zinc-900 hover:border-zinc-950 transition-colors whitespace-nowrap"
            >
              <span>Open Storefront</span>
              <i className="fa-solid fa-arrow-up-right-from-square" />
            </a>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-950 text-white text-xs font-extrabold hover:bg-red-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              <i className="fa-solid fa-right-from-bracket" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation */}
        <aside className="lg:w-64 shrink-0">
          <nav className="glass-surface rounded-2xl p-2 flex lg:flex-col gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-zinc-950 text-white shadow-md'
                      : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100/80'
                  }`}
                >
                  <i className={item.icon} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Quick Stats */}
          <div className="hidden lg:block mt-4 glass-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Total Courses</span>
              <span className="font-display font-black text-base text-zinc-950 tabular-nums">
                {courses.length}
              </span>
            </div>
            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Active Pages</span>
              <span className="font-display font-black text-base text-emerald-700 tabular-nums">
                {pages.length}
              </span>
            </div>
            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Categories</span>
              <span className="font-display font-black text-base text-emerald-700 tabular-nums">
                {categories.length}
              </span>
            </div>
            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Store Users</span>
              <span className="font-display font-black text-base text-zinc-950 tabular-nums">
                {usersCount.toLocaleString()}+
              </span>
            </div>
            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Popular Strip</span>
              <span
                className={`text-xs font-black ${
                  popularStripEnabled ? 'text-emerald-700' : 'text-zinc-500'
                }`}
              >
                {popularStripEnabled ? `On (${popularCoursesCount})` : 'Off'}
              </span>
            </div>
            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
              <span>Startup Pop-up</span>
              <span
                className={`text-xs font-black ${
                  popupEnabled ? 'text-emerald-700' : 'text-zinc-500'
                }`}
              >
                {popupEnabled ? 'Active' : 'Stopped'}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 space-y-6">
          {user.uid !== ALLOWED_ADMIN_UID && (
            <div className="flex items-start gap-3 rounded-2xl bg-red-50 border-2 border-red-200 p-4 text-xs sm:text-sm font-bold text-red-700">
              <i className="fa-solid fa-triangle-exclamation text-red-600 text-lg shrink-0 mt-0.5" />
              <span>
                Signed in as UID &ldquo;{user.uid}&rdquo;, which does not match your Firestore Rules
                admin UID (&ldquo;{ALLOWED_ADMIN_UID}&rdquo;). Writes will be blocked until you
                sign in with the authorized admin account.
              </span>
            </div>
          )}

          {/* TAB 1: COURSES */}
          {activeTab === 'courses' && (
            <motion.div
              key="tab-courses"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className="glass-surface rounded-3xl p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl font-black text-zinc-950">
                      <i className="fa-solid fa-circle-plus text-emerald-600 mr-2" />
                      {editingCourseId ? 'Edit Course' : 'Add New Course'}
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-zinc-500">
                      Post to any page (maximum {MAX_COURSES_PER_PAGE} courses per page).
                    </p>
                  </div>
                  {editingCourseId && (
                    <button
                      type="button"
                      onClick={resetCourseForm}
                      className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-extrabold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveCourse} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="w-full aspect-video rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-900 overflow-hidden flex items-center justify-center">
                      {validPreviewUrl && !previewBroken ? (
                        <img
                          src={validPreviewUrl}
                          alt="Course Thumbnail Preview"
                          referrerPolicy="no-referrer"
                          onError={() => setPreviewBroken(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-zinc-400">
                          <i className="fa-solid fa-image text-3xl" />
                          <span className="text-xs font-extrabold">16:9 YouTube Image Preview</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="coursePage" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Target Page (Max {MAX_COURSES_PER_PAGE} Courses/Page)
                      </label>
                      <select
                        id="coursePage"
                        value={coursePageNumber}
                        onChange={(e) => setCoursePageNumber(Number(e.target.value))}
                        className="w-full px-3.5 py-3 rounded-xl border-2 border-zinc-200 bg-white text-sm font-extrabold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      >
                        {pages.map((p) => {
                          const cnt = courseCountByPage.get(p.number) || 0;
                          return (
                            <option key={p.number} value={p.number}>
                              {p.title} ({cnt}/{MAX_COURSES_PER_PAGE} courses)
                            </option>
                          );
                        })}
                      </select>

                      {isTargetPageFull && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-800">
                          <span>Page {coursePageNumber} is full (10/10).</span>
                          <button
                            type="button"
                            onClick={() => handleAddPage()}
                            className="font-black text-emerald-700 underline cursor-pointer whitespace-nowrap"
                          >
                            + Create Next Page
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="courseCategory" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Course Category
                      </label>
                      <select
                        id="courseCategory"
                        value={courseCategory}
                        onChange={(e) => setCourseCategory(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-xl border-2 border-zinc-200 bg-white text-sm font-extrabold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      >
                        <option value="">General / Uncategorized</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <label htmlFor="courseImage" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Course Image URL (16:9 YouTube Ratio)
                      </label>
                      <input
                        id="courseImage"
                        type="url"
                        required
                        value={courseImageUrl}
                        onChange={(e) => {
                          setCourseImageUrl(e.target.value);
                          setPreviewBroken(false);
                        }}
                        placeholder="https://i.ytimg.com/vi/.../maxresdefault.jpg"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="courseTitle" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Course Title
                      </label>
                      <input
                        id="courseTitle"
                        type="text"
                        required
                        value={courseTitle}
                        onChange={(e) => setCourseTitle(e.target.value)}
                        placeholder="e.g. Complete Full-Stack Web Development"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="courseDesc" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Description <span className="text-zinc-400 font-semibold">(Optional)</span>
                      </label>
                      <textarea
                        id="courseDesc"
                        rows={2}
                        value={courseDesc}
                        onChange={(e) => setCourseDesc(e.target.value)}
                        placeholder="Short overview of what students will learn..."
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="courseLink" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Course Link (Opens on &ldquo;Get Course Now&rdquo;)
                      </label>
                      <input
                        id="courseLink"
                        type="url"
                        required
                        value={courseLink}
                        onChange={(e) => setCourseLink(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    {courseIsPopular && (
                      <div>
                        <label htmlFor="coursePopularLink" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                          Popular Strip Click Link <span className="text-zinc-400 font-semibold">(Optional — defaults to Course Link)</span>
                        </label>
                        <input
                          id="coursePopularLink"
                          type="url"
                          value={coursePopularLink}
                          onChange={(e) => setCoursePopularLink(e.target.value)}
                          placeholder="Leave blank to open Course Link when clicked"
                          className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    )}

                      <label className="flex items-center justify-between gap-3 rounded-xl border-2 border-zinc-200 bg-white px-4 py-3 cursor-pointer hover:border-emerald-500 transition-colors">
                        <div className="flex items-center gap-2.5">
                          <i className="fa-solid fa-fire text-emerald-600 text-base" />
                          <div>
                            <p className="text-xs font-black text-zinc-950">
                              Feature in Most Popular Courses Strip
                            </p>
                            <p className="text-[11px] font-semibold text-zinc-500">
                              Show this course thumbnail in the scrolling Popular Strip when enabled
                            </p>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={courseIsPopular}
                          onChange={(e) => setCourseIsPopular(e.target.checked)}
                          className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                        />
                      </label>

                    <button
                      type="submit"
                      disabled={savingCourse || isTargetPageFull}
                      className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 text-white font-black text-sm hover:bg-emerald-700 disabled:opacity-50 transition-all cursor-pointer shadow-md"
                    >
                      <i className="fa-solid fa-floppy-disk mr-2" />
                      {savingCourse
                        ? editingCourseId
                          ? 'Updating Course...'
                          : 'Adding Course...'
                        : editingCourseId
                        ? 'Update Course'
                        : 'Add Course'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="glass-surface rounded-3xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl font-black text-zinc-950 tabular-nums">
                      Manage Courses ({filteredCourses.length})
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-zinc-500">
                      Filter by page, edit details, or remove courses.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                    <select
                      aria-label="Filter by category"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="px-3 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-xs font-extrabold text-zinc-900 focus:outline-none focus:border-emerald-600"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name} ({courseCountByCategory.get(cat.name.toLowerCase()) || 0})
                        </option>
                      ))}
                      <option value="__uncategorized__">Uncategorized</option>
                    </select>

                    <div className="relative w-full sm:w-56">
                      <i className="fa-solid fa-magnifying-glass text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-xs" />
                      <input
                        type="text"
                        value={adminSearch}
                        onChange={(e) => setAdminSearch(e.target.value)}
                        placeholder="Filter courses..."
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-xs font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-4 border-b border-zinc-200/70">
                  <button
                    type="button"
                    onClick={() => setPageFilter('all')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                      pageFilter === 'all'
                        ? 'bg-zinc-950 text-white'
                        : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    All Pages ({courses.length})
                  </button>
                  {pages.map((p) => {
                    const cnt = courseCountByPage.get(p.number) || 0;
                    const active = pageFilter === p.number;
                    return (
                      <button
                        key={p.number}
                        type="button"
                        onClick={() => setPageFilter(p.number)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-950'
                        }`}
                      >
                        {p.title} ({cnt}/{MAX_COURSES_PER_PAGE})
                      </button>
                    );
                  })}
                </div>

                {coursesLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="rounded-2xl border border-zinc-200 p-3 space-y-3 bg-white">
                        <div className="w-full aspect-video rounded-xl skeleton-shimmer" />
                        <div className="h-4 w-3/4 rounded skeleton-shimmer" />
                        <div className="h-8 w-full rounded-xl skeleton-shimmer" />
                      </div>
                    ))}
                  </div>
                ) : filteredCourses.length === 0 ? (
                  <div className="py-12 text-center text-sm font-bold text-zinc-500">
                    No courses found for this view.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredCourses.map((c) => {
                      const assignedPage = c.pageNumber ?? 1;
                      return (
                        <div
                          key={c.id}
                          className="rounded-2xl border-2 border-zinc-200/80 bg-white p-3.5 flex flex-col hover:border-emerald-400 transition-colors"
                        >
                          <img
                            src={safeUrl(c.imageUrl)}
                            alt={c.title}
                            referrerPolicy="no-referrer"
                            className="w-full aspect-video rounded-xl object-cover bg-zinc-900 mb-3"
                          />
                          <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-black text-emerald-700">
                                Page {assignedPage}
                              </span>
                              {c.category && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                                  {c.category}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={togglingPopularId === c.id}
                              onClick={() => handleToggleCoursePopular(c)}
                              className={`inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                                c.isPopular
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                  : 'bg-zinc-50 border-zinc-200 text-zinc-500 hover:text-zinc-900'
                              }`}
                            >
                              <i className="fa-solid fa-fire" />
                              <span>{c.isPopular ? 'Popular' : 'Set Popular'}</span>
                            </button>
                          </div>
                          <h3 className="font-display text-sm font-black text-zinc-950 line-clamp-2 mb-1">
                            {c.title}
                          </h3>
                          {c.description && (
                            <p className="text-xs font-semibold text-zinc-500 line-clamp-2 mb-2">
                              {c.description}
                            </p>
                          )}
                          <a
                            href={safeUrl(c.courseLink) || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-bold text-zinc-500 hover:text-emerald-700 truncate mb-3"
                          >
                            {c.courseLink}
                          </a>
                          <div className="mt-auto grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEditCourse(c)}
                              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-zinc-200 text-xs font-extrabold text-zinc-800 hover:border-zinc-950 cursor-pointer"
                            >
                              <i className="fa-solid fa-pen-to-square" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteCourse(c)}
                              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-red-50 text-xs font-extrabold text-red-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                            >
                              <i className="fa-solid fa-trash-can" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 2: PAGES MANAGER */}
          {activeTab === 'pages' && (
            <motion.div
              key="tab-pages"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className="glass-surface rounded-3xl p-6">
                <h2 className="font-display text-xl font-black text-zinc-950 mb-1">
                  <i className="fa-solid fa-layer-group text-emerald-600 mr-2" />
                  Pages Manager
                </h2>
                <p className="text-xs sm:text-sm font-bold text-zinc-500 mb-5">
                  Create or delete pages. Each page holds up to {MAX_COURSES_PER_PAGE} courses for
                  fast storefront loading.
                </p>

                <form onSubmit={handleAddPage} className="flex flex-col sm:flex-row gap-3 mb-6">
                  <input
                    type="text"
                    value={newPageTitle}
                    onChange={(e) => setNewPageTitle(e.target.value)}
                    placeholder={`Optional label (defaults to Page ${
                      pages.reduce((m, p) => Math.max(m, p.number), 0) + 1
                    })`}
                    className="flex-1 px-4 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={savingPages}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-black hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <i className="fa-solid fa-plus" />
                    <span>Add New Page</span>
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pages.map((p) => {
                    const count = courseCountByPage.get(p.number) || 0;
                    const pct = Math.min(100, Math.round((count / MAX_COURSES_PER_PAGE) * 100));
                    return (
                      <div
                        key={p.number}
                        className="rounded-2xl border-2 border-zinc-200 bg-white p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-extrabold text-zinc-400">Page #{p.number}</p>
                            <h3 className="font-display text-base font-black text-zinc-950">
                              {p.title}
                            </h3>
                          </div>
                          <span className="text-xs font-black tabular-nums text-emerald-700">
                            {count} / {MAX_COURSES_PER_PAGE} courses
                          </span>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-zinc-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              count >= MAX_COURSES_PER_PAGE ? 'bg-amber-500' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCoursePageNumber(p.number);
                              setActiveTab('courses');
                            }}
                            className="text-xs font-extrabold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Post Course to This Page
                          </button>

                          {pages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setPendingDeletePage(p)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50 text-xs font-extrabold text-red-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                            >
                              <i className="fa-solid fa-trash-can" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB: CATEGORIES & USERS */}
          {activeTab === 'categories' && (
            <motion.div
              key="tab-categories"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Users Number Adjustment */}
              <div className="glass-surface rounded-3xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="font-display text-xl font-black text-zinc-950">
                      <i className="fa-solid fa-users text-emerald-600 mr-2" />
                      Storefront Users Counter
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-zinc-500">
                      Adjust the Users stat displayed right under the hero title on the storefront.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black tabular-nums self-start sm:self-auto">
                    <i className="fa-solid fa-chart-simple" />
                    <span>Live: {usersCount.toLocaleString()}+ Users</span>
                  </div>
                </div>

                <form onSubmit={handleSaveUsersCount} className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <i className="fa-solid fa-hashtag text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 text-xs" />
                      <input
                        type="number"
                        min={0}
                        required
                        value={usersCountInput}
                        onChange={(e) => setUsersCountInput(e.target.value)}
                        placeholder="e.g. 25000"
                        className="w-full pl-9 pr-4 py-3 rounded-xl border-2 border-zinc-200 bg-white text-sm font-extrabold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingUsersCount}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white text-sm font-black hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-md"
                    >
                      <i className="fa-solid fa-floppy-disk" />
                      <span>{savingUsersCount ? 'Saving...' : 'Update Users Count'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold text-zinc-500">Quick Presets:</span>
                    {[10000, 25000, 50000, 100000, 250000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setUsersCountInput(String(preset))}
                        className="px-3 py-1 rounded-lg border border-zinc-200 bg-white text-xs font-extrabold text-zinc-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer transition-colors"
                      >
                        {preset.toLocaleString()}+
                      </button>
                    ))}
                  </div>
                </form>
              </div>

              {/* Categories Manager */}
              <div className="glass-surface rounded-3xl p-6">
                <h2 className="font-display text-xl font-black text-zinc-950 mb-1">
                  <i className="fa-solid fa-tags text-emerald-600 mr-2" />
                  Categories Manager ({categories.length})
                </h2>
                <p className="text-xs sm:text-sm font-bold text-zinc-500 mb-5">
                  Add or remove course categories. Courses assigned to a category appear in the storefront category filter bar.
                </p>

                <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-6">
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      required
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="New category name (e.g. Video Editing)"
                      className="w-full px-4 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      aria-label="Category Icon"
                      value={newCategoryIcon}
                      onChange={(e) => setNewCategoryIcon(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                    >
                      {CATEGORY_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      disabled={savingCategories}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-black hover:bg-emerald-600 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <i className="fa-solid fa-plus" />
                      <span>{savingCategories ? 'Saving...' : 'Add Category'}</span>
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categories.map((cat) => {
                    const count = courseCountByCategory.get(cat.name.toLowerCase()) || 0;
                    return (
                      <div
                        key={cat.id}
                        className="rounded-2xl border-2 border-zinc-200 bg-white p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                              <i className={cat.icon || 'fa-solid fa-folder-open'} />
                            </span>
                            <div className="min-w-0">
                              <h3 className="font-display text-sm font-black text-zinc-950 truncate">
                                {cat.name}
                              </h3>
                              <p className="text-[11px] font-bold text-zinc-500 tabular-nums">
                                {count} {count === 1 ? 'course' : 'courses'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                          <button
                            type="button"
                            onClick={() => {
                              setCourseCategory(cat.name);
                              setActiveTab('courses');
                            }}
                            className="text-xs font-extrabold text-emerald-700 hover:underline cursor-pointer"
                          >
                            + Add Course Here
                          </button>

                          {categories.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteCategory(cat)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-50 text-xs font-extrabold text-red-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                            >
                              <i className="fa-solid fa-trash-can" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: MOST POPULAR COURSES STRIP */}
          {activeTab === 'popular' && (
            <motion.div
              key="tab-popular"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className="glass-surface rounded-3xl p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="font-display text-xl font-black text-zinc-950">
                      <i className="fa-solid fa-fire text-emerald-600 mr-2" />
                      Most Popular Courses Strip
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-zinc-500">
                      When ON, the selected courses play as an animated image strip below the hero.
                      When OFF, nothing is shown on the storefront.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-black shrink-0 ${
                      popularStripEnabled ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    <i
                      className={`fa-solid ${
                        popularStripEnabled ? 'fa-circle-check' : 'fa-circle-xmark'
                      }`}
                    />
                    <span>{popularStripEnabled ? 'ON' : 'OFF'}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-2xl border-2 border-zinc-200 bg-white p-4 mb-6">
                  <div>
                    <p className="text-sm font-black text-zinc-950">
                      Show Most Popular Courses Strip on Storefront
                    </p>
                    <p className="text-xs font-bold text-zinc-500">
                      {popularStripEnabled
                        ? `Playing ${popularCoursesCount} popular course image${
                            popularCoursesCount === 1 ? '' : 's'
                          } in the animated marquee strip.`
                        : 'Strip is completely hidden from visitors.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={popularStripEnabled}
                    onClick={() => handleTogglePopularStrip(!popularStripEnabled)}
                    className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer shrink-0 ${
                      popularStripEnabled ? 'bg-emerald-600' : 'bg-zinc-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                        popularStripEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-base font-black text-zinc-950">
                    Select Courses for Strip ({popularCoursesCount} Selected)
                  </h3>
                  <span className="text-xs font-bold text-zinc-500">
                    Click any course card to include or remove
                  </span>
                </div>

                {coursesLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="aspect-video rounded-2xl skeleton-shimmer" />
                    ))}
                  </div>
                ) : courses.length === 0 ? (
                  <div className="py-10 text-center text-sm font-bold text-zinc-500">
                    No courses uploaded yet. Add courses first to mark them as Popular.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {courses.map((c) => {
                      const active = Boolean(c.isPopular);
                      const busy = togglingPopularId === c.id;
                      const draftLink = popularLinkDrafts[c.id] ?? c.popularLink ?? '';
                      return (
                        <div
                          key={c.id}
                          className={`rounded-2xl border-2 p-3 transition-all flex flex-col gap-2.5 ${
                            active
                              ? 'border-emerald-600 bg-emerald-50/70 shadow-md'
                              : 'border-zinc-200 bg-white hover:border-zinc-400'
                          } ${busy ? 'opacity-60' : ''}`}
                        >
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleCoursePopular(c)}
                            className="text-left cursor-pointer w-full"
                          >
                            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-zinc-900 mb-2.5">
                              <img
                                src={safeUrl(c.imageUrl)}
                                alt={c.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <span
                                className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black shadow ${
                                  active
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-zinc-950/75 text-zinc-200'
                                }`}
                              >
                                <i className={`fa-solid ${active ? 'fa-check' : 'fa-plus'}`} />
                                <span>{active ? 'In Strip' : 'Add'}</span>
                              </span>
                            </div>
                            <p className="font-display text-xs sm:text-sm font-black text-zinc-950 line-clamp-1">
                              {c.title}
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 pt-1 border-t border-zinc-200/70">
                            <input
                              type="url"
                              value={draftLink}
                              onChange={(e) =>
                                setPopularLinkDrafts((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              placeholder={c.courseLink || 'Click link URL...'}
                              aria-label={`Click link for ${c.title}`}
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-[11px] font-bold text-zinc-900 focus:outline-none focus:border-emerald-600"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSavePopularCourseLink(c)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-950 text-white text-[11px] font-black hover:bg-emerald-600 transition-colors cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 4: POPUP & WHATSAPP */}
          {activeTab === 'popup' && (
            <motion.div
              key="tab-popup"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="glass-surface rounded-3xl p-6"
            >
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h2 className="font-display text-xl font-black text-zinc-950">
                    <i className="fa-brands fa-whatsapp text-emerald-600 mr-2" />
                    Startup Pop-up &amp; WhatsApp Channel
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-zinc-500">
                    Control the storefront WhatsApp Channel pop-up, footer button &amp; FAB link.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-black ${
                    popupEnabled ? 'text-emerald-700' : 'text-zinc-500'
                  }`}
                >
                  <i className={`fa-solid ${popupEnabled ? 'fa-circle-check' : 'fa-circle-xmark'}`} />
                  <span>{popupEnabled ? 'Active' : 'Stopped'}</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border-2 border-zinc-200 bg-white p-4 mb-5">
                <div>
                  <p className="text-sm font-black text-zinc-950">Startup Pop-up Status</p>
                  <p className="text-xs font-bold text-zinc-500">
                    Toggle to immediately start or stop the storefront WhatsApp pop-up.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={popupEnabled}
                  onClick={() => handleTogglePopup(!popupEnabled)}
                  className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer shrink-0 ${
                    popupEnabled ? 'bg-emerald-600' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      popupEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <form onSubmit={handleSavePopupSettings} className="space-y-4">
                <div>
                  <label htmlFor="waPopupTitle" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                    Pop-up Title
                  </label>
                  <input
                    id="waPopupTitle"
                    type="text"
                    required
                    value={popupTitle}
                    onChange={(e) => setPopupTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label htmlFor="waPopupDesc" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                    Pop-up Message
                  </label>
                  <textarea
                    id="waPopupDesc"
                    rows={3}
                    required
                    value={popupDesc}
                    onChange={(e) => setPopupDesc(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label htmlFor="waLink" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                    WhatsApp Channel Link
                  </label>
                  <input
                    id="waLink"
                    type="url"
                    required
                    value={whatsappLink}
                    onChange={(e) => setWhatsappLink(e.target.value)}
                    placeholder={DEFAULT_WHATSAPP_LINK}
                    className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPopup}
                  className="w-full py-3.5 px-5 rounded-xl bg-zinc-950 text-white font-black text-sm hover:bg-emerald-600 disabled:opacity-60 transition-colors cursor-pointer shadow-md"
                >
                  <i className="fa-solid fa-floppy-disk mr-2" />
                  {savingPopup ? 'Saving Settings...' : 'Save Pop-up & Channel Settings'}
                </button>
              </form>
            </motion.div>
          )}

          {/* TAB 4: ACCOUNT & SECURITY */}
          {activeTab === 'security' && (
            <motion.div
              key="tab-security"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className="flex items-start gap-3 rounded-2xl bg-amber-50 border-2 border-amber-200 p-4 text-xs sm:text-sm font-extrabold text-amber-900">
                <i className="fa-solid fa-triangle-exclamation text-amber-600 text-lg shrink-0 mt-0.5" />
                <div>
                  <p>Must Remember This! There Is No Forgot Option.</p>
                  <p className="text-xs font-bold text-amber-800 mt-0.5">
                    Save your updated admin email and password securely before submitting changes.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-surface rounded-3xl p-6">
                  <h2 className="font-display text-lg font-black text-zinc-950 mb-1">
                    <i className="fa-solid fa-envelope text-emerald-600 mr-2" />
                    Update Admin Email
                  </h2>
                  <p className="text-xs font-bold text-zinc-500 mb-4">
                    Current email: <strong className="text-zinc-900">{user.email}</strong>
                  </p>

                  <form onSubmit={handleUpdateEmail} className="space-y-4">
                    <div>
                      <label htmlFor="newAdminEmail" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        New Admin Email
                      </label>
                      <input
                        id="newAdminEmail"
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="emailCurrentPass" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Current Password (Required)
                      </label>
                      <input
                        id="emailCurrentPass"
                        type="password"
                        required
                        value={emailCurrentPass}
                        onChange={(e) => setEmailCurrentPass(e.target.value)}
                        placeholder="Verify current password"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={updatingEmail}
                      className="w-full py-3 px-4 rounded-xl bg-zinc-950 text-white font-black text-sm hover:bg-emerald-600 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {updatingEmail ? 'Updating Email...' : 'Update Admin Email'}
                    </button>
                  </form>
                </div>

                <div className="glass-surface rounded-3xl p-6">
                  <h2 className="font-display text-lg font-black text-zinc-950 mb-1">
                    <i className="fa-solid fa-key text-emerald-600 mr-2" />
                    Update Admin Password
                  </h2>
                  <p className="text-xs font-bold text-zinc-500 mb-4">
                    Minimum 6 characters. Must Remember This!
                  </p>

                  <form onSubmit={handleUpdatePassword} className="space-y-4">
                    <div>
                      <label htmlFor="passCurrent" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Current Password
                      </label>
                      <input
                        id="passCurrent"
                        type="password"
                        required
                        value={passCurrentPass}
                        onChange={(e) => setPassCurrentPass(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="passNew" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          id="passNew"
                          type={showNewPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newAdminPass}
                          onChange={(e) => setNewAdminPass(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((v) => !v)}
                          aria-label="Toggle new password visibility"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 cursor-pointer"
                        >
                          <i className={`fa-solid ${showNewPass ? 'fa-eye-slash' : 'fa-eye'}`} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="passConfirm" className="block text-xs font-extrabold text-zinc-800 mb-1.5">
                        Confirm New Password
                      </label>
                      <input
                        id="passConfirm"
                        type={showNewPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmAdminPass}
                        onChange={(e) => setConfirmAdminPass(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-zinc-200 bg-white text-sm font-bold text-zinc-950 focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={updatingPass}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-600 text-white font-black text-sm hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {updatingPass ? 'Updating Password...' : 'Update Password'}
                    </button>
                  </form>
                </div>
              </div>
            </motion.div>
          )}
        </main>
      </div>

      {/* Delete Course Confirmation Modal */}
      <AnimatePresence>
        {pendingDeleteCourse && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4"
            onClick={() => setPendingDeleteCourse(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl border border-zinc-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-black text-zinc-950 mb-2">Delete Course?</h3>
              <p className="text-sm font-semibold text-zinc-600 mb-5">
                Are you sure you want to delete &ldquo;{pendingDeleteCourse.title}&rdquo;? This
                action cannot be undone.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPendingDeleteCourse(null)}
                  className="py-2.5 px-4 rounded-xl border border-zinc-200 text-sm font-extrabold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingCourse}
                  onClick={handleConfirmDeleteCourse}
                  className="py-2.5 px-4 rounded-xl bg-red-600 text-white text-sm font-extrabold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {deletingCourse ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Page Confirmation Modal */}
      <AnimatePresence>
        {pendingDeletePage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4"
            onClick={() => setPendingDeletePage(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl border border-zinc-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-black text-zinc-950 mb-2">
                Delete {pendingDeletePage.title}?
              </h3>
              <p className="text-sm font-semibold text-zinc-600 mb-5">
                Any courses currently on this page will be safely moved to the first remaining page.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPendingDeletePage(null)}
                  className="py-2.5 px-4 rounded-xl border border-zinc-200 text-sm font-extrabold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPages}
                  onClick={handleDeletePage}
                  className="py-2.5 px-4 rounded-xl bg-red-600 text-white text-sm font-extrabold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingPages ? 'Deleting...' : 'Delete Page'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Category Confirmation Modal */}
      <AnimatePresence>
        {pendingDeleteCategory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4"
            onClick={() => setPendingDeleteCategory(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl border border-zinc-200"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-black text-zinc-950 mb-2">
                Delete &ldquo;{pendingDeleteCategory.name}&rdquo;?
              </h3>
              <p className="text-sm font-semibold text-zinc-600 mb-5">
                Courses previously tagged with this category will remain accessible on the storefront under All Courses.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPendingDeleteCategory(null)}
                  className="py-2.5 px-4 rounded-xl border border-zinc-200 text-sm font-extrabold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCategories}
                  onClick={handleConfirmDeleteCategory}
                  className="py-2.5 px-4 rounded-xl bg-red-600 text-white text-sm font-extrabold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingCategories ? 'Deleting...' : 'Delete Category'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl text-xs sm:text-sm font-extrabold text-white shadow-xl border-2 ${
              toast.isError ? 'bg-zinc-950 border-red-500' : 'bg-zinc-950 border-emerald-500'
            }`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
