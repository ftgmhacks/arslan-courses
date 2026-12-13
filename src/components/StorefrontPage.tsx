import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import {
  db,
  DEFAULT_POPUP_SETTINGS,
  DEFAULT_WHATSAPP_LINK,
  MAX_COURSES_PER_PAGE,
  safeUrl,
  fetchTotalCourseCount,
  fetchPagesConfig,
  fetchCoursesForPage,
  fetchAllCoursesForSearch,
  type CourseItem,
  type PageConfig,
  type PopupSettings,
} from '../lib/firebase';
import {
  PWAInstallHeaderButton,
  PWADropdownPrompt,
  OfflineIndicator,
} from './PWAInstallBanner';
import { WhatsAppModal } from './WhatsAppModal';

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

interface CourseCardProps {
  course: CourseItem;
  index: number;
}

const CourseCard: React.FC<CourseCardProps> = ({ course, index }) => {
  const [imgError, setImgError] = useState(false);
  const validImg = safeUrl(course.imageUrl);
  const validCourseLink = safeUrl(course.courseLink) || '#';

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.045, 0.28), ease: [0.16, 1, 0.3, 1] }}
      className="group glass-surface rounded-3xl p-4 flex flex-col transition-all duration-200 hover:-translate-y-1.5 hover:shadow-2xl hover:border-emerald-400"
    >
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-zinc-900 mb-4 shadow-sm">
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
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-900 via-emerald-950 to-zinc-900 text-emerald-400 p-4 text-center">
            <i className="fa-solid fa-graduation-cap text-3xl" />
            <span className="font-display font-black text-xs tracking-wide text-white/95 line-clamp-2">
              {course.title || 'Arslan Courses'}
            </span>
          </div>
        )}
      </div>

      <div className="px-1.5 pb-1 flex flex-col flex-1">
        <h3 className="font-display text-lg sm:text-xl font-black tracking-tight text-zinc-950 leading-snug mb-2 group-hover:text-emerald-700 transition-colors">
          {course.title || 'Untitled Course'}
        </h3>

        {course.description && course.description.trim() !== '' && (
          <p className="text-sm font-semibold text-zinc-600 leading-relaxed line-clamp-3 mb-5">
            {course.description.trim()}
          </p>
        )}

        <div className="mt-auto pt-2">
          <a
            href={validCourseLink}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl bg-zinc-950 text-white font-black text-sm sm:text-base hover:bg-gradient-to-r hover:from-emerald-600 hover:to-green-600 transition-all shadow-md"
          >
            <i className="fa-solid fa-bolt text-emerald-400 group-hover:text-white transition-colors" />
            <span>Get Course Now</span>
            <i className="fa-solid fa-arrow-right text-sm transition-transform duration-200 group-hover:translate-x-1" />
          </a>
        </div>
      </div>
    </motion.article>
  );
};

