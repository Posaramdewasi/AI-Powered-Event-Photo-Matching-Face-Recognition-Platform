import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import { createQuotePaymentLink } from "../services/razorpayClient.js";
import { supabase } from "../services/supabase.js";

const router = express.Router();

router.use(authenticate, requireRole("super_admin"));

/**
 * GET /super-admin/overview
 */
router.get("/overview", async (_req, res, next) => {
  try {
    const [
      { count: totalEvents },
      { count: activeEvents },
      { count: totalUsers },
      { count: totalOrganizers },
      { count: pendingRequests },
      { count: pendingExtensions },
    ] = await Promise.all([
      supabase.from("events").select("id", { count: "exact", head: true }).neq("status", "deleted"),
      supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("users").select("id", { count: "exact", head: true }),
      supabase.from("users").select("id", { count: "exact", head: true }).eq("role", "organizer"),
      supabase
        .from("organizer_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("event_extension_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
    ]);

    return sendSuccess(res, {
      total_events: totalEvents || 0,
      active_events: activeEvents || 0,
      total_users: totalUsers || 0,
      total_organizers: totalOrganizers || 0,
      pending_organizer_requests: pendingRequests || 0,
      pending_extension_requests: pendingExtensions || 0,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/events
 */
router.get("/events", async (_req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("events")
      .select(
        "id, name, description, status, photo_count, sync_error, expires_at, created_at, drive_folder_id, owner:users!events_owner_id_fkey(id, full_name, email), event_invites(invite_code)"
      )
      .neq("status", "deleted")
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(500, "SUPER_ADMIN_EVENTS_FAILED", error.message);
    }

    const formatted = (data || []).map((ev) => ({
      ...ev,
      invite_code: ev.event_invites?.[0]?.invite_code || null,
    }));

    return sendSuccess(res, formatted);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/extension-requests
 */
router.get("/extension-requests", async (_req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("event_extension_requests")
      .select(
        "*, event:events(id, name, status, expires_at), requester:users!event_extension_requests_requested_by_fkey(id, full_name, email)"
      )
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(500, "EXTENSION_REQUESTS_FETCH_FAILED", error.message);
    }

    return sendSuccess(res, data || []);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /super-admin/extension-requests/:id/approve
 */
router.post("/extension-requests/:id/approve", async (req, res, next) => {
  try {
    const { data: extReq, error: fetchError } = await supabase
      .from("event_extension_requests")
      .select("*, event:events(id, expires_at, status)")
      .eq("id", req.params.id)
      .maybeSingle();

    if (fetchError || !extReq) {
      throw new AppError(404, "EXTENSION_REQUEST_NOT_FOUND", "Extension request not found.");
    }
    if (extReq.status !== "pending") {
      throw new AppError(409, "REQUEST_ALREADY_PROCESSED", "Extension request was already reviewed.");
    }

    const currentExpiry = extReq.event?.expires_at
      ? new Date(extReq.event.expires_at).getTime()
      : Date.now();
    const baseTime = Math.max(Date.now(), currentExpiry);
    const newExpiresAt = new Date(
      baseTime + extReq.requested_days * 24 * 3600 * 1000
    ).toISOString();
    const nowIso = new Date().toISOString();

    const eventUpdates = {
      expires_at: newExpiresAt,
      extended_by: req.user.id,
      extended_at: nowIso,
    };
    if (extReq.event?.status === "expired") {
      eventUpdates.status = "active";
    }

    const { error: eventUpdateError } = await supabase
      .from("events")
      .update(eventUpdates)
      .eq("id", extReq.event_id);

    if (eventUpdateError) {
      throw new AppError(500, "EVENT_EXTEND_FAILED", eventUpdateError.message);
    }

    const { data: updatedReq, error: reqUpdateError } = await supabase
      .from("event_extension_requests")
      .update({
        status: "approved",
        reviewed_by: req.user.id,
        reviewed_at: nowIso,
      })
      .eq("id", extReq.id)
      .select("*")
      .single();

    if (reqUpdateError) {
      throw new AppError(500, "EXTENSION_UPDATE_FAILED", reqUpdateError.message);
    }

    return sendSuccess(res, {
      extension_request: updatedReq,
      new_expires_at: newExpiresAt,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /super-admin/extension-requests/:id/reject
 */
router.post("/extension-requests/:id/reject", async (req, res, next) => {
  try {
    const { data: extReq } = await supabase
      .from("event_extension_requests")
      .select("id, status")
      .eq("id", req.params.id)
      .maybeSingle();

    if (!extReq) {
      throw new AppError(404, "EXTENSION_REQUEST_NOT_FOUND", "Extension request not found.");
    }
    if (extReq.status !== "pending") {
      throw new AppError(409, "REQUEST_ALREADY_PROCESSED", "Extension request was already reviewed.");
    }

    const { data, error } = await supabase
      .from("event_extension_requests")
      .update({
        status: "rejected",
        reviewed_by: req.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", extReq.id)
      .select("*")
      .single();

    if (error) {
      throw new AppError(500, "EXTENSION_REJECT_FAILED", error.message);
    }

    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/users
 */
router.get("/users", async (req, res, next) => {
  try {
    const roleFilter = req.query.role ? String(req.query.role) : null;
    const search = req.query.search ? String(req.query.search).trim() : null;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from("users")
      .select(
        "id, role, full_name, phone, email, face_profile_status, event_cap, events_used, subscription_expires_at, subscription_status, created_at",
        { count: "exact" }
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (roleFilter && ["super_admin", "organizer", "user"].includes(roleFilter)) {
      query = query.eq("role", roleFilter);
    }
    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
    }

    const { data, count, error } = await query;
    if (error) {
      throw new AppError(500, "USERS_FETCH_FAILED", error.message);
    }

    return sendSuccess(res, {
      users: data || [],
      pagination: {
        page,
        limit,
        total: count || 0,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /super-admin/users/:id/role
 */
router.put("/users/:id/role", async (req, res, next) => {
  try {
    const role = String(req.body.role || "");
    if (!["super_admin", "organizer", "user"].includes(role)) {
      throw new AppError(400, "INVALID_ROLE", "Role must be super_admin, organizer, or user.");
    }

    const { data, error } = await supabase
      .from("users")
      .update({ role })
      .eq("id", req.params.id)
      .select("id, role, full_name, email")
      .maybeSingle();

    if (error) {
      throw new AppError(500, "ROLE_UPDATE_FAILED", error.message);
    }
    if (!data) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /super-admin/users/:id
 */
router.delete("/users/:id", async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      throw new AppError(400, "CANNOT_DELETE_SELF", "You cannot delete your own Super Admin account.");
    }

    const { error } = await supabase.auth.admin.deleteUser(req.params.id);
    if (error) {
      throw new AppError(500, "USER_DELETE_FAILED", error.message);
    }

    return sendSuccess(res, { id: req.params.id, deleted: true });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/organizer-requests
 */
router.get("/organizer-requests", async (_req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("organizer_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(500, "ORGANIZER_REQUESTS_FETCH_FAILED", error.message);
    }

    return sendSuccess(res, data || []);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /super-admin/organizer-requests/:id/quote
 */
router.post("/organizer-requests/:id/quote", async (req, res, next) => {
  try {
    const quoteAmount = Number(req.body.quote_amount);
    const notes = req.body.notes ? String(req.body.notes).trim() : null;

    if (!Number.isFinite(quoteAmount) || quoteAmount <= 0) {
      throw new AppError(400, "INVALID_QUOTE_AMOUNT", "quote_amount must be greater than 0.");
    }

    const { data: orgReq, error: fetchError } = await supabase
      .from("organizer_requests")
      .select("*")
      .eq("id", req.params.id)
      .maybeSingle();

    if (fetchError || !orgReq) {
      throw new AppError(404, "ORGANIZER_REQUEST_NOT_FOUND", "Organizer request not found.");
    }

    let paymentLink;
    try {
      paymentLink = await createQuotePaymentLink({
        requestId: orgReq.id,
        amount: quoteAmount,
        fullName: orgReq.full_name,
        email: orgReq.email,
        phone: orgReq.phone,
        estimatedEvents: Number(req.body.estimated_events || orgReq.estimated_events || 1),
        notes,
      });
    } catch (rzpErr) {
      throw new AppError(
        400,
        "PAYMENT_LINK_ERROR",
        `Could not generate Razorpay payment link: ${rzpErr.message}`
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("organizer_requests")
      .update({
        status: "quoted",
        quote_amount: quoteAmount,
        estimated_events: Number(req.body.estimated_events || orgReq.estimated_events || 1),
        payment_link_id: paymentLink.id,
        payment_link_url: paymentLink.short_url,
        notes,
      })
      .eq("id", orgReq.id)
      .select("*")
      .single();

    if (updateError) {
      throw new AppError(500, "QUOTE_SAVE_FAILED", updateError.message);
    }

    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /super-admin/organizer-requests/:id/reject
 */
router.post("/organizer-requests/:id/reject", async (req, res, next) => {
  try {
    const notes = req.body.notes ? String(req.body.notes).trim() : null;
    const { data, error } = await supabase
      .from("organizer_requests")
      .update({ status: "rejected", notes })
      .eq("id", req.params.id)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new AppError(500, "REJECT_FAILED", error.message);
    }
    if (!data) {
      throw new AppError(404, "ORGANIZER_REQUEST_NOT_FOUND", "Organizer request not found.");
    }

    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/organizers
 */
router.get("/organizers", async (_req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("users")
      .select(
        "id, full_name, email, phone, role, event_cap, events_used, subscription_expires_at, subscription_status, created_at"
      )
      .eq("role", "organizer")
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(500, "ORGANIZERS_FETCH_FAILED", error.message);
    }

    return sendSuccess(res, data || []);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /super-admin/organizers
 * Manually provision or promote an organizer account with quota and expiry.
 */
router.post("/organizers", async (req, res, next) => {
  try {
    const fullName = (req.body.full_name || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const phone = (req.body.phone || "").trim();
    const password = req.body.password || "";
    const eventCap = req.body.event_cap !== undefined ? Number(req.body.event_cap) : 10;
    const subscriptionDays = Number(req.body.subscription_days || 365);
    const subscriptionExpiresAt = req.body.subscription_expires_at
      ? new Date(req.body.subscription_expires_at).toISOString()
      : new Date(Date.now() + subscriptionDays * 24 * 3600 * 1000).toISOString();

    if (!email) {
      throw new AppError(400, "VALIDATION_ERROR", "email is required.");
    }

    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    let organizerId = existing?.id;

    if (!organizerId) {
      if (!fullName || !phone || !password || password.length < 6) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "full_name, phone, and password (min 6 chars) are required for new organizer accounts."
        );
      }

      const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          phone,
          role: "organizer",
        },
      });

      if (authErr || !createdAuth?.user) {
        throw new AppError(400, "ORGANIZER_CREATE_FAILED", authErr?.message || "Failed to create auth user.");
      }

      organizerId = createdAuth.user.id;
    }

    const updatePayload = {
      role: "organizer",
      event_cap: eventCap,
      subscription_expires_at: subscriptionExpiresAt,
      subscription_status: "active",
      created_by: req.user.id,
    };
    if (fullName) updatePayload.full_name = fullName;
    if (phone) updatePayload.phone = phone;
    if (email) updatePayload.email = email;

    const { data: organizer, error: upsertErr } = await supabase
      .from("users")
      .upsert({ id: organizerId, ...updatePayload }, { onConflict: "id" })
      .select(
        "id, full_name, email, phone, role, event_cap, events_used, subscription_expires_at, subscription_status"
      )
      .single();

    if (upsertErr) {
      throw new AppError(500, "ORGANIZER_PROVISION_FAILED", upsertErr.message);
    }

    return sendSuccess(res, organizer, 201);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /super-admin/organizers/:id/dashboard
 */
router.get("/organizers/:id/dashboard", async (req, res, next) => {
  try {
    const [{ data: organizer, error: orgErr }, { data: events, error: evErr }] = await Promise.all([
      supabase
        .from("users")
        .select(
          "id, full_name, email, phone, role, event_cap, events_used, subscription_expires_at, subscription_status, created_at"
        )
        .eq("id", req.params.id)
        .maybeSingle(),
      supabase
        .from("events")
        .select("id, name, status, photo_count, expires_at, created_at")
        .eq("owner_id", req.params.id)
        .neq("status", "deleted")
        .order("created_at", { ascending: false }),
    ]);

    if (orgErr || !organizer) {
      throw new AppError(404, "ORGANIZER_NOT_FOUND", "Organizer not found.");
    }
    if (evErr) {
      throw new AppError(500, "ORGANIZER_EVENTS_FAILED", evErr.message);
    }

    return sendSuccess(res, {
      organizer,
      events: events || [],
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /super-admin/organizers/:id/subscription
 */
router.put("/organizers/:id/subscription", async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.event_cap !== undefined) {
      updates.event_cap = req.body.event_cap === null ? null : Number(req.body.event_cap);
    }
    if (req.body.events_used !== undefined) {
      updates.events_used = Number(req.body.events_used);
    }
    if (req.body.subscription_expires_at !== undefined) {
      updates.subscription_expires_at = req.body.subscription_expires_at
        ? new Date(req.body.subscription_expires_at).toISOString()
        : null;
    }
    if (req.body.subscription_status !== undefined) {
      if (!["active", "suspended"].includes(req.body.subscription_status)) {
        throw new AppError(
          400,
          "INVALID_STATUS",
          "subscription_status must be active or suspended."
        );
      }
      updates.subscription_status = req.body.subscription_status;
    }

    const { data, error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", req.params.id)
      .select(
        "id, full_name, email, phone, role, event_cap, events_used, subscription_expires_at, subscription_status"
      )
      .maybeSingle();

    if (error) {
      throw new AppError(500, "SUBSCRIPTION_UPDATE_FAILED", error.message);
    }
    if (!data) {
      throw new AppError(404, "ORGANIZER_NOT_FOUND", "Organizer not found.");
    }

    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

export default router;

