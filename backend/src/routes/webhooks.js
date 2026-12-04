import crypto from "node:crypto";
import express from "express";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import { verifyRazorpayWebhookSignature } from "../services/razorpayClient.js";
import { supabase } from "../services/supabase.js";

const router = express.Router();

const SUPPORTED_EVENTS = new Set([
  "payment.captured",
  "order.paid",
  "payment_link.paid",
]);

/**
 * POST /webhooks/razorpay
 * Validates HMAC SHA256 signature against req.rawBody, enforces idempotency,
 * and auto-provisions or tops up organizer subscriptions.
 */
router.post("/razorpay", async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    if (!verifyRazorpayWebhookSignature(req.rawBody, signature)) {
      throw new AppError(401, "INVALID_WEBHOOK_SIGNATURE", "Invalid Razorpay webhook signature.");
    }

    const eventType = req.body?.event || "";
    if (!SUPPORTED_EVENTS.has(eventType)) {
      return sendSuccess(res, { ignored: true, event: eventType });
    }

    const paymentEntity = req.body?.payload?.payment?.entity || null;
    const paymentLinkEntity = req.body?.payload?.payment_link?.entity || null;
    const orderEntity = req.body?.payload?.order?.entity || null;

    const paymentId = paymentEntity?.id || null;
    const paymentLinkId = paymentLinkEntity?.id || paymentEntity?.notes?.payment_link_id || null;
    const notes =
      paymentLinkEntity?.notes || paymentEntity?.notes || orderEntity?.notes || {};
    const requestIdFromNotes = notes.organizer_request_id || null;

    const uniqueId = paymentId || paymentLinkId || orderEntity?.id;
    const eventKey = `${eventType}:${uniqueId || crypto.createHash("sha256").update(req.rawBody).digest("hex")}`;

    // Find matching organizer_request
    let orgReq = null;
    if (requestIdFromNotes) {
      const { data } = await supabase
        .from("organizer_requests")
        .select("*")
        .eq("id", requestIdFromNotes)
        .maybeSingle();
      orgReq = data;
    } else if (paymentLinkId) {
      const { data } = await supabase
        .from("organizer_requests")
        .select("*")
        .eq("payment_link_id", paymentLinkId)
        .maybeSingle();
      orgReq = data;
    }

    // Idempotency guard
    const { error: idempotencyError } = await supabase
      .from("razorpay_webhook_events")
      .insert({
        event_key: eventKey,
        event_type: eventType,
        payment_id: paymentId,
        payment_link_id: paymentLinkId,
        organizer_request_id: orgReq?.id || null,
        payload: req.body,
      });

    if (idempotencyError?.code === "23505") {
      return sendSuccess(res, { status: "already_processed", event_key: eventKey });
    }
    if (idempotencyError) {
      throw new AppError(500, "WEBHOOK_LOG_FAILED", idempotencyError.message);
    }

    if (!orgReq) {
      return sendSuccess(res, {
        status: "logged_unmatched",
        message: "Payment recorded, no matching organizer_request found.",
      });
    }

    if (orgReq.status === "approved") {
      return sendSuccess(res, { status: "already_approved", request_id: orgReq.id });
    }

    const grantedEvents = Math.max(1, Number(orgReq.estimated_events || 1));
    const oneYearMs = 365 * 24 * 3600 * 1000;

    let targetUserId = orgReq.user_id || null;
    if (!targetUserId) {
      const { data: existingUser } = await supabase
        .from("users")
        .select("id, event_cap, subscription_expires_at")
        .eq("email", orgReq.email.toLowerCase())
        .maybeSingle();

      if (existingUser) {
        targetUserId = existingUser.id;
      } else {
        const tempPassword = crypto.randomBytes(16).toString("hex");
        const { data: createdAuth, error: createAuthErr } =
          await supabase.auth.admin.createUser({
            email: orgReq.email.toLowerCase(),
            password: tempPassword,
            email_confirm: true,
            user_metadata: {
              full_name: orgReq.full_name,
              phone: orgReq.phone,
              role: "organizer",
            },
          });

        if (createAuthErr || !createdAuth?.user) {
          throw new AppError(
            500,
            "WEBHOOK_PROVISION_FAILED",
            createAuthErr?.message || "Failed to provision organizer Auth account."
          );
        }
        targetUserId = createdAuth.user.id;
      }
    }

    const { data: currentProfile } = await supabase
      .from("users")
      .select("event_cap, subscription_expires_at")
      .eq("id", targetUserId)
      .maybeSingle();

    const currentCap = Number(currentProfile?.event_cap || 0);
    const currentExpiry = currentProfile?.subscription_expires_at
      ? new Date(currentProfile.subscription_expires_at).getTime()
      : Date.now();
    const newExpiry = new Date(Math.max(Date.now(), currentExpiry) + oneYearMs).toISOString();

    await supabase.from("users").upsert(
      {
        id: targetUserId,
        role: "organizer",
        full_name: orgReq.full_name,
        phone: orgReq.phone,
        email: orgReq.email.toLowerCase(),
        event_cap: currentCap + grantedEvents,
        subscription_expires_at: newExpiry,
        subscription_status: "active",
      },
      { onConflict: "id" }
    );

    await supabase
      .from("organizer_requests")
      .update({
        status: "approved",
        user_id: targetUserId,
      })
      .eq("id", orgReq.id);

    return sendSuccess(res, {
      status: "provisioned",
      organizer_id: targetUserId,
      event_cap: currentCap + grantedEvents,
      subscription_expires_at: newExpiry,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

