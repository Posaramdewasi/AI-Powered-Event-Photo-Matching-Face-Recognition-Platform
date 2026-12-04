import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Layers, X } from "lucide-react";
import { adminService } from "../../services/adminService";

export default function OrganizerDetailsModal({ organizerId, onClose, onUpdated }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [eventCap, setEventCap] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [status, setStatus] = useState("active");

  useEffect(() => {
    if (!organizerId) return undefined;
    let mounted = true;
    setLoading(true);
    setError("");

    adminService
      .getOrganizerDashboard(organizerId)
      .then((res) => {
        if (!mounted) return;
        setData(res);
        setEventCap(res.organizer.event_cap ?? "");
        setExpiresAt(
          res.organizer.subscription_expires_at
            ? res.organizer.subscription_expires_at.slice(0, 10)
            : ""
        );
        setStatus(res.organizer.subscription_status || "active");
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [organizerId]);

  if (!organizerId) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await adminService.updateOrganizerSubscription(organizerId, {
        event_cap: eventCap === "" ? null : Number(eventCap),
        subscription_expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        subscription_status: status,
      });
      if (onUpdated) onUpdated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="w-full max-w-2xl rounded-2xl border border-hairline bg-surface p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between border-b border-hairline pb-4">
            <h2 className="font-display text-2xl font-semibold text-ivory">
              Organizer Subscription & Events
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-stone hover:text-ivory"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {loading ? (
            <div className="py-10 space-y-3">
              <div className="h-6 w-1/2 rounded shimmer-skeleton" />
              <div className="h-24 w-full rounded shimmer-skeleton" />
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {error && (
                <div className="rounded-lg border border-terracotta/50 bg-terracotta/10 px-4 py-2.5 text-sm text-terracotta">
                  {error}
                </div>
              )}

              {data?.organizer && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-hairline bg-obsidian/60 p-4 text-sm">
                    <div>
                      <p className="text-xs text-stone">Organizer</p>
                      <p className="font-medium text-ivory">{data.organizer.full_name}</p>
                      <p className="text-xs text-stone">{data.organizer.email}</p>
                    </div>
                    <div className="flex items-center gap-4 sm:justify-end">
                      <div className="text-right">
                        <p className="text-xs text-stone">Events Used</p>
                        <p className="font-mono tabular-nums text-lg text-gold">
                          {data.organizer.events_used} / {data.organizer.event_cap ?? "∞"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleSave} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                          Event Cap
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={eventCap}
                          onChange={(e) => setEventCap(e.target.value)}
                          placeholder="Unlimited"
                          className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                        />
                      </div>

                      <div>
                        <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                          Subscription Expiry
                        </label>
                        <input
                          type="date"
                          value={expiresAt}
                          onChange={(e) => setExpiresAt(e.target.value)}
                          className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                        />
                      </div>

                      <div>
                        <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                          Status
                        </label>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                          className="w-full rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                        >
                          <option value="active">active</option>
                          <option value="suspended">suspended</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-gold px-5 py-2 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
                      >
                        {saving ? "Saving..." : "Save Subscription"}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    <h3 className="font-sans text-xs uppercase tracking-wider text-stone flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-gold" />
                      Organizer Events ({data.events?.length || 0})
                    </h3>
                    {data.events?.length ? (
                      <div className="divide-y divide-hairline rounded-xl border border-hairline bg-obsidian/40">
                        {data.events.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between px-4 py-2.5 text-sm"
                          >
                            <div>
                              <p className="font-medium text-ivory">{ev.name}</p>
                              <p className="text-xs text-stone flex items-center gap-1.5">
                                <Calendar className="h-3 w-3" />
                                Expires {new Date(ev.expires_at).toLocaleDateString()}
                              </p>
                            </div>
                            <span className="rounded-full border border-hairline px-2.5 py-0.5 text-xs text-gold">
                              {ev.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-stone">No events created yet.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

