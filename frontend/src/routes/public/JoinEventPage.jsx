import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, KeyRound, Sparkles } from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { eventService } from "../../services/eventService";

export default function JoinEventPage() {
  const { code: paramCode } = useParams();
  const { isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();

  const [inviteCode, setInviteCode] = useState((paramCode || "").toUpperCase());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleJoin = useCallback(
    async (codeToUse) => {
      const normalized = (codeToUse || "").trim().toUpperCase();
      if (normalized.length !== 6) {
        setError("Please enter a valid 6-character invite code.");
        return;
      }

      setError("");
      setSubmitting(true);
      try {
        const res = await eventService.joinEvent(normalized);
        navigate(`/events/${res.event_id}/gallery`, { replace: true });
      } catch (err) {
        setError(err.message);
      } finally {
        setSubmitting(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    if (paramCode) {
      setInviteCode(paramCode.toUpperCase());
    }
  }, [paramCode]);

  useEffect(() => {
    if (!loading && isAuthenticated && paramCode && paramCode.trim().length === 6) {
      handleJoin(paramCode);
    }
  }, [loading, isAuthenticated, paramCode, handleJoin]);

  const currentRedirect = paramCode ? `/join/${paramCode}` : "/join";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md rounded-2xl lounge-card p-8 shadow-2xl text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-obsidian text-gold">
            <KeyRound className="h-5 w-5" />
          </div>

          <h1 className="mt-4 font-display text-4xl font-semibold text-ivory">
            Enter Private Gallery
          </h1>
          <p className="mt-2 text-sm text-stone">
            Input your 6-character event code to reveal every photograph featuring you.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-terracotta/50 bg-terracotta/10 px-4 py-2.5 text-sm text-terracotta text-left">
              {error}
            </div>
          )}

          {!loading && !isAuthenticated ? (
            <div className="mt-6 space-y-4">
              {inviteCode && (
                <div className="rounded-xl border border-gold/30 bg-obsidian/70 py-3 px-4">
                  <p className="text-xs uppercase tracking-wider text-stone">Event Code</p>
                  <p className="mt-1 font-mono text-2xl tracking-[0.3em] text-gold tabular-nums">
                    {inviteCode}
                  </p>
                </div>
              )}

              <p className="text-xs text-stone">
                Sign in or create your one-time face profile to match against this event.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  to={`/login?redirect=${encodeURIComponent(currentRedirect)}`}
                  className="rounded-lg border border-hairline bg-obsidian py-2.5 text-sm text-ivory hover:border-gold/60 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to={`/signup?redirect=${encodeURIComponent(currentRedirect)}`}
                  className="rounded-lg bg-gold py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 transition-colors"
                >
                  Create Face Profile
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoin(inviteCode);
              }}
              className="mt-6 space-y-4"
            >
              <input
                type="text"
                maxLength={6}
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="w-full rounded-xl border border-hairline bg-obsidian px-4 py-3.5 text-center font-mono text-2xl tracking-[0.35em] text-gold placeholder:text-stone/40 uppercase gold-ring tabular-nums"
              />

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-gold py-3 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
              >
                <Sparkles className="h-4 w-4" />
                {submitting ? "Matching Your Photos..." : "Reveal My Photos"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  );
}

