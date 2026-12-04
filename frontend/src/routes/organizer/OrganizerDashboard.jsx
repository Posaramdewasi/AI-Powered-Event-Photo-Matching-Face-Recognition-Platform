import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Copy,
  Download,
  ExternalLink,
  FolderPlus,
  RefreshCw,
  Users,
} from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { eventService } from "../../services/eventService";
import { userService } from "../../services/userService";

export default function OrganizerDashboard() {
  const { user, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState("events");
  const [events, setEvents] = useState([]);
  const [endUsers, setEndUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create event form state
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [driveUrl, setDriveUrl] = useState("");
  const [expiresHours, setExpiresHours] = useState(72);
  const [creating, setCreating] = useState(false);

  // Renewal request state
  const [showRenewal, setShowRenewal] = useState(false);
  const [requestedEvents, setRequestedEvents] = useState(10);
  const [renewalNotes, setRenewalNotes] = useState("");
  const [submittingRenewal, setSubmittingRenewal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [evList, attendeeList] = await Promise.all([
        eventService.getOrganizerEvents(),
        userService.getOrganizerEndUsers(),
      ]);
      setEvents(evList || []);
      setEndUsers(attendeeList || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setCreating(true);
    try {
      const created = await eventService.createEvent({
        name: name.trim(),
        description: description.trim() || null,
        drive_folder_url: driveUrl.trim(),
        expires_in_hours: Number(expiresHours) || 72,
      });
      setName("");
      setDescription("");
      setDriveUrl("");
      setShowCreate(false);
      setNotice(
        `Event "${created.name}" created (Code: ${created.invite_code}). Background face indexing started.`
      );
      await Promise.all([loadData(), refreshProfile()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitRenewal = async (e) => {
    e.preventDefault();
    setSubmittingRenewal(true);
    setError("");
    try {
      await userService.submitRenewalRequest({
        requested_events: Number(requestedEvents) || 5,
        notes: renewalNotes.trim() || null,
      });
      setShowRenewal(false);
      setRenewalNotes("");
      setNotice("Quota top-up / renewal request submitted to Super Admin.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingRenewal(false);
    }
  };

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setNotice(`Copied invite code ${code} to clipboard.`);
  };

  const handleExportCsv = () => {
    const headers = ["Name", "Email", "Phone", "Event", "Joined At", "Matched Photos"];
    const rows = endUsers.map((u) => [
      `"${(u.full_name || "").replace(/"/g, '""')}"`,
      `"${(u.email || "").replace(/"/g, '""')}"`,
      `"${(u.phone || "").replace(/"/g, '""')}"`,
      `"${(u.event_name || "").replace(/"/g, '""')}"`,
      `"${new Date(u.joined_at).toISOString()}"`,
      u.matched_photos_count,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "selfound-end-users.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        {/* Quota Header */}
        <section className="rounded-2xl lounge-card p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-gold">Organizer Studio</p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-ivory">
              Event Concierge Control
            </h1>
            <p className="mt-1 text-sm text-stone">
              Create Google Drive galleries, distribute invite codes, and monitor guest
              engagement.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl border border-hairline bg-obsidian/70 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-stone">Events Used</p>
              <p className="mt-1 font-mono text-xl text-ivory tabular-nums">
                {user?.events_used ?? 0} / {user?.event_cap ?? "∞"}
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-obsidian/70 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-stone">Status</p>
              <p className="mt-1 text-sm font-medium uppercase tracking-wider text-gold">
                {user?.subscription_status || "active"}
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-obsidian/70 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-stone">Expiry</p>
              <p className="mt-1 font-mono text-xs text-ivory tabular-nums">
                {user?.subscription_expires_at
                  ? new Date(user.subscription_expires_at).toLocaleDateString()
                  : "No Expiry"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRenewal((prev) => !prev)}
              className="rounded-xl border border-gold/50 bg-gold/10 px-4 py-3 text-xs font-medium uppercase tracking-wider text-gold hover:bg-gold hover:text-obsidian transition-colors"
            >
              Request Top-Up
            </button>
          </div>
        </section>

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

        {showRenewal && (
          <form
            onSubmit={handleSubmitRenewal}
            className="rounded-2xl lounge-card p-6 space-y-4"
          >
            <h2 className="font-display text-2xl text-ivory">
              Request Subscription Renewal / Event Credits
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                  Additional Events Needed
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={requestedEvents}
                  onChange={(e) => setRequestedEvents(e.target.value)}
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                  Notes
                </label>
                <input
                  type="text"
                  value={renewalNotes}
                  onChange={(e) => setRenewalNotes(e.target.value)}
                  placeholder="Wedding season top-up"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={submittingRenewal}
                className="rounded-lg bg-gold px-5 py-2 text-sm font-medium text-obsidian"
              >
                {submittingRenewal ? "Submitting..." : "Send Renewal Request"}
              </button>
              <button
                type="button"
                onClick={() => setShowRenewal(false)}
                className="rounded-lg border border-hairline px-4 py-2 text-sm text-stone"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Segmented Tabs + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
          <div className="inline-flex rounded-xl border border-hairline bg-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab("events")}
              className={`rounded-lg px-4 py-2 text-xs uppercase tracking-wider transition-colors ${
                activeTab === "events"
                  ? "bg-gold text-obsidian font-medium"
                  : "text-stone hover:text-ivory"
              }`}
            >
              Events ({events.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("end-users")}
              className={`rounded-lg px-4 py-2 text-xs uppercase tracking-wider transition-colors ${
                activeTab === "end-users"
                  ? "bg-gold text-obsidian font-medium"
                  : "text-stone hover:text-ivory"
              }`}
            >
              End-Users Data ({endUsers.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadData}
              className="flex items-center gap-1.5 rounded-lg border border-hairline px-3.5 py-2 text-xs uppercase tracking-wider text-stone hover:text-ivory"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            {activeTab === "events" ? (
              <button
                type="button"
                onClick={() => setShowCreate((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-xs font-medium uppercase tracking-wider text-obsidian hover:bg-gold/90"
              >
                <FolderPlus className="h-4 w-4" />
                + Create Event
              </button>
            ) : (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={endUsers.length === 0}
                className="flex items-center gap-2 rounded-lg border border-gold bg-gold/10 px-4 py-2 text-xs font-medium uppercase tracking-wider text-gold hover:bg-gold hover:text-obsidian disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {/* Create Event Drawer */}
        {showCreate && activeTab === "events" && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleCreateEvent}
            className="rounded-2xl lounge-card p-6 space-y-4"
          >
            <h2 className="font-display text-2xl font-semibold text-ivory">
              New Google Drive Event
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Summer Gala 2026"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
                />
              </div>
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                  Active Window (Hours)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={expiresHours}
                  onChange={(e) => setExpiresHours(e.target.value)}
                  className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                Google Drive Folder URL
              </label>
              <input
                type="url"
                required
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
              />
              <p className="mt-1 text-xs text-stone">
                Share the folder with your Selfound Service Account email or set to &quot;Anyone
                with the link can view&quot;.
              </p>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-stone mb-1.5">
                Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Evening reception & keynote portraits"
                className="w-full rounded-lg border border-hairline bg-obsidian px-3.5 py-2.5 text-sm text-ivory gold-ring"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-gold px-5 py-2.5 text-sm font-medium text-obsidian hover:bg-gold/90 disabled:opacity-60"
              >
                {creating ? "Verifying Drive & Creating..." : "Create Event"}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-hairline px-4 py-2.5 text-sm text-stone"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        )}

        {/* Tab Content */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl shimmer-skeleton" />
            ))}
          </div>
        ) : activeTab === "events" ? (
          events.length === 0 ? (
            <div className="rounded-2xl lounge-card p-12 text-center">
              <p className="font-display text-2xl text-ivory">No Events Created Yet</p>
              <p className="mt-1 text-sm text-stone">
                Click &quot;+ Create Event&quot; above to index your first Google Drive folder.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl lounge-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-gold">
                        {ev.status}
                      </span>
                      <h3 className="mt-2 font-display text-2xl font-semibold text-ivory">
                        {ev.name}
                      </h3>
                      <p className="mt-1 text-xs text-stone">
                        Expires {new Date(ev.expires_at).toLocaleString()}
                      </p>
                    </div>
                    {ev.invite_code && (
                      <button
                        type="button"
                        onClick={() => handleCopyCode(ev.invite_code)}
                        className="flex items-center gap-1.5 rounded-lg border border-gold/40 bg-obsidian px-3 py-1.5 font-mono text-sm tracking-widest text-gold hover:bg-gold/10 tabular-nums"
                        title="Copy invite code"
                      >
                        {ev.invite_code}
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-hairline pt-3 text-xs text-stone">
                    <div className="flex items-center gap-4 font-mono tabular-nums">
                      <span>{ev.photo_count} photos</span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {ev.attendee_count} joined
                      </span>
                    </div>
                    <Link
                      to={`/organizer/events/${ev.id}`}
                      className="flex items-center gap-1 text-gold hover:underline"
                    >
                      Manage <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="overflow-x-auto rounded-2xl lounge-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-hairline text-xs uppercase tracking-wider text-stone">
                <tr>
                  <th className="px-4 py-3">Attendee</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Matched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {endUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-stone">
                      No attendees have joined your events yet.
                    </td>
                  </tr>
                ) : (
                  endUsers.map((row) => (
                    <tr key={`${row.user_id}-${row.event_id}`} className="hover:bg-obsidian/40">
                      <td className="px-4 py-3 font-medium text-ivory">{row.full_name}</td>
                      <td className="px-4 py-3 text-stone">{row.email}</td>
                      <td className="px-4 py-3 text-stone font-mono text-xs">{row.phone}</td>
                      <td className="px-4 py-3 text-ivory">{row.event_name}</td>
                      <td className="px-4 py-3 text-xs text-stone">
                        {new Date(row.joined_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-gold tabular-nums">
                        {row.matched_photos_count}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

