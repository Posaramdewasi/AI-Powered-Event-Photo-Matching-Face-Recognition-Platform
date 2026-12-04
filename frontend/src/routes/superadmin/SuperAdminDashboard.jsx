import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import OrganizerDetailsModal from "../../components/superadmin/OrganizerDetailsModal";
import Navbar from "../../components/ui/Navbar";
import { adminService } from "../../services/adminService";
import { eventService } from "../../services/eventService";

export default function SuperAdminDashboard() {
  const [activeTab, setActiveTab] = useState("quotes");
  const [overview, setOverview] = useState(null);
  const [requests, setRequests] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [extensions, setExtensions] = useState([]);
  const [events, setEvents] = useState([]);
  const [users, setUsers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedOrganizerId, setSelectedOrganizerId] = useState(null);

  // Quote inputs mapped by request ID
  const [quoteAmounts, setQuoteAmounts] = useState({});
  const [quoteNotes, setQuoteNotes] = useState({});

  // Manual organizer provisioning form
  const [showProvision, setShowProvision] = useState(false);
  const [newOrg, setNewOrg] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    event_cap: 10,
    subscription_days: 365,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ov, reqs, orgs, exts, evs, usrRes] = await Promise.all([
        adminService.getOverview(),
        adminService.getOrganizerRequests(),
        adminService.getOrganizers(),
        adminService.getExtensionRequests(),
        adminService.getAllEvents(),
        adminService.getUsers({ limit: 50 }),
      ]);
      setOverview(ov);
      setRequests(reqs || []);
      setOrganizers(orgs || []);
      setExtensions(exts || []);
      setEvents(evs || []);
      setUsers(usrRes?.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSendQuote = async (reqRow) => {
    setError("");
    setNotice("");
    const amount = Number(quoteAmounts[reqRow.id] || 0);
    if (!amount || amount <= 0) {
      setError("Enter a valid quote amount before generating a Razorpay link.");
      return;
    }
    try {
      const updated = await adminService.sendQuote(reqRow.id, {
        quote_amount: amount,
        notes: quoteNotes[reqRow.id] || "",
      });
      setNotice(`Razorpay link generated: ${updated.payment_link_url}`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRejectRequest = async (id) => {
    try {
      await adminService.rejectOrganizerRequest(id);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleProvisionOrganizer = async (e) => {
    e.preventDefault();
    setError("");
    try {
      await adminService.provisionOrganizer({
        ...newOrg,
        event_cap: Number(newOrg.event_cap),
        subscription_days: Number(newOrg.subscription_days),
      });
      setShowProvision(false);
      setNewOrg({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        event_cap: 10,
        subscription_days: 365,
      });
      setNotice("Organizer provisioned successfully.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApproveExtension = async (id) => {
    try {
      await adminService.approveExtensionRequest(id);
      setNotice("Extension approved and event expiry extended.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRejectExtension = async (id) => {
    try {
      await adminService.rejectExtensionRequest(id);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRetryEvent = async (eventId) => {
    try {
      await eventService.retryEventSync(eventId);
      setNotice("Triggered ML sync retry.");
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm("Delete this event?")) return;
    try {
      await eventService.deleteEvent(eventId);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    try {
      await adminService.updateUserRole(userId, nextRole);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!window.confirm("Permanently delete this user account?")) return;
    try {
      await adminService.deleteUser(userId);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-gold flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5" />
              Platform Governance
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-ivory">
              Super Admin Console
            </h1>
          </div>

          <button
            type="button"
            onClick={loadAll}
            className="flex items-center gap-1.5 rounded-lg border border-hairline px-4 py-2 text-xs uppercase tracking-wider text-stone hover:text-ivory"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data
          </button>
        </section>

        {/* Telemetry */}
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Events", val: overview?.total_events ?? 0 },
            { label: "Active Events", val: overview?.active_events ?? 0 },
            { label: "Organizers", val: overview?.total_organizers ?? 0 },
            { label: "Total Users", val: overview?.total_users ?? 0 },
            { label: "Pending Quotes", val: overview?.pending_organizer_requests ?? 0 },
            { label: "Pending Ext.", val: overview?.pending_extension_requests ?? 0 },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl lounge-card p-4">
              <p className="text-[11px] uppercase tracking-wider text-stone">
                {stat.label}
              </p>
              <p className="mt-1 font-mono text-2xl text-gold tabular-nums">
                {stat.val}
              </p>
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold break-all">
            {notice}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-hairline pb-4">
          {[
            { id: "quotes", label: `Quotes & Requests (${requests.length})` },
            { id: "organizers", label: `Organizers (${organizers.length})` },
            { id: "extensions", label: `Extension Requests (${extensions.length})` },
            { id: "events", label: `Events (${events.length})` },
            { id: "users", label: `Users (${users.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs uppercase tracking-wider transition-colors ${
                activeTab === tab.id
                  ? "bg-gold text-obsidian font-medium"
                  : "border border-hairline text-stone hover:text-ivory"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-48 rounded-2xl shimmer-skeleton" />
        ) : (
          <>
            {/* Quotes Tab */}
            {activeTab === "quotes" && (
              <div className="space-y-4">
                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl lounge-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-gold">
                          {r.status}
                        </span>
                        <span className="text-xs text-stone uppercase">{r.request_type}</span>
                      </div>
                      <p className="font-medium text-ivory">
                        {r.full_name} {r.company_name ? `— ${r.company_name}` : ""}
                      </p>
                      <p className="text-xs text-stone">
                        {r.email} • {r.phone} • Est. Events: {r.estimated_events}
                      </p>
                      {r.payment_link_url && (
                        <a
                          href={r.payment_link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-gold hover:underline"
                        >
                          Payment Link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {r.status === "pending" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="Amount (INR)"
                          value={quoteAmounts[r.id] || ""}
                          onChange={(e) =>
                            setQuoteAmounts((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          className="w-32 rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-ivory gold-ring"
                        />
                        <input
                          type="text"
                          placeholder="Notes"
                          value={quoteNotes[r.id] || ""}
                          onChange={(e) =>
                            setQuoteNotes((prev) => ({
                              ...prev,
                              [r.id]: e.target.value,
                            }))
                          }
                          className="w-40 rounded-lg border border-hairline bg-obsidian px-3 py-2 text-xs text-ivory gold-ring"
                        />
                        <button
                          type="button"
                          onClick={() => handleSendQuote(r)}
                          className="rounded-lg bg-gold px-3.5 py-2 text-xs font-medium text-obsidian"
                        >
                          Generate Quote Link
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectRequest(r.id)}
                          className="rounded-lg border border-terracotta/50 px-3 py-2 text-xs text-terracotta"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Organizers Tab */}
            {activeTab === "organizers" && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowProvision((p) => !p)}
                    className="flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-xs font-medium uppercase tracking-wider text-obsidian"
                  >
                    <UserPlus className="h-4 w-4" />
                    + Provision Organizer
                  </button>
                </div>

                {showProvision && (
                  <form
                    onSubmit={handleProvisionOrganizer}
                    className="rounded-xl lounge-card p-5 grid gap-3 sm:grid-cols-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={newOrg.full_name}
                      onChange={(e) =>
                        setNewOrg((p) => ({ ...p, full_name: e.target.value }))
                      }
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email"
                      value={newOrg.email}
                      onChange={(e) =>
                        setNewOrg((p) => ({ ...p, email: e.target.value }))
                      }
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Phone"
                      value={newOrg.phone}
                      onChange={(e) =>
                        setNewOrg((p) => ({ ...p, phone: e.target.value }))
                      }
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                    <input
                      type="password"
                      placeholder="Temp Password (new user)"
                      value={newOrg.password}
                      onChange={(e) =>
                        setNewOrg((p) => ({ ...p, password: e.target.value }))
                      }
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Event Cap"
                      value={newOrg.event_cap}
                      onChange={(e) =>
                        setNewOrg((p) => ({ ...p, event_cap: e.target.value }))
                      }
                      className="rounded-lg border border-hairline bg-obsidian px-3 py-2 text-sm text-ivory gold-ring"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-gold px-4 py-2 text-sm font-medium text-obsidian"
                    >
                      Provision Account
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto rounded-2xl lounge-card">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-hairline text-xs uppercase tracking-wider text-stone">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Quota</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {organizers.map((org) => (
                        <tr key={org.id}>
                          <td className="px-4 py-3 text-ivory font-medium">
                            {org.full_name}
                          </td>
                          <td className="px-4 py-3 text-stone">{org.email}</td>
                          <td className="px-4 py-3 font-mono text-ivory tabular-nums">
                            {org.events_used} / {org.event_cap ?? "∞"}
                          </td>
                          <td className="px-4 py-3 text-gold uppercase text-xs">
                            {org.subscription_status}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrganizerId(org.id)}
                              className="text-xs text-gold hover:underline"
                            >
                              Inspect / Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Extension Requests Tab */}
            {activeTab === "extensions" && (
              <div className="space-y-3">
                {extensions.map((ext) => (
                  <div
                    key={ext.id}
                    className="rounded-xl lounge-card p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <span className="rounded-full border border-hairline px-2.5 py-0.5 text-[11px] uppercase text-gold">
                        {ext.status}
                      </span>
                      <p className="mt-1 font-medium text-ivory">
                        {ext.event?.name || ext.event_id} (+{ext.requested_days} days)
                      </p>
                      <p className="text-xs text-stone">
                        Requested by {ext.requester?.full_name} ({ext.requester?.email})
                        {ext.reason ? ` — "${ext.reason}"` : ""}
                      </p>
                    </div>

                    {ext.status === "pending" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproveExtension(ext.id)}
                          className="flex items-center gap-1 rounded-lg bg-gold px-3.5 py-2 text-xs font-medium text-obsidian"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectExtension(ext.id)}
                          className="flex items-center gap-1 rounded-lg border border-terracotta/50 px-3.5 py-2 text-xs text-terracotta"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Events Tab */}
            {activeTab === "events" && (
              <div className="overflow-x-auto rounded-2xl lounge-card">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-hairline text-xs uppercase tracking-wider text-stone">
                    <tr>
                      <th className="px-4 py-3">Event</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Photos</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-4 py-3 font-medium text-ivory">{ev.name}</td>
                        <td className="px-4 py-3 text-stone">{ev.owner?.email}</td>
                        <td className="px-4 py-3 text-gold text-xs uppercase">
                          {ev.status}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {ev.photo_count}
                        </td>
                        <td className="px-4 py-3 text-right space-x-3">
                          <button
                            type="button"
                            onClick={() => handleRetryEvent(ev.id)}
                            className="text-xs text-gold hover:underline"
                          >
                            Retry Sync
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="text-xs text-terracotta hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Users Tab */}
            {activeTab === "users" && (
              <div className="overflow-x-auto rounded-2xl lounge-card">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-hairline text-xs uppercase tracking-wider text-stone">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Face Profile</th>
                      <th className="px-4 py-3 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 text-ivory">{u.full_name}</td>
                        <td className="px-4 py-3 text-stone">{u.email}</td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.id, e.target.value)}
                            className="rounded border border-hairline bg-obsidian px-2 py-1 text-xs text-ivory"
                          >
                            <option value="user">user</option>
                            <option value="organizer">organizer</option>
                            <option value="super_admin">super_admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs text-stone">
                          {u.face_profile_status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id)}
                            className="text-terracotta hover:opacity-80"
                          >
                            <Trash2 className="h-4 w-4 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      <OrganizerDetailsModal
        organizerId={selectedOrganizerId}
        onClose={() => setSelectedOrganizerId(null)}
        onUpdated={loadAll}
      />
    </div>
  );
}

