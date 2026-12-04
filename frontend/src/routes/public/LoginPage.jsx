import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Lock, Mail } from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";

export default function LoginPage() {
  const { login, isSupabaseConfigured } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectPath = searchParams.get("redirect") || "";
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = await login({ identifier, password });
      if (redirectPath) {
        navigate(redirectPath, { replace: true });
        return;
      }
      const role = result?.user?.role;
      if (role === "super_admin") {
        navigate("/super-admin", { replace: true });
      } else if (role === "organizer") {
        navigate("/organizer", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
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
          transition={{ duration: 0.35 }}
          className="w-full max-w-md rounded-2xl lounge-card p-8 shadow-2xl"
        >
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Private Access</p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-ivory">
            Welcome Back
          </h1>
          <p className="mt-2 text-sm text-stone">
            Sign in with your email or phone number to step into your event galleries.
          </p>

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-lg border border-gold/40 bg-gold/10 px-4 py-2.5 text-xs text-gold">
              Configure <code>frontend/.env</code> with your Supabase keys to enable live
              authentication.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-terracotta/50 bg-terracotta/10 px-4 py-2.5 text-sm text-terracotta">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                Email or Phone Number
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-stone" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or +91 98765 43210"
                  className="w-full rounded-lg border border-hairline bg-obsidian pl-10 pr-3.5 py-2.5 text-sm text-ivory placeholder:text-stone/50 gold-ring"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-stone" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-hairline bg-obsidian pl-10 pr-3.5 py-2.5 text-sm text-ivory placeholder:text-stone/50 gold-ring"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-gold py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
            >
              {submitting ? "Entering..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-hairline pt-5 text-xs text-stone">
            <span>New guest?</span>
            <Link
              to={
                redirectPath
                  ? `/signup?redirect=${encodeURIComponent(redirectPath)}`
                  : "/signup"
              }
              className="text-gold hover:underline"
            >
              Create your face profile →
            </Link>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

