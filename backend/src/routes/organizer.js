import express from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import { supabase } from "../services/supabase.js";

const router = express.Router();

/**
 * POST /organizer/organizer-requests
 * Public prospective organizer access application.
 */
router.post("/organizer-requests", async (req, res, next) => {
  try {
    const fullName = (req.body.full_name || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const phone = (req.body.phone || "").trim();
    const companyName = req.body.company_name ? String(req.body.company_name).trim() : null;
    const estimatedEvents = Math.max(1, Number(req.body.estimated_events || 1));

    if (!fullName || !email || !phone) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "full_name, email, and phone are required."
      );
    }

    const { data, error } = await supabase
      .from("organizer_requests")
      .insert({
        request_type: "new_access",
        full_name: fullName,
        email,
        phone,
        company_name: companyName,
        estimated_events: estimatedEvents,
        status: "pending",
      })
      .select("id, status")
      .single();

    if (error) {
      throw new AppError(500, "ORGANIZER_REQUEST_FAILED", error.message);
    }

    return sendSuccess(res, { id: data.id, status: data.status }, 201);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /organizer/renewal-request
 * Authenticated organizer requests additional event quotas or subscription renewal.
 */
router.post(
  "/renewal-request",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      const requestedEvents = Math.max(1, Number(req.body.requested_events || 5));
      const notes = req.body.notes ? String(req.body.notes).trim() : null;

      const { data, error } = await supabase
        .from("organizer_requests")
        .insert({
          user_id: req.user.id,
          request_type: "renewal",
          full_name: req.user.full_name,
          email: req.user.email,
          phone: req.user.phone,
          estimated_events: requestedEvents,
          notes,
          status: "pending",
        })
        .select("id, status")
        .single();

      if (error) {
        throw new AppError(500, "RENEWAL_REQUEST_FAILED", error.message);
      }

      return sendSuccess(res, { id: data.id, status: "submitted" });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /organizer/end-users
 * Aggregated directory of attendees across all events owned by the organizer.
 */
router.get(
  "/end-users",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      let eventsQuery = supabase
        .from("events")
        .select("id, name")
        .neq("status", "deleted");

      if (req.user.role !== "super_admin") {
        eventsQuery = eventsQuery.eq("owner_id", req.user.id);
      }
      if (req.query.event_id) {
        eventsQuery = eventsQuery.eq("id", String(req.query.event_id));
      }

      const { data: events, error: eventsError } = await eventsQuery;
      if (eventsError) {
        throw new AppError(500, "EVENTS_FETCH_FAILED", eventsError.message);
      }

      if (!events || events.length === 0) {
        return sendSuccess(res, []);
      }

      const eventMap = Object.fromEntries(events.map((e) => [e.id, e.name]));
      const eventIds = events.map((e) => e.id);

      const [{ data: joins, error: joinsError }, { data: matches }] = await Promise.all([
        supabase
          .from("event_user_joins")
          .select("event_id, user_id, joined_at, users(id, full_name, email, phone)")
          .in("event_id", eventIds)
          .order("joined_at", { ascending: false }),
        supabase
          .from("user_event_matches")
          .select("user_id, event_id")
          .in("event_id", eventIds),
      ]);

      if (joinsError) {
        throw new AppError(500, "END_USERS_FETCH_FAILED", joinsError.message);
      }

      const matchCountMap = {};
      for (const m of matches || []) {
        const key = `${m.user_id}:${m.event_id}`;
        matchCountMap[key] = (matchCountMap[key] || 0) + 1;
      }

      const rows = (joins || [])
        .filter((j) => j.users)
        .map((j) => ({
          user_id: j.user_id,
          full_name: j.users.full_name,
          email: j.users.email,
          phone: j.users.phone,
          event_id: j.event_id,
          event_name: eventMap[j.event_id] || "Event",
          joined_at: j.joined_at,
          matched_photos_count: matchCountMap[`${j.user_id}:${j.event_id}`] || 0,
        }));

      return sendSuccess(res, rows);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;

