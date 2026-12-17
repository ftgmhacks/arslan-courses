import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  db,
  DEFAULT_POPUP_SETTINGS,
  DEFAULT_WHATSAPP_LINK,
  DEFAULT_CATEGORIES,
  DEFAULT_USERS_COUNT,
  MAX_COURSES_PER_PAGE,
  safeUrl,
  getCourseShareUrl,
  findCourseBySlug,
  resolveCoursePageNumber,
  fetchTotalCourseCount,
  fetchPagesConfig,
  fetchCoursesForPage,
  fetchAllCoursesForSearch,
  fetchPopularStripEnabled,
  fetchPopularCourses,
  fetchCategoriesConfig,
  fetchUsersCount,
  type CourseItem,
  type PageConfig,
  type CategoryItem,
  type PopupSettings,
} from '../lib/firebase';
import {
  PWAInstallHeaderButton,
  OfflineIndicator,
} from './PWAInstallBanner';
import { WhatsAppModal } from './WhatsAppModal';
import { FooterShowcase3D } from './FooterShowcase3D';

const SKELETON_COUNT = 6;

const CourseSkeletonCard: React.FC = () => (
  <div className="glass-surface rounded-3xl p-4 flex flex-col">
    <div className="w-full aspect-video rounded-2xl skeleton-shimmer mb-4" />
    <div className="px-1 flex-1 flex flex-col">
      <div className="h-6 w-4/5 rounded-lg skeleton-shimmer mb-2.5" />
      <div className="h-4 w-full rounded-md skeleton-shimmer mb-1.5" />
      <div className="h-4 w-2/3 rounded-md skeleton-shimmer mb-5" />
      <div className="mt-auto h-12 w-full rounded-2xl skeleton-shimmer" />
    </div>
  </div>
);

function extractCourseSlugFromPath(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (
    lower === 'index.html' ||
    lower === 'user.html' ||
    lower === 'admin' ||
    lower === 'admin.html'
  ) {
    return '';
  }
  try {
    return decodeURIComponent(clean).toLowerCase();
  } catch {
    return lower;
  }
}

interface CourseCardProps {
  course: CourseItem;
  index: number;
  highlighted?: boolean;
  onShare: (course: CourseItem) => void;
}

const CourseCard: React.FC<CourseCardProps> = ({ course, index, highlighted, onShare }) => {
  const [imgError, setImgError] = useState(false);
  const validImg = safeUrl(course.imageUrl);
  const validCourseLink = safeUrl(course.courseLink) || '#';

  return (
    <motion.article
      id={`course-${course.id}`}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.045, 0.28), ease: [0.16, 1, 0.3, 1] }}
      className={`group glass-surface rounded-3xl p-4 flex flex-col transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl ${
        highlighted
          ? 'ring-4 ring-[#0bc15c] border-[#099e4b] shadow-2xl shadow-emerald-600/25'
          : 'hover:border-emerald-400'
      }`}
    >
      <a
        href={validCourseLink}
        target={validCourseLink !== '#' ? '_blank' : undefined}
        rel={validCourseLink !== '#' ? 'noopener noreferrer' : undefined}
        aria-label={course.title || 'Open Course'}
        className="relative block w-full aspect-video rounded-2xl overflow-hidden bg-zinc-900 mb-4 shadow-sm"
      >
        {validImg && !imgError ? (
          <img
            src={validImg}
            alt={course.title || 'Course Thumbnail'}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#061f10] via-[#0c331c] to-[#061f10] text-emerald-400 p-4 text-center">
            <i className="fa-solid fa-graduation-cap text-3xl" />
            <span className="font-display font-black text-xs tracking-wide text-white/95 line-clamp-2">
              {course.title || 'Arslan Courses'}
            </span>
          </div>
        )}
      </a>

      <div className="px-1.5 pb-1 flex flex-col flex-1">
        {course.category && (
          <div className="mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-100/80 text-[#099e4b] text-[11px] font-black">
              <i className="fa-solid fa-tag text-[10px]" />
              <span>{course.category}</span>
            </span>
          </div>
        )}
        <h3 className="font-display sf-title text-lg sm:text-xl font-black tracking-tight text-[#061f10] leading-snug mb-2 group-hover:text-[#099e4b] transition-colors">
          {course.title || 'Untitled Course'}
        </h3>

        {course.description && course.description.trim() !== '' && (
          <p className="sf-muted text-sm font-semibold text-zinc-600 leading-relaxed line-clamp-3 mb-5">
            {course.description.trim()}
          </p>
        )}

        <div className="mt-auto pt-2 flex items-center gap-2.5">
          <a
            href={validCourseLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#061f10] text-white font-black text-sm sm:text-base hover:bg-gradient-to-r hover:from-[#099e4b] hover:to-[#0bc15c] transition-all shadow-md whitespace-nowrap"
          >
            <i className="fa-solid fa-bolt text-[#3ee88a] group-hover:text-white transition-colors" />
            <span>Get Course Now</span>
            <i className="fa-solid fa-arrow-right text-sm transition-transform duration-200 group-hover:translate-x-1" />
          </a>

          <button
            type="button"
            onClick={() => onShare(course)}
            aria-label={`Share ${course.title || 'course'}`}
            title="Share Course Link"
            className="shrink-0 inline-flex items-center justify-center gap-1.5 h-[52px] px-4 rounded-2xl border-2 border-emerald-200 bg-white text-[#061f10] font-black text-sm hover:border-[#099e4b] hover:bg-[#099e4b] hover:text-white transition-all shadow-sm cursor-pointer"
          >
            <i className="fa-solid fa-share-nodes text-base" />
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
};

