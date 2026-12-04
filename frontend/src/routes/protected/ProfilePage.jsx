import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import PhotoUpload from "../../components/auth/PhotoUpload";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { authService } from "../../services/authService";
import { userService } from "../../services/userService";

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [newSelfie, setNewSelfie] = useState(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setPhone(user.phone || "");
    }
  }, [user]);

  useEffect(() => {
    if (user?.face_profile_status !== "processing") return undefined;

    const timer = setInterval(async () => {
      try {
        const res = await authService.getFaceProfileStatus();
        if (res.status !== "processing") {
          await refreshProfile();
          clearInterval(timer);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [user?.face_profile_status, refreshProfile]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError("");
    setStatusMessage("");
    setSavingProfile(true);
    try {
      await userService.updateProfile({ full_name: fullName, phone });
      await refreshProfile();
      setStatusMessage("Profile details updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateSelfie = async () => {
    if (!newSelfie) return;
    setError("");
    setStatusMessage("");
    setUploadingPhoto(true);
    try {
      await userService.updateFacePhoto(newSelfie);
      setNewSelfie(null);
      await refreshProfile();
      setStatusMessage("Reference selfie uploaded. Recomputing your face embedding...");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 space-y-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Member Identity</p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-ivory">
            Profile & Face Signature
          </h1>
        </div>

        {error && (
          <div className="rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl lounge-card p-6 space-y-4"
        >
          <h2 className="font-display text-2xl font-semibold text-ivory">
            Account Details
          </h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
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
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                Email
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ""}
                className="w-full rounded-lg border border-hairline bg-obsidian/50 px-3.5 py-2.5 text-sm text-stone cursor-not-allowed"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="flex items-center gap-2 rounded-lg bg-gold px-5 py-2 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl lounge-card p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-ivory">
              Biometric Face Profile
            </h2>
            <span className="flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 text-xs uppercase tracking-wider text-gold">
              {user?.face_profile_status === "processing" && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {user?.face_profile_status || "pending"}
            </span>
          </div>

          <PhotoUpload
            file={newSelfie}
            onFileSelect={setNewSelfie}
            label="Update Reference Selfie"
          />

          <button
            type="button"
            disabled={!newSelfie || uploadingPhoto}
            onClick={handleUpdateSelfie}
            className="rounded-lg border border-gold bg-gold/10 px-5 py-2 text-sm font-medium text-gold hover:bg-gold hover:text-obsidian disabled:opacity-40 transition-colors"
          >
            {uploadingPhoto ? "Uploading..." : "Recompute Face Signature"}
          </button>
        </motion.section>
      </main>
    </div>
  );
}

