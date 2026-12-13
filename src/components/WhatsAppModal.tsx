import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { safeUrl, DEFAULT_WHATSAPP_LINK } from '../lib/firebase';

interface WhatsAppModalProps {
  open: boolean;
  title: string;
  description: string;
  whatsappLink: string;
  onClose: () => void;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  open,
  title,
  description,
  whatsappLink,
  onClose,
}) => {
  const resolvedLink = safeUrl(whatsappLink) || DEFAULT_WHATSAPP_LINK;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-md p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 18 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-2xl p-7 sm:p-8 text-center shadow-2xl border-2 border-emerald-200/80"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="absolute right-4 top-4 w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-xmark text-lg" />
            </button>

            <motion.div
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="mx-auto mb-5 w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 to-green-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30"
            >
              <i className="fa-brands fa-whatsapp text-4xl" />
            </motion.div>

            <h2
              id="wa-modal-title"
              className="font-display text-2xl sm:text-3xl font-black tracking-tight text-zinc-950 mb-2.5"
            >
              {title || 'Join Our WhatsApp Channel'}
            </h2>

            <p className="text-sm sm:text-base font-bold text-zinc-600 leading-relaxed mb-6">
              {description ||
                'Get instant updates whenever new premium courses and exclusive resources are added to Arslan Courses!'}
            </p>

            <div className="flex flex-col gap-3">
              <a
                href={resolvedLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2.5 w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 text-white font-black text-base hover:from-emerald-700 hover:to-green-700 transition-all shadow-lg shadow-emerald-600/25 hover:-translate-y-0.5"
              >
                <i className="fa-brands fa-whatsapp text-xl" />
                <span>Join Now</span>
                <i className="fa-solid fa-arrow-up-right-from-square text-sm" />
              </a>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 px-5 rounded-2xl bg-zinc-100 text-zinc-900 font-extrabold text-sm hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Continue to Courses
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