export const StorefrontPage: React.FC = () => {
  const [pages, setPages] = useState<PageConfig[]>([{ number: 1, title: 'Page 1' }]);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [pageCourses, setPageCourses] = useState<CourseItem[]>([]);
  const [searchCache, setSearchCache] = useState<CourseItem[] | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [popularEnabled, setPopularEnabled] = useState<boolean>(false);
  const [popularCourses, setPopularCourses] = useState<CourseItem[]>([]);

  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [totalCoursesCount, setTotalCoursesCount] = useState<number | null>(null);
  const [usersCount, setUsersCount] = useState<number>(DEFAULT_USERS_COUNT);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const saved = window.localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });
  const [navMenuOpen, setNavMenuOpen] = useState<boolean>(false);

  const [popupSettings, setPopupSettings] = useState<PopupSettings>(DEFAULT_POPUP_SETTINGS);
  const [popupOpen, setPopupOpen] = useState<boolean>(false);
  const [showFabBubble, setShowFabBubble] = useState<boolean>(false);
  const [shareModalCourse, setShareModalCourse] = useState<CourseItem | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);
  const [pinnedDeepLinkCourse, setPinnedDeepLinkCourse] = useState<CourseItem | null>(null);
  const [highlightedCourseId, setHighlightedCourseId] = useState<string>('');
  const pendingScrollIdRef = useRef<string>('');
  const popupDismissedRef = useRef<boolean>(false);

  const coursesSectionRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.title = 'Arslan Courses CV — Free Premium Courses | ArslanCourses.cv';
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Show message bubble above WhatsApp FAB after 10s, auto-hide after 5s
  useEffect(() => {
    let hideTimer: number | undefined;
    const showTimer = window.setTimeout(() => {
      setShowFabBubble(true);
      hideTimer = window.setTimeout(() => {
        setShowFabBubble(false);
      }, 5000);
    }, 10000);

    return () => {
      window.clearTimeout(showTimer);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    };
  }, []);

  // Startup popup & live WhatsApp / popular strip settings + live popular courses
  useEffect(() => {
    let active = true;

    async function initPopup() {
      try {
        const snap = await getDoc(doc(db, 'settings', 'popup'));
        if (!active) return;
        const data = snap.exists()
          ? { ...DEFAULT_POPUP_SETTINGS, ...(snap.data() as Partial<PopupSettings>) }
          : DEFAULT_POPUP_SETTINGS;

        setPopupSettings({
          ...data,
          whatsappLink: safeUrl(data.whatsappLink) || DEFAULT_WHATSAPP_LINK,
        });

        if (data.enabled !== false && !popupDismissedRef.current) {
          setPopupOpen(true);
        }
      } catch {
        if (!active) return;
        setPopupSettings(DEFAULT_POPUP_SETTINGS);
        if (!popupDismissedRef.current) {
          setPopupOpen(true);
        }
      }
    }

    initPopup();

    const unsubPopup = onSnapshot(
      doc(db, 'settings', 'popup'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<PopupSettings>;
        setPopupSettings((prev) => ({
          enabled: data.enabled !== undefined ? data.enabled : prev.enabled,
          title: data.title || prev.title,
          description: data.description !== undefined ? data.description : prev.description,
          whatsappLink: safeUrl(data.whatsappLink) || prev.whatsappLink || DEFAULT_WHATSAPP_LINK,
        }));
        if (typeof data.popularStripEnabled === 'boolean') {
          setPopularEnabled(data.popularStripEnabled);
        }
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        if (typeof data.usersCount === 'number') {
          setUsersCount(data.usersCount);
        }
      },
      (err) => {
        console.warn('Popup settings listener warning:', err);
      }
    );

    const unsubPopularSettings = onSnapshot(
      doc(db, 'settings', 'popular'),
      (snap) => {
        if (snap.exists() && typeof snap.data()?.enabled === 'boolean') {
          setPopularEnabled(snap.data()!.enabled);
        }
      },
      () => {
        // Ignore if settings/popular doc doesn't exist or rules restrict it
      }
    );

    const unsubCategoriesSettings = onSnapshot(
      doc(db, 'settings', 'categories'),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.items) && snap.data()!.items.length > 0) {
          setCategories(snap.data()!.items);
        }
      },
      () => {
        // Ignore if rules restrict settings/categories
      }
    );

    const unsubStatsSettings = onSnapshot(
      doc(db, 'settings', 'stats'),
      (snap) => {
        if (snap.exists() && typeof snap.data()?.usersCount === 'number') {
          setUsersCount(snap.data()!.usersCount);
        }
      },
      () => {
        // Ignore if rules restrict settings/stats
      }
    );

    const unsubPopularCourses = onSnapshot(
      query(collection(db, 'courses'), where('isPopular', '==', true)),
      (snap) => {
        const list: CourseItem[] = [];
        snap.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<CourseItem, 'id'>) });
        });
        setPopularCourses(list);
      },
      () => {
        // Fallback already handled in initMeta via fetchPopularCourses
      }
    );

    return () => {
      active = false;
      unsubPopup();
      unsubPopularSettings();
      unsubCategoriesSettings();
      unsubStatsSettings();
      unsubPopularCourses();
    };
  }, []);

  // Load configured pages, stats, categories, and Popular Courses strip
  useEffect(() => {
    let active = true;

    async function initMeta() {
      const results = await Promise.allSettled([
        fetchTotalCourseCount(),
        fetchPagesConfig(),
        fetchPopularStripEnabled(),
        fetchPopularCourses(),
        fetchCategoriesConfig(),
        fetchUsersCount(),
      ]);
      if (!active) return;

      const count = results[0].status === 'fulfilled' ? results[0].value : 0;
      const configuredPages =
        results[1].status === 'fulfilled' ? results[1].value : [{ number: 1, title: 'Page 1' }];
      const isPopEnabled = results[2].status === 'fulfilled' ? results[2].value : true;
      const popList = results[3].status === 'fulfilled' ? results[3].value : [];
      const loadedCategories =
        results[4].status === 'fulfilled' ? results[4].value : DEFAULT_CATEGORIES;
      const loadedUsersCount =
        results[5].status === 'fulfilled' ? results[5].value : DEFAULT_USERS_COUNT;

      setTotalCoursesCount(count);
      setCategories(loadedCategories);
      setUsersCount(loadedUsersCount);
      setPopularEnabled(isPopEnabled);
      if (popList.length > 0) {
        setPopularCourses(popList);
      }

      const minPagesFromCount = Math.max(1, Math.ceil(count / MAX_COURSES_PER_PAGE));
      const merged = [...configuredPages];
      for (let p = 1; p <= minPagesFromCount; p++) {
        if (!merged.some((item) => item.number === p)) {
          merged.push({ number: p, title: `Page ${p}` });
        }
      }
      merged.sort((a, b) => a.number - b.number);
      setPages(merged);
    }

    initMeta();
    return () => {
      active = false;
    };
  }, []);

  const loadPage = useCallback(async (targetPage: number) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const items = await fetchCoursesForPage(targetPage);
      setPageCourses(items);
    } catch (err) {
      console.error('Error loading page courses:', err);
      // Secondary full-collection fallback before showing any error
      try {
        const all = await fetchAllCoursesForSearch();
        const start = (targetPage - 1) * MAX_COURSES_PER_PAGE;
        setPageCourses(all.slice(start, start + MAX_COURSES_PER_PAGE));
      } catch {
        setErrorMsg('Unable to load courses right now. Please check your connection and retry.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch max 10 courses for active page
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    fetchCoursesForPage(currentPage)
      .then((items) => {
        if (!cancelled) {
          setPageCourses(items);
          setLoading(false);
        }
      })
      .catch(async (err) => {
        console.error('Error loading page courses:', err);
        try {
          const all = await fetchAllCoursesForSearch();
          if (!cancelled) {
            const start = (currentPage - 1) * MAX_COURSES_PER_PAGE;
            setPageCourses(all.slice(start, start + MAX_COURSES_PER_PAGE));
            setLoading(false);
          }
        } catch {
          if (!cancelled) {
            setErrorMsg('Unable to load courses right now. Please check your connection and retry.');
            setLoading(false);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentPage]);

  // Resolve shared course deep link (e.g. arslancourses.cv/ads-course) on initial load
  useEffect(() => {
    const targetSlug = extractCourseSlugFromPath(window.location.pathname);
    if (!targetSlug) return;

    let active = true;
    fetchAllCoursesForSearch()
      .then((all) => {
        if (!active) return;
        setSearchCache(all);
        const matched = findCourseBySlug(all, targetSlug);
        if (!matched) return;

        const targetPage = resolveCoursePageNumber(matched, all);
        setPinnedDeepLinkCourse(matched);
        setHighlightedCourseId(matched.id);
        pendingScrollIdRef.current = matched.id;
        setCurrentPage(targetPage);
      })
      .catch((err) => {
        console.warn('Deep-link course lookup warning:', err);
      });

    return () => {
      active = false;
    };
  }, []);

  // Lazy-load all courses when searching or filtering by category
  useEffect(() => {
    const q = searchQuery.trim();
    const needsAll = Boolean(q) || selectedCategory !== 'All';
    if (!needsAll || searchCache !== null) return;

    let active = true;
    setSearchLoading(true);

    fetchAllCoursesForSearch()
      .then((all) => {
        if (!active) return;
        setSearchCache(all);
        setSearchLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSearchLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchQuery, selectedCategory, searchCache]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isFilteredView = Boolean(trimmedQuery) || selectedCategory !== 'All';

  const displayedCourses = useMemo(() => {
    if (!isFilteredView) {
      if (pinnedDeepLinkCourse && !pageCourses.some((c) => c.id === pinnedDeepLinkCourse.id)) {
        return [pinnedDeepLinkCourse, ...pageCourses];
      }
      return pageCourses;
    }
    const pool = searchCache ?? pageCourses;
    return pool.filter((c) => {
      if (selectedCategory !== 'All') {
        const catVal = (c.category || '').trim().toLowerCase();
        if (catVal !== selectedCategory.toLowerCase()) return false;
      }
      if (!trimmedQuery) return true;
      const t = (c.title || '').toLowerCase();
      const d = (c.description || '').toLowerCase();
      const cat = (c.category || '').toLowerCase();
      return t.includes(trimmedQuery) || d.includes(trimmedQuery) || cat.includes(trimmedQuery);
    });
  }, [isFilteredView, trimmedQuery, selectedCategory, pageCourses, searchCache, pinnedDeepLinkCourse]);

  // Smoothly scroll directly to the shared course once it renders in DOM
  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId || loading) return;

    if (!displayedCourses.some((c) => c.id === targetId)) return;

    let highlightTimer: number | undefined;
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`course-${targetId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pendingScrollIdRef.current = '';
        highlightTimer = window.setTimeout(() => {
          setHighlightedCourseId((prev) => (prev === targetId ? '' : prev));
        }, 4500);
      }
    }, 180);

    return () => {
      window.clearTimeout(scrollTimer);
      if (highlightTimer !== undefined) window.clearTimeout(highlightTimer);
    };
  }, [loading, displayedCourses]);

  // Repeat popular courses enough times for a seamless marquee loop
  const popularStripItems = useMemo(() => {
    if (!popularEnabled || popularCourses.length === 0) return [];
    let base = [...popularCourses];
    while (base.length < 6) {
      base = [...base, ...popularCourses];
    }
    return [...base, ...base];
  }, [popularEnabled, popularCourses]);

  const handleSelectPage = (pageNum: number) => {
    if (pageNum === currentPage) return;
    setPinnedDeepLinkCourse(null);
    setCurrentPage(pageNum);
    coursesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleShareCourse = useCallback(async (course: CourseItem) => {
    const shareUrl = getCourseShareUrl(course);
    const shareTitle = course.title ? `${course.title} — Arslan Courses` : 'Arslan Courses';
    const shareText = course.title
      ? `Check out "${course.title}" on Arslan Courses:`
      : 'Check out this free course on Arslan Courses:';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    setCopiedShareLink(false);
    setShareModalCourse(course);
  }, []);

  const handleCopyShareLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {
      setCopiedShareLink(false);
    }
  };

  const whatsappHref = safeUrl(popupSettings.whatsappLink) || DEFAULT_WHATSAPP_LINK;
  const activePageIndex = pages.findIndex((p) => p.number === currentPage);
  const hasPrevPage = activePageIndex > 0;
  const hasNextPage = activePageIndex >= 0 && activePageIndex < pages.length - 1;

  return (
    <div id="top-home" className="storefront-shell min-h-screen flex flex-col relative bg-[#f3f7f4] bg-grid-dots text-[#061f10] transition-colors duration-300">
      {/* Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <motion.div
          animate={{ x: [0, 28, 0], y: [0, 18, 0] }}
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-400/20 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -24, 0], y: [0, -18, 0] }}
          transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-10 -left-24 w-96 h-96 rounded-full bg-green-500/15 blur-3xl"
        />
      </div>

      {/* Larger Extended Header with Arslan.png + Theme, Search & Navigation Buttons */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 relative">
          <a
            href="/"
            className="flex-1 min-w-0 flex items-center focus-visible:outline-none rounded-xl"
          >
            <img
              src="/assets/aistudio/arslan_520ea747.png"
              alt="Arslan Courses"
              className="w-[200px] sm:w-[330px] md:w-[420px] lg:w-[470px] h-auto max-h-24 object-contain object-left"
            />
          </a>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="sf-icon-btn w-10 h-10 rounded-xl bg-white border border-emerald-200 text-[#061f10] flex items-center justify-center hover:bg-[#099e4b] hover:text-white hover:border-[#099e4b] transition-all shadow-sm cursor-pointer"
            >
              <i className={`fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-sm`} />
            </button>

            <button
              type="button"
              onClick={() => {
                searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                window.setTimeout(() => searchInputRef.current?.focus(), 320);
              }}
              aria-label="Search courses"
              title="Search Courses"
              className="sf-icon-btn w-10 h-10 rounded-xl bg-white border border-emerald-200 text-[#061f10] flex items-center justify-center hover:bg-[#099e4b] hover:text-white hover:border-[#099e4b] transition-all shadow-sm cursor-pointer"
            >
              <i className="fa-solid fa-magnifying-glass text-sm" />
            </button>

            <button
              type="button"
              onClick={() => setNavMenuOpen((v) => !v)}
              aria-label="Open navigation menu"
              aria-expanded={navMenuOpen}
              title="Navigation Menu"
              className="sf-icon-btn w-10 h-10 rounded-xl bg-white border border-emerald-200 text-[#061f10] flex items-center justify-center hover:bg-[#099e4b] hover:text-white hover:border-[#099e4b] transition-all shadow-sm cursor-pointer"
            >
              <i className={`fa-solid ${navMenuOpen ? 'fa-xmark' : 'fa-bars'} text-base`} />
            </button>
          </div>

          <AnimatePresence>
            {navMenuOpen && (
              <motion.nav
                initial={{ opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                aria-label="Website Sections"
                className="absolute right-3 sm:right-6 top-full mt-2 w-72 rounded-3xl glass-surface p-4 shadow-2xl border-2 border-emerald-200/80 z-50"
              >
                <div className="grid gap-1 mb-3">
                  {[
                    { href: '#top-home', label: 'Home', icon: 'fa-solid fa-house' },
                    { href: '#categories', label: 'Categories', icon: 'fa-solid fa-layer-group' },
                    { href: '#courses-section', label: 'All Courses', icon: 'fa-solid fa-graduation-cap' },
                    { href: '#why-choose', label: 'Why Choose Us', icon: 'fa-solid fa-shield-halved' },
                    { href: '#how-it-works', label: 'How It Works', icon: 'fa-solid fa-list-check' },
                    { href: '#reviews', label: 'Loved By Learners', icon: 'fa-solid fa-comments' },
                    { href: '#faq', label: 'FAQ', icon: 'fa-solid fa-circle-question' },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setNavMenuOpen(false)}
                      className="sf-title flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-extrabold text-[#061f10] hover:bg-emerald-500/15 hover:text-[#099e4b] transition-colors"
                    >
                      <i className={`${item.icon} w-4 text-center text-[#099e4b]`} />
                      <span>{item.label}</span>
                    </a>
                  ))}
                </div>

                <div className="pt-3 border-t border-emerald-500/20 flex flex-col gap-2">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setNavMenuOpen(false)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#099e4b] text-white text-xs sm:text-sm font-black hover:bg-[#061f10] transition-all shadow-sm"
                  >
                    <i className="fa-brands fa-whatsapp text-base" />
                    <span>Join WhatsApp Channel</span>
                  </a>
                  <div className="flex justify-center [&>button]:w-full [&>button]:justify-center">
                    <PWAInstallHeaderButton />
                  </div>
                </div>
              </motion.nav>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Pure Urdu Bismillah Calligraphy Banner Under Header */}
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-2">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="glass-surface rounded-2xl px-5 py-3.5 text-center border border-emerald-200/90"
        >
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu sf-title text-2xl sm:text-3xl md:text-4xl font-bold text-[#061f10] leading-[2.35]"
          >
            بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
          </p>
        </motion.div>
      </div>

      {/* Clean Open Bold Typography Hero + Live Stats */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-7 pb-5 text-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="inline-flex items-center gap-2 font-display text-xs sm:text-sm font-black tracking-[0.22em] uppercase text-[#099e4b] mb-3">
            <i className="fa-solid fa-crown text-amber-500" />
            <span>ARSLAN COURSES</span>
            <i className="fa-solid fa-circle-check text-sky-500" />
          </div>

          <h1 className="font-display sf-title text-4xl sm:text-5xl md:text-6xl lg:text-[64px] font-black tracking-tight text-[#061f10] leading-[1.06] max-w-4xl mx-auto text-balance mb-4">
            Explore <span className="grad-text-dark">Free</span> Premium Courses
          </h1>

          <p className="sf-muted text-sm sm:text-base md:text-lg font-semibold text-zinc-700 max-w-2xl mx-auto leading-relaxed">
            Welcome to Free Premium Courses | Arslan Pakistan&apos;s Most Trusted Learning Hub! We
            provide High-Quality Educational Resources for Students, Developers &amp; Freelancers.
          </p>

          {/* 3-Card Live Stats Row Below Title */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl mx-auto mt-7">
            <div className="glass-surface rounded-2xl py-3.5 px-2 sm:px-4">
              <b className="block font-display text-2xl sm:text-3xl font-black text-[#099e4b] tabular-nums">
                {totalCoursesCount !== null ? `${totalCoursesCount.toLocaleString()}+` : '...'}
              </b>
              <small className="sf-muted text-xs sm:text-sm font-extrabold text-zinc-600">
                Courses
              </small>
            </div>
            <div className="glass-surface rounded-2xl py-3.5 px-2 sm:px-4">
              <b className="block font-display text-2xl sm:text-3xl font-black text-[#099e4b] tabular-nums">
                {usersCount.toLocaleString()}+
              </b>
              <small className="sf-muted text-xs sm:text-sm font-extrabold text-zinc-600">
                Users
              </small>
            </div>
            <div className="glass-surface rounded-2xl py-3.5 px-2 sm:px-4">
              <b className="block font-display text-2xl sm:text-3xl font-black text-[#099e4b] tabular-nums">
                {categories.length}
              </b>
              <small className="sf-muted text-xs sm:text-sm font-extrabold text-zinc-600">
                Categories
              </small>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Modernized Search Bar */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-2 pb-5">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mx-auto"
        >
          <div className="sf-search-box relative flex items-center rounded-2xl bg-white/95 backdrop-blur-xl p-1.5 border-2 border-emerald-200/80 shadow-[0_18px_45px_-16px_rgba(6,31,16,0.18)] focus-within:border-[#099e4b] focus-within:ring-4 focus-within:ring-emerald-500/20 transition-all">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#061f10] to-[#0c331c] text-[#3ee88a] flex items-center justify-center shrink-0 shadow-sm">
              <i className="fa-solid fa-magnifying-glass text-base" />
            </div>
            <input
              id="store-search-input"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search premium courses, skills, or topics..."
              aria-label="Search courses"
              className="w-full bg-transparent py-2.5 px-3.5 text-sm sm:text-base font-bold text-[#061f10] placeholder:text-zinc-400 placeholder:font-semibold focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
              >
                <i className="fa-solid fa-xmark text-base" />
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 mr-1 rounded-xl bg-emerald-50 text-[#099e4b] text-xs font-extrabold whitespace-nowrap">
                <i className="fa-solid fa-bolt text-[11px]" />
                <span>Fast Search</span>
              </span>
            )}
          </div>
        </motion.div>
      </section>

      {/* Most Popular Courses Strip (Renders ONLY when Admin has it ON & courses are marked popular) */}
      {popularEnabled && popularStripItems.length > 0 && (
        <section
          aria-label="Most Popular Courses"
          className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-2 pb-4"
        >
          <div className="flex items-center justify-center gap-2.5 mb-3.5">
            <i className="fa-solid fa-fire text-[#099e4b] text-lg" />
            <h2 className="font-display text-lg sm:text-xl font-black tracking-tight text-[#061f10]">
              Most Popular Courses
            </h2>
          </div>

          <div className="popular-marquee-wrap relative overflow-hidden rounded-3xl py-2 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <div className="popular-marquee-track gap-4">
              {popularStripItems.map((course, idx) => {
                const img = safeUrl(course.imageUrl);
                const href = safeUrl(course.popularLink) || safeUrl(course.courseLink);
                const innerCard = (
                  <>
                    {img ? (
                      <img
                        src={img}
                        alt={course.title || 'Popular Course'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#061f10] text-[#3ee88a]">
                        <i className="fa-solid fa-graduation-cap text-2xl" />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-between gap-2 p-2.5">
                      <span className="text-[11px] font-black text-white line-clamp-1">
                        {course.title || 'Open Course'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0bc15c] text-white text-[10px] font-black shrink-0 shadow">
                        <span>Open</span>
                        <i className="fa-solid fa-arrow-up-right-from-square text-[9px]" />
                      </span>
                    </div>
                  </>
                );

                return href ? (
                  <a
                    key={`${course.id}-${idx}`}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={course.title ? `${course.title} — Click to open link` : 'Open Course'}
                    aria-label={course.title ? `Open ${course.title}` : 'Open Popular Course'}
                    className="group relative block shrink-0 w-56 sm:w-64 aspect-video rounded-2xl overflow-hidden border-2 border-white shadow-md hover:border-[#099e4b] transition-transform duration-200 hover:scale-[1.03] bg-zinc-900 cursor-pointer"
                  >
                    {innerCard}
                  </a>
                ) : (
                  <button
                    key={`${course.id}-${idx}`}
                    type="button"
                    title={course.title || 'View Course'}
                    onClick={() => {
                      if (course.title) setSearchQuery(course.title);
                      coursesSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className="group relative block shrink-0 w-56 sm:w-64 aspect-video rounded-2xl overflow-hidden border-2 border-white shadow-md hover:border-[#099e4b] transition-transform duration-200 hover:scale-[1.03] bg-zinc-900 cursor-pointer text-left"
                  >
                    {innerCard}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Courses Section */}
      <main
        id="courses-section"
        ref={coursesSectionRef}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-2 pb-16"
      >
        {/* Categories Filter Bar */}
        {categories.length > 0 && (
          <section id="categories" aria-label="Course Categories" className="mb-6">
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === 'All'
                    ? 'bg-[#099e4b] text-white shadow-md shadow-emerald-600/25'
                    : 'glass-surface sf-title text-[#061f10] hover:border-[#099e4b] hover:text-[#099e4b]'
                }`}
              >
                <i className="fa-solid fa-border-all text-xs" />
                <span>All Courses</span>
              </button>
              {categories.map((cat) => {
                const active = selectedCategory.toLowerCase() === cat.name.toLowerCase();
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? 'bg-[#099e4b] text-white shadow-md shadow-emerald-600/25'
                        : 'glass-surface sf-title text-[#061f10] hover:border-[#099e4b] hover:text-[#099e4b]'
                    }`}
                  >
                    <i className={`${cat.icon || 'fa-solid fa-folder-open'} text-xs`} />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {isFilteredView && (
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display sf-title text-lg sm:text-xl font-black text-[#061f10]">
              <i className="fa-solid fa-filter text-[#099e4b] mr-2" />
              {selectedCategory !== 'All' ? `${selectedCategory} ` : 'Search Results '}
              ({displayedCourses.length})
            </h2>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className="text-xs font-black text-[#099e4b] hover:underline cursor-pointer"
              >
                Show All
              </button>
            )}
          </div>
        )}

        {/* Courses Grid / Blank Card Skeletons / Empty & Error States */}
        {loading || (isFilteredView && searchLoading) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
              <CourseSkeletonCard key={i} />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="glass-surface rounded-3xl p-12 text-center">
            <i className="fa-solid fa-triangle-exclamation text-3xl text-amber-500 mb-3" />
            <h3 className="font-display text-xl font-black text-[#061f10] mb-1">
              Unable to Load Courses
            </h3>
            <p className="text-sm font-bold text-zinc-600 mb-5">{errorMsg}</p>
            <button
              type="button"
              onClick={() => loadPage(currentPage)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#099e4b] text-white text-sm font-black hover:bg-[#061f10] transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-rotate-right" />
              <span>Retry</span>
            </button>
          </div>
        ) : displayedCourses.length === 0 ? (
          <div className="glass-surface rounded-3xl p-12 text-center">
            <i className="fa-solid fa-folder-open text-3xl text-[#099e4b] mb-3" />
            <h3 className="font-display text-xl font-black text-[#061f10] mb-1">
              {trimmedQuery ? 'No Matching Courses Found' : 'No Courses on This Page Yet'}
            </h3>
            <p className="text-sm font-bold text-zinc-600">
              {trimmedQuery
                ? 'Try a different keyword or clear your search.'
                : 'Check another page or join our WhatsApp Channel for new uploads!'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedCourses.map((course, idx) => (
              <CourseCard
                key={course.id}
                course={course}
                index={idx}
                highlighted={highlightedCourseId === course.id}
                onShare={handleShareCourse}
              />
            ))}
          </div>
        )}

        {/* Clean Page Numbers & Next/Prev Arrows Under Courses */}
        {!isFilteredView && pages.length > 1 && (
          <div className="mt-12 flex flex-wrap items-center justify-center gap-2.5">
            {hasPrevPage && (
              <button
                type="button"
                onClick={() => handleSelectPage(pages[activePageIndex - 1].number)}
                aria-label="Previous Page"
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-surface sf-title text-[#061f10] font-black hover:bg-[#061f10] hover:text-white transition-all cursor-pointer shadow-sm"
              >
                <i className="fa-solid fa-arrow-left" />
              </button>
            )}

            {pages.map((p) => {
              const active = p.number === currentPage;
              return (
                <button
                  key={p.number}
                  type="button"
                  onClick={() => handleSelectPage(p.number)}
                  className={`min-w-[44px] h-11 px-3.5 rounded-2xl text-sm font-black tabular-nums transition-all cursor-pointer ${
                    active
                      ? 'bg-[#099e4b] text-white shadow-lg shadow-emerald-600/30 scale-105'
                      : 'glass-surface sf-title text-[#061f10] hover:border-[#099e4b] hover:text-[#099e4b]'
                  }`}
                >
                  {p.number}
                </button>
              );
            })}

            {hasNextPage && (
              <button
                type="button"
                onClick={() => handleSelectPage(pages[activePageIndex + 1].number)}
                aria-label="Next Page"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-2xl bg-[#061f10] text-white text-sm font-black hover:bg-[#099e4b] transition-all cursor-pointer shadow-md"
              >
                <span>Next</span>
                <i className="fa-solid fa-arrow-right" />
              </button>
            )}
          </div>
        )}

        {/* Section: Why choose Arslan Courses */}
        <section id="why-choose" className="mt-20">
          <div className="text-center mb-8">
            <h2 className="font-display sf-title text-2xl sm:text-3xl md:text-4xl font-black text-[#061f10] tracking-tight">
              Why choose Arslan Courses
            </h2>
            <p className="sf-muted text-sm sm:text-base font-semibold text-zinc-600 mt-2 max-w-xl mx-auto">
              Built by learners from Pakistan, for learners everywhere.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: 'fa-solid fa-gift',
                title: '100% free',
                desc: 'Every course is free. No hidden fees, ever.',
              },
              {
                icon: 'fa-solid fa-bolt',
                title: 'Updated content',
                desc: 'Fresh lessons that match today’s market.',
              },
              {
                icon: 'fa-solid fa-seedling',
                title: 'Beginner-friendly',
                desc: 'Clear steps, simple language, no experience needed.',
              },
              {
                icon: 'fa-solid fa-users',
                title: 'Community support',
                desc: 'Ask questions and learn alongside others.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="glass-surface rounded-3xl p-6 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#099e4b] flex items-center justify-center mb-4 text-xl">
                  <i className={item.icon} />
                </div>
                <h3 className="font-display sf-title text-lg font-black text-[#061f10] mb-1.5">
                  {item.title}
                </h3>
                <p className="sf-muted text-sm font-semibold text-zinc-600 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section: How it works */}
        <section id="how-it-works" className="mt-18">
          <div className="text-center mb-8">
            <h2 className="font-display sf-title text-2xl sm:text-3xl md:text-4xl font-black text-[#061f10] tracking-tight">
              How it works
            </h2>
            <p className="sf-muted text-sm sm:text-base font-semibold text-zinc-600 mt-2 max-w-xl mx-auto">
              Three simple steps from curious to confident.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                num: '1',
                title: 'Choose a course',
                desc: 'Browse categories or search for the exact skill you want.',
              },
              {
                num: '2',
                title: 'Learn at your pace',
                desc: 'Watch lessons anytime, on any device, as often as you like.',
              },
              {
                num: '3',
                title: 'Get results',
                desc: 'Apply your skills to land clients, jobs or your own projects.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="glass-surface rounded-3xl p-6 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="w-11 h-11 rounded-full bg-[#099e4b] text-white font-display font-black text-lg flex items-center justify-center mb-4 shadow-md shadow-emerald-600/25">
                  {step.num}
                </div>
                <h3 className="font-display sf-title text-lg font-black text-[#061f10] mb-1.5">
                  {step.title}
                </h3>
                <p className="sf-muted text-sm font-semibold text-zinc-600 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section: Loved by learners */}
        <section id="reviews" className="mt-18">
          <div className="text-center mb-8">
            <h2 className="font-display sf-title text-2xl sm:text-3xl md:text-4xl font-black text-[#061f10] tracking-tight">
              Loved by learners
            </h2>
            <p className="sf-muted text-sm sm:text-base font-semibold text-zinc-600 mt-2 max-w-xl mx-auto">
              Stories from our growing community.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                quote: 'I learned web development here and landed my first client within two months.',
                name: 'Ali R.',
                role: 'Freelance developer, Lahore',
              },
              {
                quote: 'The SEO course was clear and practical. My site traffic has doubled.',
                name: 'Sana K.',
                role: 'Blogger, Karachi',
              },
              {
                quote: 'As a student, I could never afford paid courses. This changed everything.',
                name: 'Hamza M.',
                role: 'CS student, Multan',
              },
            ].map((item) => (
              <figure
                key={item.name}
                className="glass-surface rounded-3xl p-6 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1"
              >
                <p className="sf-title text-sm sm:text-base font-bold text-[#061f10] leading-relaxed mb-4">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <div>
                  <b className="block font-display sf-title text-sm font-black text-[#099e4b]">
                    {item.name}
                  </b>
                  <small className="sf-muted text-xs font-bold text-zinc-500">{item.role}</small>
                </div>
              </figure>
            ))}
          </div>
        </section>

        {/* Section: Frequently asked questions */}
        <section id="faq" className="mt-18">
          <div className="text-center mb-8">
            <h2 className="font-display sf-title text-2xl sm:text-3xl md:text-4xl font-black text-[#061f10] tracking-tight">
              Frequently asked questions
            </h2>
          </div>
          <div className="max-w-3xl mx-auto space-y-3">
            {[
              {
                q: 'Are the courses really free?',
                a: 'Yes. Every course on Arslan Courses is free to access, with no payment required.',
              },
              {
                q: 'Do I need any experience?',
                a: 'No. Most courses start from the basics and are made for beginners.',
              },
              {
                q: 'Can I learn on my phone?',
                a: 'Absolutely. The site and lessons work on phones, tablets and computers.',
              },
              {
                q: 'How do I get new course updates?',
                a: 'Join our WhatsApp Channel for instant updates whenever new free courses are uploaded.',
              },
            ].map((item) => (
              <details
                key={item.q}
                className="group glass-surface rounded-2xl px-5 py-1 transition-all"
              >
                <summary className="sf-title flex items-center justify-between gap-4 py-4 font-display text-sm sm:text-base font-black text-[#061f10] cursor-pointer list-none">
                  <span>{item.q}</span>
                  <i className="fa-solid fa-plus text-[#099e4b] transition-transform duration-200 group-open:rotate-45" />
                </summary>
                <p className="sf-muted pb-4 text-sm font-semibold text-zinc-600 leading-relaxed">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {/* Modern Footer Featuring 3D Orbiting Course Animation */}
      <footer className="bg-[#061f10] text-white border-t-4 border-[#0bc15c] pt-10 pb-8 px-4 sm:px-6 mt-auto">
        <div className="max-w-6xl mx-auto">
          {/* 3D Orbiting Course Icons & Website Center Emblem */}
          <FooterShowcase3D />

          {/* Bottom Brand & CTA Row */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 py-7 border-t border-b border-emerald-500/20 text-center md:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <img
                src="/icons/icon-192x192.png"
                alt="Arslan Courses Emblem"
                className="w-12 h-12 rounded-2xl border border-emerald-400/50 object-cover shadow-md"
              />
              <div>
                <p className="font-display text-base font-black text-white">
                  Arslan Courses — Free Premium Learning Hub
                </p>
                <p className="text-xs sm:text-sm font-medium text-emerald-100/75">
                  High-Quality Educational Resources for Students, Developers &amp; Freelancers.
                </p>
              </div>
            </div>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#099e4b] to-[#0bc15c] text-white font-black text-sm hover:brightness-110 transition-all shadow-lg shadow-emerald-600/30 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <i className="fa-brands fa-whatsapp text-xl" />
              <span>Join WhatsApp Channel</span>
            </a>
          </div>

          {/* Copyright & FTGM Link */}
          <div className="pt-6 flex flex-col items-center justify-center gap-1.5 text-center">
            <p className="font-display text-sm sm:text-base font-black tracking-wide text-white">
              Arslan Courses | 2026 All Rights Reserved.
            </p>
            <p className="text-sm font-bold text-emerald-100/70">
              Designed By{' '}
              <a
                href="https://wa.me/923104882921?text=Hey%20Developer!%20I%20Want%20A%20Website."
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 underline decoration-blue-400 decoration-2 underline-offset-4 font-black hover:text-blue-300 transition-colors"
              >
                FTGM
              </a>
            </p>
          </div>
        </div>
      </footer>

      {/* Circular Animated Floating Action Button (FAB) + Timed Message Bubble */}
      <div className="fixed right-5 bottom-5 sm:right-7 sm:bottom-7 z-40 flex flex-col items-end gap-3">
        <AnimatePresence>
          {showFabBubble && (
            <motion.a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative bg-[#061f10] text-white text-xs sm:text-sm font-black px-4 py-2.5 rounded-2xl border-2 border-[#0bc15c] shadow-xl shadow-emerald-950/30 whitespace-nowrap hover:bg-[#099e4b] transition-colors"
            >
              <span>Click Here For More Courses</span>
              <span
                aria-hidden="true"
                className="absolute -bottom-2 right-5 sm:right-6 w-3.5 h-3.5 rotate-45 bg-[#061f10] border-r-2 border-b-2 border-[#0bc15c]"
              />
            </motion.a>
          )}
        </AnimatePresence>

        <motion.a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Join WhatsApp Channel"
          whileHover={{ scale: 1.08, y: -3 }}
          whileTap={{ scale: 0.94 }}
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center bg-gradient-to-br from-[#0bc15c] to-[#099e4b] text-white border-2 border-white/85 shadow-2xl shadow-emerald-950/35 hover:from-[#061f10] hover:to-[#0c331c] transition-colors"
        >
          <i className="fa-brands fa-whatsapp text-3xl sm:text-[34px]" />
        </motion.a>
      </div>

      {/* Share Course Modal (Fallback when OS native share sheet is unavailable) */}
      <AnimatePresence>
        {shareModalCourse && (() => {
          const shareUrl = getCourseShareUrl(shareModalCourse);
          const encodedUrl = encodeURIComponent(shareUrl);
          const shareText = encodeURIComponent(
            `Check out "${shareModalCourse.title || 'this course'}" on Arslan Courses:`
          );
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-course-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-md p-4"
              onClick={() => setShareModalCourse(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 16 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-2xl p-6 sm:p-7 shadow-2xl border-2 border-emerald-200/90"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setShareModalCourse(null)}
                  aria-label="Close share dialog"
                  className="absolute right-4 top-4 w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
                >
                  <i className="fa-solid fa-xmark text-lg" />
                </button>

                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#061f10] to-[#099e4b] text-white flex items-center justify-center shadow-md shrink-0">
                    <i className="fa-solid fa-share-nodes text-xl" />
                  </div>
                  <div className="min-w-0 pr-6">
                    <h2
                      id="share-course-title"
                      className="font-display text-lg sm:text-xl font-black text-[#061f10] truncate"
                    >
                      Share Course
                    </h2>
                    <p className="text-xs font-bold text-zinc-500 truncate">
                      {shareModalCourse.title}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-2xl border-2 border-zinc-200 bg-zinc-50 p-2 mb-5">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Course share link"
                    className="flex-1 min-w-0 bg-transparent px-2 text-xs sm:text-sm font-bold text-[#061f10] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(shareUrl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#099e4b] text-white text-xs font-black hover:bg-[#061f10] transition-colors cursor-pointer shrink-0"
                  >
                    <i className={`fa-solid ${copiedShareLink ? 'fa-check' : 'fa-copy'}`} />
                    <span>{copiedShareLink ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-2.5">
                  <a
                    href={`https://wa.me/?text=${shareText}%20${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white transition-colors"
                  >
                    <i className="fa-brands fa-whatsapp text-2xl" />
                    <span className="text-[11px] font-black">WhatsApp</span>
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodedUrl}&text=${shareText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl bg-sky-50 hover:bg-sky-500 text-sky-600 hover:text-white transition-colors"
                  >
                    <i className="fa-brands fa-telegram text-2xl" />
                    <span className="text-[11px] font-black">Telegram</span>
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white transition-colors"
                  >
                    <i className="fa-brands fa-facebook text-2xl" />
                    <span className="text-[11px] font-black">Facebook</span>
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 py-3 px-2 rounded-2xl bg-zinc-100 hover:bg-zinc-950 text-zinc-800 hover:text-white transition-colors"
                  >
                    <i className="fa-brands fa-x-twitter text-2xl" />
                    <span className="text-[11px] font-black">Post</span>
                  </a>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Startup WhatsApp Channel Pop-up */}
      <WhatsAppModal
        open={popupOpen}
        title={popupSettings.title}
        description={popupSettings.description}
        whatsappLink={whatsappHref}
        onClose={() => {
          popupDismissedRef.current = true;
          setPopupOpen(false);
        }}
      />

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
};
