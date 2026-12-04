import crypto from "node:crypto";
import Razorpay from "razorpay";
import { config } from "../config.js";

let _razorpay = null;

export function getRazorpayClient() {
  if (_razorpay) return _razorpay;
  if (!config.razorpayKeyId || !config.razorpayKeySecret) {
    throw new Error(
      "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured to generate payment links."
    );
  }
  _razorpay = new Razorpay({
    key_id: config.razorpayKeyId,
    key_secret: config.razorpayKeySecret,
  });
  return _razorpay;
}

/**
 * Generate a Razorpay Payment Link for an organizer access/renewal quote.
 */
export async function createQuotePaymentLink({
  requestId,
  amount,
  fullName,
  email,
  phone,
  estimatedEvents,
  notes,
}) {
  const client = getRazorpayClient();
  const amountInPaise = Math.round(Number(amount) * 100);

  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw new Error("Quote amount must be at least 1.00 INR (100 paise).");
  }

  const link = await client.paymentLink.create({
    amount: amountInPaise,
    currency: "INR",
    accept_partial: false,
    description: notes || `Selfound Organizer Plan (${estimatedEvents} events)`,
    customer: {
      name: fullName,
      email,
      contact: phone,
    },
    notify: {
      sms: Boolean(phone),
      email: Boolean(email),
    },
    reminder_enable: true,
    notes: {
      organizer_request_id: String(requestId),
      estimated_events: String(estimatedEvents || 1),
    },
    callback_url: `${config.frontendUrl}/login`,
    callback_method: "get",
  });

  return link;
}

/**
 * Validate x-razorpay-signature against raw request body using HMAC SHA256.
 */
export function verifyRazorpayWebhookSignature(rawBody, signature) {
  if (!config.razorpayWebhookSecret) {
    throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured.");
  }
  if (!rawBody || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", config.razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(String(signature), "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

