import crypto from "node:crypto";
import archiver from "archiver";
import express from "express";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import { authenticate, authenticateMedia, requireRole } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import {
  extractDriveFolderId,
  getDriveFileStream,
  verifyDriveFolderAccess,
} from "../services/drive.js";
import { triggerSyncEvent } from "../services/mlWorker.js";
import { supabase } from "../services/supabase.js";

const router = express.Router();

const joinRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many join attempts. Please wait a few minutes and try again.",
      details: null,
    },
  },
});

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(length = 6) {
  let code = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

async function createUniqueInvite(eventId, createdBy) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const inviteCode = generateCode(6);
    const { data, error } = await supabase
      .from("event_invites")
      .insert({
        event_id: eventId,
        invite_code: inviteCode,
        created_by: createdBy,
      })
      .select("*")
      .single();

    if (!error && data) {
      return data;
    }
  }
  throw new AppError(500, "INVITE_GENERATION_FAILED", "Could not generate a unique invite code.");
}

function getExtensionFromPhoto(photo) {
  const mime = (photo.mime_type || "").toLowerCase();
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (photo.file_name && photo.file_name.includes(".")) {
    const ext = photo.file_name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ext) return ext;
  }
  return "jpg";
}

function assertOrganizerCanCreateEvent(user) {
  if (user.role === "super_admin") return;

  if (user.subscription_status !== "active") {
    throw new AppError(
      403,
      "SUBSCRIPTION_SUSPENDED",
      "Your organizer subscription is currently suspended."
    );
  }

  if (
    user.subscription_expires_at &&
    new Date(user.subscription_expires_at).getTime() <= Date.now()
  ) {
    throw new AppError(
      403,
      "SUBSCRIPTION_EXPIRED",
      "Your organizer subscription has expired. Please request a renewal."
    );
  }

  if (user.event_cap !== null && user.events_used >= user.event_cap) {
    throw new AppError(
      403,
      "SUBSCRIPTION_LIMIT_REACHED",
      "You have reached your event limit. Please request a top-up."
    );
  }
}

/**
 * POST /events
 * Create an event, enforce organizer quotas, verify Drive access, and trigger ML indexing.
 */
router.post(
  "/",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      assertOrganizerCanCreateEvent(req.user);

      const name = (req.body.name || "").trim();
      const description = req.body.description ? String(req.body.description).trim() : null;
      const driveFolderUrl = (req.body.drive_folder_url || "").trim();
      const expiresInHours = Math.max(1, Number(req.body.expires_in_hours || 72));

      if (!name || !driveFolderUrl) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Event name and drive_folder_url are required."
        );
      }

      const driveFolderId = extractDriveFolderId(driveFolderUrl);
      if (!driveFolderId) {
        throw new AppError(
          400,
          "INVALID_DRIVE_URL",
          "Could not extract a valid Google Drive folder ID from drive_folder_url."
        );
      }

      try {
        await verifyDriveFolderAccess(driveFolderId);
      } catch (driveErr) {
        throw new AppError(
          400,
          "DRIVE_FOLDER_INACCESSIBLE",
          `Google Drive folder cannot be accessed by the Selfound Service Account (${driveErr.message}). Ensure the folder is shared or set to 'Anyone with the link can view'.`
        );
      }

      const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString();

      const { data: createdEvent, error: insertError } = await supabase
        .from("events")
        .insert({
          owner_id: req.user.id,
          created_against_organizer_id: req.user.id,
          name,
          description,
          drive_folder_url: driveFolderUrl,
          drive_folder_id: driveFolderId,
          status: "processing",
          expires_at: expiresAt,
        })
        .select("*")
        .single();

      if (insertError || !createdEvent) {
        throw new AppError(500, "EVENT_CREATION_FAILED", insertError?.message || "Failed to create event.");
      }

      // Increment events_used quota counter
      if (req.user.role === "organizer") {
        await supabase
          .from("users")
          .update({ events_used: (req.user.events_used || 0) + 1 })
          .eq("id", req.user.id);
      }

      // Pre-create 6-char invite code for immediate sharing
      const invite = await createUniqueInvite(createdEvent.id, req.user.id);

      // Trigger ML Worker sync asynchronously
      triggerSyncEvent({
        eventId: createdEvent.id,
        driveFolderId,
      }).catch(async (err) => {
        console.error("[Event Sync Trigger Error]", err.message);
        await supabase
          .from("events")
          .update({ status: "failed", sync_error: err.message })
          .eq("id", createdEvent.id);
      });

      return sendSuccess(
        res,
        {
          id: createdEvent.id,
          name: createdEvent.name,
          status: createdEvent.status,
          drive_folder_id: createdEvent.drive_folder_id,
          expires_at: createdEvent.expires_at,
          invite_code: invite.invite_code,
          join_url: `${config.frontendUrl}/join/${invite.invite_code}`,
        },
        201
      );
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /events
 * List organizer's own events, or all platform events if Super Admin.
 */
