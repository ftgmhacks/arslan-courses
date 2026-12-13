import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallHeaderButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [hintToast, setHintToast] = useState<string | null>(null);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    const msg = isIOS
      ? 'Tap Share → Add to Home Screen in Safari to install.'
      : 'Open browser menu (⋮) → Install App to add to home screen.';
    setHintToast(msg);
    window.setTimeout(() => setHintToast(null), 3500);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-xs sm:text-sm font-black tracking-wide hover:bg-emerald-600 transition-all shadow-md hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <i className="fa-solid fa-download text-emerald-400" />
        <span>Install App</span>
      </button>

      <AnimatePresence>
        {hintToast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-bold border border-emerald-500/60 shadow-xl whitespace-nowrap"
          >
            <i className="fa-solid fa-mobile-screen-button text-emerald-400 mr-2" />
            {hintToast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export const PWADropdownPrompt: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [inlineHint, setInlineHint] = useState(false);

  useEffect(() => {
    if (isInstalled || dismissed) return;
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [isInstalled, dismissed]);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setVisible(false);
      }
      return;
    }
    setInlineHint(true);
  };

  return (
    <AnimatePresence>
      {visible && !dismissed && (
        <motion.div
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-30 mx-auto max-w-6xl px-4 pt-3"
        >
          <div className="glass-surface rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-2 border-emerald-400/50 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/icons/icon-192x192.png"
                alt="Arslan Courses Icon"
                className="w-11 h-11 rounded-xl border border-emerald-300 shrink-0 object-cover"
              />
              <div className="min-w-0">
                <p className="font-display font-black text-sm sm:text-base text-zinc-950 truncate">
                  <i className="fa-brands fa-android text-emerald-600 mr-1.5" />
                  Install Arslan Courses App (APK)
                </p>
                <p className="text-xs font-bold text-zinc-600 truncate">
                  {inlineHint
                    ? isIOS
                      ? 'Safari: Tap Share → Add to Home Screen'
                      : 'Chrome: Open menu (⋮) → Install App'
                    : 'Get fast home-screen access to all free premium courses.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setDismissed(true);
                  setVisible(false);
                }}
                className="px-3 py-2 rounded-xl text-xs font-extrabold text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-zinc-950 transition-colors whitespace-nowrap cursor-pointer shadow-sm"
              >
                <i className="fa-solid fa-download" />
                <span>Install App</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-black text-white shadow-lg">
      <i className="fa-solid fa-wifi" />
      <span>Offline Mode — Cached view active</span>
    </div>
  );
};