export const StorefrontPage: React.FC = () => {
  const [totalCoursesCount, setTotalCoursesCount] = useState<number>(0);
  const [pages, setPages] = useState<PageConfig[]>([{ number: 1, title: 'Page 1' }]);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [pageCourses, setPageCourses] = useState<CourseItem[]>([]);
  const [searchCache, setSearchCache] = useState<CourseItem[] | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [popupSettings, setPopupSettings] = useState<PopupSettings>(DEFAULT_POPUP_SETTINGS);
  const [popupOpen, setPopupOpen] = useState<boolean>(false);
  const popupDismissedRef = useRef<boolean>(false);

  const coursesSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    document.title = 'Arslan Courses CV — Free Premium Courses | ArslanCourses.cv';
  }, []);

  // Startup popup & live WhatsApp settings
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

    const unsubPopup = onSnapshot(doc(db, 'settings', 'popup'), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<PopupSettings>;
      setPopupSettings((prev) => ({
        enabled: data.enabled !== undefined ? data.enabled : prev.enabled,
        title: data.title || prev.title,
        description: data.description !== undefined ? data.description : prev.description,
        whatsappLink: safeUrl(data.whatsappLink) || prev.whatsappLink || DEFAULT_WHATSAPP_LINK,
      }));
    });

    return () => {
      active = false;
      unsubPopup();
    };
  }, []);

  // Load total live count + configured pages once on mount
  useEffect(() => {
    let active = true;

    async function initMeta() {
      const [count, configuredPages] = await Promise.all([
        fetchTotalCourseCount(),
        fetchPagesConfig(),
      ]);
      if (!active) return;
      setTotalCoursesCount(count);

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

  // Fetch max 10 courses for active page
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg('');

    fetchCoursesForPage(currentPage)
      .then((items) => {
        if (!active) return;
        setPageCourses(items);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error loading page courses:', err);
        if (!active) return;
        setErrorMsg('Unable to load courses right now. Please check your connection and refresh.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentPage]);

  // Lazy-load all courses only when searching
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || searchCache !== null) return;

    let active = true;
    setLoading(true);

    fetchAllCoursesForSearch()
      .then((all) => {
        if (!active) return;
        setSearchCache(all);
        setTotalCoursesCount(all.length);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchQuery, searchCache]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const displayedCourses = useMemo(() => {
    if (!trimmedQuery) return pageCourses;
    const pool = searchCache ?? pageCourses;
    return pool.filter((c) => {
      const t = (c.title || '').toLowerCase();
      const d = (c.description || '').toLowerCase();
      return t.includes(trimmedQuery) || d.includes(trimmedQuery);
    });
  }, [trimmedQuery, pageCourses, searchCache]);

  const handleSelectPage = (pageNum: number) => {
    if (pageNum === currentPage) return;
    setCurrentPage(pageNum);
    coursesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const whatsappHref = safeUrl(popupSettings.whatsappLink) || DEFAULT_WHATSAPP_LINK;
  const activePageIndex = pages.findIndex((p) => p.number === currentPage);
  const hasPrevPage = activePageIndex > 0;
  const hasNextPage = activePageIndex >= 0 && activePageIndex < pages.length - 1;

  return (
    <div className="min-h-screen flex flex-col relative bg-[#EEF3EF] bg-grid-dots text-zinc-950">
      {/* Ambient Animated Background Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <motion.div
          animate={{ x: [0, 30, 0], y: [0, 20, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-emerald-400/20 blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -25, 0], y: [0, -20, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-10 -left-24 w-96 h-96 rounded-full bg-green-500/15 blur-3xl"
        />
      </div>

      {/* Fully Extended Header with Arslan.png Anchored Left-to-Center */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
          <a
            href="/"
            className="flex-1 min-w-0 flex items-center focus-visible:outline-none rounded-xl"
          >
            <img
              src="/assets/aistudio/arslan_520ea747.png"
              alt="Arslan Courses"
              className="w-full max-w-[420px] sm:max-w-[540px] md:max-w-[620px] h-12 sm:h-16 md:h-[72px] object-contain object-left"
            />
          </a>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Channel"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-black hover:bg-emerald-700 transition-all shadow-sm whitespace-nowrap"
            >
              <i className="fa-brands fa-whatsapp text-base" />
              <span>Channel</span>
            </a>
            <PWAInstallHeaderButton />
          </div>
        </div>
      </header>

      {/* 10-Second Slide-down Install App (APK) Prompt */}
      <PWADropdownPrompt />

      {/* Pure Urdu Bismillah Calligraphy Banner Under Header */}
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-2">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="glass-surface rounded-2xl px-5 py-3.5 text-center border border-emerald-200/80"
        >
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu text-2xl sm:text-3xl md:text-4xl font-bold text-zinc-950 leading-[2.35]"
          >
            بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
          </p>
        </motion.div>
      </div>

      {/* High-Impact Bold Dark-Glass Hero Container */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="glass-dark rounded-3xl px-6 py-9 sm:px-12 sm:py-12 text-center text-white relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[240px] bg-emerald-500/20 blur-3xl rounded-full"
          />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 font-display text-sm sm:text-base font-black tracking-[0.2em] uppercase text-emerald-400 mb-3">
              <i className="fa-solid fa-crown text-amber-400" />
              <span>ARSLAN COURSES</span>
              <i className="fa-solid fa-circle-check text-sky-400" />
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08] max-w-4xl mx-auto text-balance mb-5">
              Explore{' '}
              <span className="text-emerald-400 tabular-nums drop-shadow-[0_0_20px_rgba(74,222,128,0.35)]">
                {totalCoursesCount}+
              </span>{' '}
              Plus Premium Courses
            </h1>

            <p className="text-sm sm:text-base font-bold text-zinc-300 max-w-2xl mx-auto leading-relaxed mb-7">
              Welcome to Free Premium Courses | Arslan Pakistan&apos;s Most Trusted Learning Hub!
              We provide High-Quality Educational Resources for Students, Developers &amp;
              Freelancers.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8 text-xs sm:text-sm font-extrabold text-zinc-200">
              <span className="inline-flex items-center gap-2">
                <i className="fa-solid fa-graduation-cap text-emerald-400 text-base" />
                <span>100% Free Access</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <i className="fa-solid fa-bolt text-amber-400 text-base" />
                <span>Instant Course Links</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <i className="fa-solid fa-shield-halved text-sky-400 text-base" />
                <span>Verified Learning Hub</span>
              </span>
            </div>
          </div>
        </motion.div>

        {/* Bold Modern Search Bar Under Hero Container */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6 max-w-2xl mx-auto"
        >
          <div className="relative glass-surface rounded-2xl flex items-center border-2 border-white/90 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/20 transition-all shadow-lg">
            <i className="fa-solid fa-magnifying-glass text-emerald-600 text-lg ml-5 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search premium courses by title or skill..."
              aria-label="Search courses"
              className="w-full bg-transparent py-4 pl-3.5 pr-12 text-sm sm:text-base font-extrabold text-zinc-950 placeholder:text-zinc-400 placeholder:font-bold focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 w-8 h-8 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-200/70 transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-base" />
              </button>
            )}
          </div>
        </motion.div>
      </section>

      {/* Main Courses Section (Clean — NO ugly Page 1 header text!) */}
      <main
        id="courses-section"
        ref={coursesSectionRef}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-2 pb-20"
      >
        {trimmedQuery && (
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-black text-zinc-950">
              <i className="fa-solid fa-filter text-emerald-600 mr-2" />
              Search Results ({displayedCourses.length})
            </h2>
          </div>
        )}

        {/* Courses Grid / Blank Card Skeletons / Empty & Error States */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
              <CourseSkeletonCard key={i} />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="glass-surface rounded-3xl p-12 text-center">
            <i className="fa-solid fa-triangle-exclamation text-3xl text-amber-500 mb-3" />
            <h3 className="font-display text-xl font-black text-zinc-950 mb-1">
              Unable to Load Courses
            </h3>
            <p className="text-sm font-bold text-zinc-600">{errorMsg}</p>
          </div>
        ) : displayedCourses.length === 0 ? (
          <div className="glass-surface rounded-3xl p-12 text-center">
            <i className="fa-solid fa-folder-open text-3xl text-emerald-600 mb-3" />
            <h3 className="font-display text-xl font-black text-zinc-950 mb-1">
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
              <CourseCard key={course.id} course={course} index={idx} />
            ))}
          </div>
        )}

        {/* Clean Page Numbers & Next/Prev Arrows ONLY Under Courses */}
        {!trimmedQuery && pages.length > 1 && (
          <div className="mt-12 flex flex-wrap items-center justify-center gap-2.5">
            {hasPrevPage && (
              <button
                type="button"
                onClick={() => handleSelectPage(pages[activePageIndex - 1].number)}
                aria-label="Previous Page"
                className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-surface text-zinc-900 font-black hover:bg-zinc-950 hover:text-white transition-all cursor-pointer shadow-sm"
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
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 scale-105'
                      : 'glass-surface text-zinc-900 hover:border-emerald-500 hover:text-emerald-700'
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
                className="inline-flex items-center gap-2 h-11 px-5 rounded-2xl bg-zinc-950 text-white text-sm font-black hover:bg-emerald-600 transition-all cursor-pointer shadow-md"
              >
                <span>Next</span>
                <i className="fa-solid fa-arrow-right" />
              </button>
            )}
          </div>
        )}
      </main>

      {/* Stylish Modern Dark-Glass Footer */}
      <footer className="relative bg-zinc-950 text-white border-t-4 border-emerald-500 mt-auto overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 right-10 w-80 h-80 bg-emerald-600/15 blur-3xl rounded-full"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center pb-9 border-b border-zinc-800/90">
            <div className="md:col-span-7 space-y-3 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-3">
                <img
                  src="/icons/icon-192x192.png"
                  alt="Arslan Courses Emblem"
                  className="w-12 h-12 rounded-2xl border border-emerald-400/50 object-cover shadow-md"
                />
                <div className="bg-white/95 rounded-xl px-3 py-1.5 inline-flex items-center">
                  <img
                    src="/assets/aistudio/arslan_520ea747.png"
                    alt="Arslan Courses"
                    className="h-8 w-auto object-contain"
                  />
                </div>
              </div>
              <p className="text-sm sm:text-base font-bold text-zinc-300 max-w-xl mx-auto md:mx-0 leading-relaxed">
                Arslan Pakistan&apos;s Most Trusted Learning Hub! Free high-quality educational
                resources for Students, Developers &amp; Freelancers.
              </p>
            </div>

            <div className="md:col-span-5 flex flex-col sm:flex-row md:flex-col lg:flex-row items-center md:items-end lg:items-center justify-center md:justify-end gap-3">
              <a
                href="#courses-section"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-zinc-900 border border-zinc-700 text-white font-black text-sm hover:border-emerald-500 hover:text-emerald-400 transition-all whitespace-nowrap"
              >
                <i className="fa-solid fa-layer-group" />
                <span>Browse Courses</span>
              </a>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 text-white font-black text-sm hover:from-emerald-500 hover:to-green-400 transition-all shadow-lg shadow-emerald-600/30 hover:-translate-y-0.5 whitespace-nowrap"
              >
                <i className="fa-brands fa-whatsapp text-xl" />
                <span>Join WhatsApp Channel</span>
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col items-center justify-center gap-2 text-center">
            <p className="font-display text-sm sm:text-base font-black tracking-wide text-white">
              Arslan Courses | 2026 All Rights Reserved.
            </p>
            <p className="text-sm font-bold text-zinc-400">
              Website By{' '}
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

      {/* Bold Animated Floating Action Button (FAB) */}
      <motion.a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Join WhatsApp Channel"
        whileHover={{ scale: 1.06, y: -3 }}
        whileTap={{ scale: 0.96 }}
        className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-40 inline-flex items-center gap-2.5 px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 text-white font-black text-sm border-2 border-white/80 shadow-2xl shadow-emerald-950/35 hover:from-zinc-950 hover:to-zinc-900 transition-colors"
      >
        <i className="fa-brands fa-whatsapp text-2xl" />
        <span className="hidden sm:inline">WhatsApp Channel</span>
      </motion.a>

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
