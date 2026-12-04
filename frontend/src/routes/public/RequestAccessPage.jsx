import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Send } from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { userService } from "../../services/userService";

export default function RequestAccessPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [estimatedEvents, setEstimatedEvents] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await userService.submitOrganizerRequest({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        company_name: companyName.trim() || null,
        estimated_events: Number(estimatedEvents) || 1,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg rounded-2xl lounge-card p-8 shadow-2xl"
        >
          {submitted ? (
            <div className="py-8 text-center space-y-4">
              <CheckCircle2 className="h-11 w-11 mx-auto text-gold" />
              <h1 className="font-display text-3xl font-semibold text-ivory">
                Application Received
              </h1>
              <p className="text-sm text-stone max-w-md mx-auto">
                Our team is reviewing your request. Once approved, you&apos;ll receive a
                custom Razorpay payment link to activate your organizer event quota.
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs uppercase tracking-[0.2em] text-gold">
                Organizer Studio
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-ivory">
                Request Organizer Access
              </h1>
              <p className="mt-2 text-sm text-stone">
                Connect your Google Drive event folders and deliver curated AI photo
                galleries to every guest effortlessly.
              </p>

              {error && (
                <div className="mt-4 rounded-lg border border-terracotta/50 bg-terracotta/10 px-4 py-2.5 text-sm text-terracotta">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Rhea Kapoor"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Company / Studio
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Atelier Frame Studio"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="rhea@atelierframe.com"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                    Estimated Number of Events
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={estimatedEvents}
                    onChange={(e) => setEstimatedEvents(e.target.value)}
                    className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gold py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? "Submitting Request..." : "Submit Access Request"}
                </button>
              </form>
            </>
          )}
        </motion.div>
      </main>
    </div>
  );
}

