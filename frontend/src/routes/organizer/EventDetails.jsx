import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import {
  ArrowLeft,
  CalendarPlus,
  Copy,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { eventService } from "../../services/eventService";

export default function EventDetails() {
  const { id: eventId } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [invite, setInvite] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [requestedDays, setRequestedDays] = useState(7);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [evData, analyticsData, inviteData] = await Promise.all([
        eventService.getEventById(eventId),
        eventService.getAnalytics(eventId),
        eventService.getOrCreateInvite(eventId),
      ]);
      setEvent(evData);
      setAnalytics(analyticsData);
      setInvite(inviteData);

      if (inviteData?.join_url) {
        const dataUrl = await QRCode.toDataURL(inviteData.join_url, {
          width: 220,
          margin: 2,
          color: { dark: "#0A0A0A", light: "#F5F5F0" },
        });
        setQrDataUrl(dataUrl);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleRetrySync = async () => {
    setError("");
    setNotice("");
    try {
      await eventService.retryEventSync(eventId);
      setNotice("Triggered ML Drive re-sync.");
      await loadDetails();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExtensionSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await eventService.requestExtension(eventId, {
        requested_days: Number(requestedDays) || 7,
        reason: reason.trim() || null,
      });
      setReason("");
      setNotice("Extension request submitted to Super Admin.");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this event? Guests will lose gallery access.")) return;
    try {
      await eventService.deleteEvent(eventId);
      navigate("/organizer", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/organizer"
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-stone hover:text-gold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Organizer Studio
            </Link>
            <h1 className="mt-2 font-display text-4xl font-semibold text-ivory">
              {event?.name || "Event Details"}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleRetrySync}
              className="flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-xs uppercase tracking-wider text-ivory hover:border-gold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry ML Sync
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex items-center gap-1.5 rounded-lg border border-terracotta/50 px-3.5 py-2 text-xs uppercase tracking-wider text-terracotta hover:bg-terracotta/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="h-56 rounded-2xl shimmer-skeleton" />
        ) : (
          <>
            {/* Analytics Row */}
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl lounge-card p-5">
                <p className="text-xs uppercase tracking-wider text-stone">Status</p>
                <p className="mt-1 text-lg font-medium uppercase text-gold">
                  {event?.status}
                </p>
              </div>
              <div className="rounded-xl lounge-card p-5">
                <p className="text-xs uppercase tracking-wider text-stone">Photos Indexed</p>
                <p className="mt-1 font-mono text-2xl text-ivory tabular-nums">
                  {analytics?.photos_processed ?? 0}
                </p>
              </div>
              <div className="rounded-xl lounge-card p-5">
                <p className="text-xs uppercase tracking-wider text-stone">
                  Attendees Joined
                </p>
                <p className="mt-1 font-mono text-2xl text-ivory tabular-nums">
                  {analytics?.attendees_joined ?? 0}
                </p>
              </div>
              <div className="rounded-xl lounge-card p-5">
                <p className="text-xs uppercase tracking-wider text-stone">Total Matches</p>
                <p className="mt-1 font-mono text-2xl text-gold tabular-nums">
                  {analytics?.total_matches ?? 0}
                </p>
              </div>
            </div>

            {event?.sync_error && (
              <div className="rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-xs text-terracotta">
                Last Sync Error: {event.sync_error}
              </div>
            )}

            {/* Invite Code + QR Code */}
            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl lounge-card p-6 space-y-4">
                <h2 className="font-display text-2xl font-semibold text-ivory">
                  Guest Invite & QR Code
                </h2>
                <div className="flex items-center gap-5">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt="Event join QR code"
                      className="h-32 w-32 rounded-xl border border-hairline bg-ivory p-1"
                    />
                  )}
                  <div className="space-y-3 flex-1 min-w-0">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-stone">
                        6-Character Code
                      </p>
                      <p className="font-mono text-3xl tracking-[0.25em] text-gold tabular-nums">
                        {invite?.invite_code}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(invite?.join_url || "");
                        setNotice("Copied direct join URL.");
                      }}
                      className="flex items-center gap-2 rounded-lg border border-hairline bg-obsidian px-3.5 py-2 text-xs text-ivory hover:border-gold"
                    >
                      <Copy className="h-3.5 w-3.5 text-gold" />
                      Copy Direct Join Link
                    </button>
                  </div>
                </div>
              </section>

              {/* Extension Request */}
              <section className="rounded-2xl lounge-card p-6 space-y-4">
                <h2 className="font-display text-2xl font-semibold text-ivory flex items-center gap-2">
                  <CalendarPlus className="h-5 w-5 text-gold" />
                  Request Event Extension
                </h2>
                <p className="text-xs text-stone">
                  Current expiration:{" "}
                  <span className="font-mono text-ivory">
                    {event?.expires_at
                      ? new Date(event.expires_at).toLocaleString()
                      : "—"}
                  </span>
                </p>

                <form onSubmit={handleExtensionSubmit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="number"
                      min="1"
                      max="365"
                      required
                      value={requestedDays}
                      onChange={(e) => setRequestedDays(e.target.value)}
                      placeholder="Days"
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring tabular-nums"
                    />
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason (optional)"
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-gold px-4 py-2 text-xs font-medium uppercase tracking-wider text-obsidian hover:bg-gold/90"
                  >
                    Submit Extension Request
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

