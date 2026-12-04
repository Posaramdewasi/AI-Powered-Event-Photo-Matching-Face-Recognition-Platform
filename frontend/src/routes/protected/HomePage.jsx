import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Camera, Sparkles } from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { eventService } from "../../services/eventService";

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [joinedEvents, setJoinedEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    eventService
      .getJoinedEvents()
      .then((data) => {
        if (mounted) setJoinedEvents(data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleQuickJoin = async (e) => {
    e.preventDefault();
    const code = inviteCode.trim().toUpperCase();
    if (code.length !== 6) {
      setError("Enter a 6-character invite code.");
      return;
    }
    setError("");
    setJoining(true);
    try {
      const res = await eventService.joinEvent(code);
      navigate(`/events/${res.event_id}/gallery`);
    } catch (err) {
      setError(err.message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 space-y-10">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl lounge-card p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8"
        >
          <div className="space-y-2 max-w-xl">
            <p className="text-xs uppercase tracking-[0.2em] text-gold">
              Personal Photo Concierge
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-ivory">
              Welcome, {user?.full_name?.split(" ")[0] || "Guest"}
            </h1>
            <p className="text-sm text-stone leading-relaxed">
              Enter a 6-character event code below to reveal every photograph of you, or
              revisit one of your joined galleries.
            </p>
            <div className="pt-1 flex items-center gap-2 text-xs">
              <span className="text-stone">Face Profile Status:</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 uppercase tracking-wider ${
                  user?.face_profile_status === "ready"
                    ? "border-gold/40 bg-gold/10 text-gold"
                    : user?.face_profile_status === "failed"
                      ? "border-terracotta/50 bg-terracotta/10 text-terracotta"
                      : "border-hairline text-stone"
                }`}
              >
                {user?.face_profile_status || "pending"}
              </span>
              {user?.face_profile_status !== "ready" && (
                <Link to="/profile" className="text-gold hover:underline">
                  Update selfie →
                </Link>
              )}
            </div>
          </div>

          <form
            onSubmit={handleQuickJoin}
            className="w-full max-w-sm space-y-3 rounded-xl border border-hairline bg-obsidian/70 p-5"
          >
            <label className="block text-xs uppercase tracking-wider text-stone">
              Join New Event
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="761786"
                className="flex-1 rounded-lg border border-hairline bg-surface px-3.5 py-2.5 font-mono text-base tracking-[0.25em] text-gold uppercase gold-ring tabular-nums"
              />
              <button
                type="submit"
                disabled={joining}
                className="flex items-center gap-1.5 rounded-lg bg-gold px-4 py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
              >
                <Sparkles className="h-4 w-4" />
                {joining ? "..." : "Join"}
              </button>
            </div>
            {error && <p className="text-xs text-terracotta">{error}</p>}
          </form>
        </motion.section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-3xl font-semibold text-ivory">
              Your Event Galleries
            </h2>
            <span className="text-xs font-mono text-stone tabular-nums">
              {joinedEvents.length} joined
            </span>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-40 rounded-xl shimmer-skeleton" />
              ))}
            </div>
          ) : joinedEvents.length === 0 ? (
            <div className="rounded-2xl lounge-card p-10 text-center">
              <Camera className="h-8 w-8 mx-auto text-gold/70" />
              <p className="mt-3 font-display text-2xl text-ivory">
                No Events Joined Yet
              </p>
              <p className="mt-1 text-sm text-stone">
                Ask your event host for their 6-character code or QR link to get started.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {joinedEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}/gallery`}
                  className="group rounded-xl lounge-card p-6 hover:border-gold/50 transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-gold">
                        {ev.status}
                      </span>
                      <span className="font-mono text-xs text-stone tabular-nums">
                        {ev.matched_photos_count} photos
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-2xl font-semibold text-ivory group-hover:text-gold transition-colors">
                      {ev.name}
                    </h3>
                    {ev.description && (
                      <p className="mt-1 text-xs text-stone line-clamp-2">
                        {ev.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-hairline pt-3 text-xs text-stone">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Expires {new Date(ev.expires_at).toLocaleDateString()}
                    </span>
                    <span className="flex items-center gap-1 text-gold">
                      View <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

