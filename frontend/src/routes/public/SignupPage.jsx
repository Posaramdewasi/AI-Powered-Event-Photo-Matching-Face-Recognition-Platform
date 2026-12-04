import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import PhotoUpload from "../../components/auth/PhotoUpload";
import TermsModal from "../../components/auth/TermsModal";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { authService } from "../../services/authService";

export default function SignupPage() {
  const { login } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectPath = searchParams.get("redirect") || "/";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [facePhoto, setFacePhoto] = useState(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [pollingStatus, setPollingStatus] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (pollingStatus !== "processing") return undefined;

    const interval = setInterval(async () => {
      try {
        const res = await authService.getFaceProfileStatus();
        if (res.status === "ready") {
          setPollingStatus("ready");
          clearInterval(interval);
          setTimeout(() => navigate(redirectPath, { replace: true }), 900);
        } else if (res.status === "failed") {
          setPollingStatus("failed");
          clearInterval(interval);
        }
      } catch {
        // Keep polling gracefully
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [pollingStatus, navigate, redirectPath]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!facePhoto) {
      setError("Please upload a clear reference selfie.");
      return;
    }
    if (!termsAccepted) {
      setTermsOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("full_name", fullName.trim());
      formData.append("email", email.trim());
      formData.append("phone", phone.trim());
      formData.append("password", password);
      formData.append("terms_accepted", "true");
      formData.append("face_photo", facePhoto);

      await authService.signup(formData);
      await login({ identifier: email.trim(), password });
      setPollingStatus("processing");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-lg rounded-2xl lounge-card p-8 shadow-2xl"
        >
          {pollingStatus ? (
            <div className="py-8 text-center space-y-5">
              {pollingStatus === "processing" && (
                <>
                  <Loader2 className="h-10 w-10 mx-auto animate-spin text-gold" />
                  <h2 className="font-display text-3xl text-ivory">
                    Calibrating Your Face Profile
                  </h2>
                  <p className="text-sm text-stone max-w-sm mx-auto">
                    Extracting your private 512-dimensional face signature so every event
                    automatically reveals only your photos.
                  </p>
                </>
              )}

              {pollingStatus === "ready" && (
                <>
                  <CheckCircle2 className="h-10 w-10 mx-auto text-gold" />
                  <h2 className="font-display text-3xl text-ivory">
                    Your Profile Is Ready
                  </h2>
                  <p className="text-sm text-stone">
                    Taking you straight to your event concierge...
                  </p>
                </>
              )}

              {pollingStatus === "failed" && (
                <>
                  <h2 className="font-display text-3xl text-terracotta">
                    Selfie Could Not Be Verified
                  </h2>
                  <p className="text-sm text-stone">
                    We couldn&apos;t detect a clear face in that photo. You can continue to
                    your profile and upload a clearer front-facing selfie.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/profile", { replace: true })}
                    className="rounded-lg bg-gold px-5 py-2.5 text-sm font-medium text-obsidian"
                  >
                    Go to Profile
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs uppercase tracking-[0.2em] text-gold">
                One-Time Onboarding
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold text-ivory">
                Create Face Profile
              </h1>
              <p className="mt-2 text-sm text-stone">
                Upload one clear selfie now — from here on, every event you join reveals
                your photos automatically.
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
                      placeholder="Aarav Mehta"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Phone Number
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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="aarav@example.com"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                    />
                  </div>
                </div>

                <PhotoUpload file={facePhoto} onFileSelect={setFacePhoto} />

                <div className="rounded-xl border border-hairline bg-obsidian/60 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-stone">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        termsAccepted ? "text-gold" : "text-stone"
                      }`}
                    />
                    <span>
                      {termsAccepted
                        ? "Biometric Terms & Conditions accepted."
                        : "Biometric consent is required to extract your face signature."}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTermsOpen(true)}
                    className="shrink-0 rounded-lg border border-gold/50 px-3 py-1.5 text-xs text-gold hover:bg-gold/10 transition-colors"
                  >
                    {termsAccepted ? "Review Terms" : "Read & Accept"}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-gold py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
                >
                  {submitting ? "Creating Account..." : "Create Account & Extract Face ID"}
                </button>
              </form>

              <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4 text-xs text-stone">
                <span>Already have a Selfound profile?</span>
                <Link
                  to={
                    redirectPath !== "/"
                      ? `/login?redirect=${encodeURIComponent(redirectPath)}`
                      : "/login"
                  }
                  className="text-gold hover:underline"
                >
                  Sign In →
                </Link>
              </div>
            </>
          )}
        </motion.div>
      </main>

      <TermsModal
        isOpen={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAccept={() => setTermsAccepted(true)}
      />
    </div>
  );
}