router.get(
  "/",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      let query = supabase
        .from("events")
        .select("*, event_invites(invite_code)")
        .neq("status", "deleted")
        .order("created_at", { ascending: false });

      if (req.user.role !== "super_admin") {
        query = query.eq("owner_id", req.user.id);
      }

      const { data: events, error } = await query;
      if (error) {
        throw new AppError(500, "EVENTS_FETCH_FAILED", error.message);
      }

      const eventIds = (events || []).map((e) => e.id);
      let joinCounts = {};
      if (eventIds.length > 0) {
        const { data: joins } = await supabase
          .from("event_user_joins")
          .select("event_id")
          .in("event_id", eventIds);

        for (const row of joins || []) {
          joinCounts[row.event_id] = (joinCounts[row.event_id] || 0) + 1;
        }
      }

      const formatted = (events || []).map((ev) => ({
        id: ev.id,
        owner_id: ev.owner_id,
        name: ev.name,
        description: ev.description,
        drive_folder_url: ev.drive_folder_url,
        drive_folder_id: ev.drive_folder_id,
        status: ev.status,
        sync_error: ev.sync_error,
        expires_at: ev.expires_at,
        created_at: ev.created_at,
        photo_count: ev.photo_count || 0,
        attendee_count: joinCounts[ev.id] || 0,
        invite_code: ev.event_invites?.[0]?.invite_code || null,
      }));

      return sendSuccess(res, formatted);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /events/joined
 * List events joined by the authenticated attendee with match counts.
 */
router.get("/joined", authenticate, async (req, res, next) => {
  try {
    const { data: joins, error } = await supabase
      .from("event_user_joins")
      .select(
        "joined_at, events(id, name, description, status, expires_at, photo_count)"
      )
      .eq("user_id", req.user.id)
      .order("joined_at", { ascending: false });

    if (error) {
      throw new AppError(500, "JOINED_EVENTS_FETCH_FAILED", error.message);
    }

    const validJoins = (joins || []).filter(
      (row) => row.events && row.events.status !== "deleted"
    );

    const { data: matches } = await supabase
      .from("user_event_matches")
      .select("event_id")
      .eq("user_id", req.user.id);

    const matchCounts = {};
    for (const m of matches || []) {
      matchCounts[m.event_id] = (matchCounts[m.event_id] || 0) + 1;
    }

    const result = validJoins.map((row) => ({
      id: row.events.id,
      name: row.events.name,
      description: row.events.description,
      status: row.events.status,
      expires_at: row.events.expires_at,
      photo_count: row.events.photo_count || 0,
      joined_at: row.joined_at,
      matched_photos_count: matchCounts[row.events.id] || 0,
    }));

    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /events/join
 * Join an event using a 6-character invite code and immediately run vector matching.
 */
router.post("/join", joinRateLimiter, authenticate, async (req, res, next) => {
  try {
    const inviteCode = (req.body.invite_code || "").trim().toUpperCase();
    if (!inviteCode || inviteCode.length !== 6) {
      throw new AppError(400, "INVALID_INVITE_CODE", "Please enter a valid 6-character invite code.");
    }

    const { data: invite, error: inviteError } = await supabase
      .from("event_invites")
      .select("event_id, events(id, name, status, expires_at)")
      .eq("invite_code", inviteCode)
      .maybeSingle();

    if (inviteError || !invite?.events || invite.events.status === "deleted") {
      throw new AppError(404, "EVENT_NOT_FOUND", "No event found for that invite code.");
    }

    const event = invite.events;
    if (
      event.status === "expired" ||
      new Date(event.expires_at).getTime() < Date.now()
    ) {
      throw new AppError(
        410,
        "EVENT_EXPIRED",
        "This event has expired. Please ask the organizer to request an extension."
      );
    }

    const { error: joinError } = await supabase
      .from("event_user_joins")
      .upsert(
        {
          event_id: event.id,
          user_id: req.user.id,
        },
        { onConflict: "event_id,user_id" }
      );

    if (joinError) {
      throw new AppError(500, "EVENT_JOIN_FAILED", joinError.message);
    }

    // Match immediately if user's face embedding is ready
    if (req.user.face_profile_embedding) {
      await supabase.rpc("match_user_to_event_photos", {
        p_user_id: req.user.id,
        p_event_id: event.id,
        p_threshold: config.faceMatchThreshold,
      });
    }

    return sendSuccess(res, {
      event_id: event.id,
      event_name: event.name,
      status: event.status,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /events/:id
 */
router.get("/:id", authenticate, async (req, res, next) => {
  try {
    const { data: event, error } = await supabase
      .from("events")
      .select("*, event_invites(invite_code)")
      .eq("id", req.params.id)
      .neq("status", "deleted")
      .maybeSingle();

    if (error || !event) {
      throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
    }

    const isOwnerOrAdmin =
      req.user.role === "super_admin" || event.owner_id === req.user.id;

    if (!isOwnerOrAdmin) {
      const { data: joinRow } = await supabase
        .from("event_user_joins")
        .select("id")
        .eq("event_id", event.id)
        .eq("user_id", req.user.id)
        .maybeSingle();

      if (!joinRow) {
        throw new AppError(403, "FORBIDDEN", "You have not joined this event.");
      }
    }

    const inviteCode = event.event_invites?.[0]?.invite_code || null;
    return sendSuccess(res, {
      id: event.id,
      owner_id: event.owner_id,
      name: event.name,
      description: event.description,
      status: event.status,
      sync_error: isOwnerOrAdmin ? event.sync_error : null,
      photo_count: event.photo_count || 0,
      expires_at: event.expires_at,
      created_at: event.created_at,
      drive_folder_url: isOwnerOrAdmin ? event.drive_folder_url : undefined,
      drive_folder_id: isOwnerOrAdmin ? event.drive_folder_id : undefined,
      invite_code: isOwnerOrAdmin ? inviteCode : undefined,
      join_url:
        isOwnerOrAdmin && inviteCode
          ? `${config.frontendUrl}/join/${inviteCode}`
          : undefined,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /events/:id
 */
router.delete(
  "/:id",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      const { data: event } = await supabase
        .from("events")
        .select("id, owner_id")
        .eq("id", req.params.id)
        .maybeSingle();

      if (!event) {
        throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
      }
      if (req.user.role !== "super_admin" && event.owner_id !== req.user.id) {
        throw new AppError(403, "FORBIDDEN", "You can only delete your own events.");
      }

      const { error } = await supabase
        .from("events")
        .update({ status: "deleted" })
        .eq("id", event.id);

      if (error) {
        throw new AppError(500, "EVENT_DELETE_FAILED", error.message);
      }

      return sendSuccess(res, { id: event.id, status: "deleted" });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /events/:id/retry
 */
router.post(
  "/:id/retry",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      const { data: event } = await supabase
        .from("events")
        .select("id, owner_id, drive_folder_id")
        .eq("id", req.params.id)
        .neq("status", "deleted")
        .maybeSingle();

      if (!event) {
        throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
      }
      if (req.user.role !== "super_admin" && event.owner_id !== req.user.id) {
        throw new AppError(403, "FORBIDDEN", "You can only retry your own events.");
      }

      await supabase
        .from("events")
        .update({ status: "processing", sync_error: null })
        .eq("id", event.id);

      await triggerSyncEvent({
        eventId: event.id,
        driveFolderId: event.drive_folder_id,
        forceResync: Boolean(req.body?.force_resync),
      });

      return sendSuccess(res, { status: "processing" });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /events/:id/invite & GET /events/:id/invite
 */
async function handleInvite(req, res, next) {
  try {
    const { data: event } = await supabase
      .from("events")
      .select("id, owner_id")
      .eq("id", req.params.id)
      .neq("status", "deleted")
      .maybeSingle();

    if (!event) {
      throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
    }
    if (req.user.role !== "super_admin" && event.owner_id !== req.user.id) {
      throw new AppError(403, "FORBIDDEN", "Only the event owner or Super Admin can manage invites.");
    }

    const { data: existing } = await supabase
      .from("event_invites")
      .select("*")
      .eq("event_id", event.id)
      .limit(1)
      .maybeSingle();

    const invite = existing || (await createUniqueInvite(event.id, req.user.id));

    return sendSuccess(res, {
      invite_code: invite.invite_code,
      join_url: `${config.frontendUrl}/join/${invite.invite_code}`,
    });
  } catch (err) {
    return next(err);
  }
}

router.post("/:id/invite", authenticate, requireRole("organizer", "super_admin"), handleInvite);
router.get("/:id/invite", authenticate, requireRole("organizer", "super_admin"), handleInvite);

/**
 * POST /events/:id/extension-request
 */
router.post(
  "/:id/extension-request",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      const requestedDays = Number(req.body.requested_days);
      const reason = req.body.reason ? String(req.body.reason).trim() : null;

      if (!Number.isInteger(requestedDays) || requestedDays <= 0 || requestedDays > 365) {
        throw new AppError(
          400,
          "INVALID_REQUESTED_DAYS",
          "requested_days must be an integer between 1 and 365."
        );
      }

      const { data: event } = await supabase
        .from("events")
        .select("id, owner_id")
        .eq("id", req.params.id)
        .neq("status", "deleted")
        .maybeSingle();

      if (!event) {
        throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
      }
      if (req.user.role !== "super_admin" && event.owner_id !== req.user.id) {
        throw new AppError(403, "FORBIDDEN", "You can only request extensions for your own events.");
      }

      const { data: requestRow, error } = await supabase
        .from("event_extension_requests")
        .insert({
          event_id: event.id,
          requested_by: req.user.id,
          requested_days: requestedDays,
          reason,
          status: "pending",
        })
        .select("*")
        .single();

      if (error) {
        throw new AppError(500, "EXTENSION_REQUEST_FAILED", error.message);
      }

      return sendSuccess(
        res,
        {
          id: requestRow.id,
          status: requestRow.status,
          requested_days: requestRow.requested_days,
        },
        201
      );
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /events/:id/my-photos
 * Retrieve matched photos for the authenticated attendee.
 */
router.get("/:id/my-photos", authenticate, async (req, res, next) => {
  try {
    const eventId = req.params.id;
    const { data: event } = await supabase
      .from("events")
      .select("id, status, expires_at")
      .eq("id", eventId)
      .neq("status", "deleted")
      .maybeSingle();

    if (!event) {
      throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
    }

    const { data: joinRow } = await supabase
      .from("event_user_joins")
      .select("id")
      .eq("event_id", eventId)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (!joinRow && req.user.role !== "super_admin") {
      throw new AppError(403, "FORBIDDEN", "Join this event first to view your matched photos.");
    }

    if (
      req.user.role === "user" &&
      (event.status === "expired" || new Date(event.expires_at).getTime() < Date.now())
    ) {
      throw new AppError(410, "EVENT_EXPIRED", "This event gallery has expired.");
    }

    if (req.user.face_profile_embedding) {
      await supabase.rpc("match_user_to_event_photos", {
        p_user_id: req.user.id,
        p_event_id: eventId,
        p_threshold: config.faceMatchThreshold,
      });
    }

    const { data: matches, error } = await supabase
      .from("user_event_matches")
      .select(
        "event_photo_id, similarity_score, is_liked, matched_at, event_photos(id, drive_file_id, file_name, thumbnail_url, mime_type)"
      )
      .eq("user_id", req.user.id)
      .eq("event_id", eventId)
      .order("similarity_score", { ascending: false });

    if (error) {
      throw new AppError(500, "MATCH_QUERY_FAILED", error.message);
    }

    const photos = (matches || [])
      .filter((m) => m.event_photos)
      .map((m) => ({
        photo_id: m.event_photo_id,
        drive_file_id: m.event_photos.drive_file_id,
        file_name: m.event_photos.file_name,
        thumbnail_url: m.event_photos.thumbnail_url,
        mime_type: m.event_photos.mime_type,
        similarity_score: Number(m.similarity_score?.toFixed(4) || 0),
        is_liked: m.is_liked,
        matched_at: m.matched_at,
      }));

    return sendSuccess(res, photos);
  } catch (err) {
    return next(err);
  }
});

/**
 * Shared photo streaming helper for /image and /download
 */
async function streamAuthorizedPhoto(req, res, next, disposition) {
  try {
    const { id: eventId, photo_id: photoId } = req.params;

    const { data: photo, error: photoError } = await supabase
      .from("event_photos")
      .select("id, event_id, drive_file_id, file_name, mime_type, events(owner_id, status)")
      .eq("id", photoId)
      .eq("event_id", eventId)
      .maybeSingle();

    if (photoError || !photo || photo.events?.status === "deleted") {
      throw new AppError(404, "PHOTO_NOT_FOUND", "Photo not found.");
    }

    const isOwnerOrAdmin =
      req.user.role === "super_admin" || photo.events?.owner_id === req.user.id;

    if (!isOwnerOrAdmin) {
      const { data: matchRow } = await supabase
        .from("user_event_matches")
        .select("id")
        .eq("user_id", req.user.id)
        .eq("event_id", eventId)
        .eq("event_photo_id", photoId)
        .maybeSingle();

      if (!matchRow) {
        throw new AppError(403, "FORBIDDEN", "You are not authorized to access this photo.");
      }
    }

    const { meta, stream } = await getDriveFileStream(photo.drive_file_id);
    const mimeType = meta.mimeType || photo.mime_type || "image/jpeg";
    const ext = getExtensionFromPhoto(photo);
    const downloadName = photo.file_name || `selfound_${photo.id.slice(0, 8)}.${ext}`;

    res.setHeader("Content-Type", mimeType);
    if (disposition === "attachment") {
      res.setHeader("Content-Disposition", `attachment; filename="${downloadName}"`);
    } else {
      res.setHeader("Content-Disposition", `inline; filename="${downloadName}"`);
      res.setHeader("Cache-Control", "private, max-age=3600");
    }

    stream.on("error", (streamErr) => {
      console.error("[Drive Stream Error]", streamErr.message);
      if (!res.headersSent) {
        next(new AppError(502, "DRIVE_STREAM_ERROR", "Failed to stream photo from Google Drive."));
      } else {
        res.end();
      }
    });

    stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

router.get("/:id/photos/:photo_id/image", authenticateMedia, (req, res, next) =>
  streamAuthorizedPhoto(req, res, next, "inline")
);

router.get("/:id/photos/:photo_id/download", authenticateMedia, (req, res, next) =>
  streamAuthorizedPhoto(req, res, next, "attachment")
);

/**
 * POST /events/:id/photos/download-all/zip
 * Stream a fast compressed ZIP archive containing all matched photos named selfound_1.ext, etc.
 */
router.post("/:id/photos/download-all/zip", authenticate, async (req, res, next) => {
  try {
    const eventId = req.params.id;
    const requestedIds = Array.isArray(req.body?.photo_ids) ? req.body.photo_ids : null;

    let query = supabase
      .from("user_event_matches")
      .select("event_photo_id, event_photos(id, drive_file_id, file_name, mime_type)")
      .eq("user_id", req.user.id)
      .eq("event_id", eventId)
      .order("matched_at", { ascending: true });

    if (requestedIds && requestedIds.length > 0) {
      query = query.in("event_photo_id", requestedIds);
    }

    const { data: matches, error } = await query;
    if (error) {
      throw new AppError(500, "ZIP_QUERY_FAILED", error.message);
    }

    const photos = (matches || []).map((m) => m.event_photos).filter(Boolean);
    if (photos.length === 0) {
      throw new AppError(404, "NO_MATCHED_PHOTOS", "No matched photos found to download.");
    }

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="selfound-photos-${eventId.slice(0, 8)}.zip"`
    );

    const archive = archiver("zip", { zlib: { level: 6 } });

    archive.on("warning", (warn) => {
      if (warn.code !== "ENOENT") {
        console.warn("[Archiver Warning]", warn);
      }
    });

    archive.on("error", (archiveErr) => {
      console.error("[Archiver Error]", archiveErr);
      if (!res.headersSent) {
        next(archiveErr);
      } else {
        res.end();
      }
    });

    archive.pipe(res);

    let index = 1;
    for (const photo of photos) {
      const ext = getExtensionFromPhoto(photo);
      const entryName = `selfound_${index}.${ext}`;
      index += 1;

      try {
        const { stream } = await getDriveFileStream(photo.drive_file_id);
        archive.append(stream, { name: entryName });
      } catch (fileErr) {
        console.warn(`[ZIP Skip] Failed fetching ${photo.drive_file_id}: ${fileErr.message}`);
      }
    }

    await archive.finalize();
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /events/:id/photos/:photoId/like & DELETE .../like
 */
async function updateLikeStatus(req, res, next, isLiked) {
  try {
    const { id: eventId, photoId } = req.params;
    const { data, error } = await supabase
      .from("user_event_matches")
      .update({ is_liked: isLiked })
      .eq("user_id", req.user.id)
      .eq("event_id", eventId)
      .eq("event_photo_id", photoId)
      .select("id, is_liked")
      .maybeSingle();

    if (error) {
      throw new AppError(500, "LIKE_UPDATE_FAILED", error.message);
    }
    if (!data) {
      throw new AppError(404, "MATCH_NOT_FOUND", "Matched photo not found for this user.");
    }

    return sendSuccess(res, { is_liked: data.is_liked });
  } catch (err) {
    return next(err);
  }
}

router.post("/:id/photos/:photoId/like", authenticate, (req, res, next) =>
  updateLikeStatus(req, res, next, true)
);
router.delete("/:id/photos/:photoId/like", authenticate, (req, res, next) =>
  updateLikeStatus(req, res, next, false)
);

/**
 * GET /events/:id/analytics
 */
router.get(
  "/:id/analytics",
  authenticate,
  requireRole("organizer", "super_admin"),
  async (req, res, next) => {
    try {
      const eventId = req.params.id;
      const { data: event } = await supabase
        .from("events")
        .select("id, owner_id, photo_count, status")
        .eq("id", eventId)
        .neq("status", "deleted")
        .maybeSingle();

      if (!event) {
        throw new AppError(404, "EVENT_NOT_FOUND", "Event not found.");
      }
      if (req.user.role !== "super_admin" && event.owner_id !== req.user.id) {
        throw new AppError(403, "FORBIDDEN", "Access denied.");
      }

      const [{ count: attendeesJoined }, { data: matchRows }] = await Promise.all([
        supabase
          .from("event_user_joins")
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId),
        supabase
          .from("user_event_matches")
          .select("user_id, is_liked")
          .eq("event_id", eventId),
      ]);

      const uniqueMatchedUsers = new Set((matchRows || []).map((r) => r.user_id));
      const likesCount = (matchRows || []).filter((r) => r.is_liked).length;
      const joined = attendeesJoined || 0;
      const matchRate = joined > 0 ? Number((uniqueMatchedUsers.size / joined).toFixed(2)) : 0;

      return sendSuccess(res, {
        event_id: eventId,
        photos_processed: event.photo_count || 0,
        attendees_joined: joined,
        matched_users: uniqueMatchedUsers.size,
        total_matches: (matchRows || []).length,
        likes_count: likesCount,
        match_rate: matchRate,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;

