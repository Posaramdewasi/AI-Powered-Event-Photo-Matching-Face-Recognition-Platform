import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, X } from "lucide-react";

export default function TermsModal({ isOpen, onClose, onAccept }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-xl rounded-2xl border border-hairline bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-hairline pb-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-gold" />
                <h2 className="font-display text-2xl font-semibold text-ivory">
                  Biometric Data & Privacy Consent
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-stone hover:text-ivory"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-4 overflow-y-auto pr-2 text-sm leading-relaxed text-stone">
              <section>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ivory">
                  1. Biometric Face Embedding Extraction
                </h3>
                <p className="mt-1">
                  By uploading your reference selfie, you authorize Selfound to process
                  your photograph using facial recognition algorithms (InsightFace) to
                  generate a 512-dimensional mathematical vector representation of your
                  facial features.
                </p>
              </section>

              <section>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ivory">
                  2. Purpose & Strict Isolation
                </h3>
                <p className="mt-1">
                  Your biometric vector is used exclusively to identify and surface photos
                  in which you appear inside events you explicitly join using an invite
                  code or link. Other attendees can never view your matches or query your
                  face embedding.
                </p>
              </section>

              <section>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ivory">
                  3. Data Storage & Retention
                </h3>
                <p className="mt-1">
                  Reference selfies are stored in a private, access-restricted bucket, and
                  event photos remain in the organizer&apos;s Google Drive without
                  redundant platform duplication. You may replace your reference selfie or
                  request account deletion at any time.
                </p>
              </section>

              <section>
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ivory">
                  4. Organizer Contact Visibility
                </h3>
                <p className="mt-1">
                  When you join an event, the event organizer can view your name, email,
                  phone number, join timestamp, and matched photo count within their
                  End-Users Data dashboard.
                </p>
              </section>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-hairline px-4 py-2 text-sm text-stone hover:text-ivory transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onAccept();
                  onClose();
                }}
                className="rounded-lg bg-gold px-5 py-2 text-sm font-medium text-obsidian hover:bg-gold/90 transition-colors"
              >
                I Consent & Agree
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

