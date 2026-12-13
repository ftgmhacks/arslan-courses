import React, { useState } from 'react';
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
