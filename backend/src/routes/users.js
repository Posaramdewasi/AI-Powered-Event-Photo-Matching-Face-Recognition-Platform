import express from "express";
import multer from "multer";
import { authenticate } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import { triggerProcessProfile } from "../services/mlWorker.js";
import { supabase } from "../services/supabase.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, "INVALID_FILE_TYPE", "Only JPEG, PNG, and WEBP images are allowed."));
    }
  },
});

function sanitizeUser(user) {
  return {
    id: user.id,
    role: user.role,
    full_name: user.full_name,
    phone: user.phone,
    email: user.email,
    face_profile_status: user.face_profile_status,
    face_profile_processed_at: user.face_profile_processed_at,
    has_face_embedding: Boolean(user.face_profile_embedding),
    event_cap: user.event_cap,
    events_used: user.events_used,
    subscription_expires_at: user.subscription_expires_at,
    subscription_status: user.subscription_status,
    created_at: user.created_at,
  };
}

/**
 * GET /users/profile
 */
router.get("/profile", authenticate, async (req, res, next) => {
  try {
    return sendSuccess(res, sanitizeUser(req.user));
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /users/profile
 */
router.put("/profile", authenticate, async (req, res, next) => {
  try {
    const fullName =
      typeof req.body.full_name === "string" ? req.body.full_name.trim() : req.user.full_name;
    const phone =
      typeof req.body.phone === "string" ? req.body.phone.trim() : req.user.phone;

    if (!fullName || !phone) {
      throw new AppError(400, "VALIDATION_ERROR", "full_name and phone cannot be empty.");
    }

    const { data, error } = await supabase
      .from("users")
      .update({ full_name: fullName, phone })
      .eq("id", req.user.id)
      .select("*")
      .single();

    if (error) {
      throw new AppError(500, "PROFILE_UPDATE_FAILED", error.message);
    }

    return sendSuccess(res, sanitizeUser(data));
  } catch (err) {
    return next(err);
  }
});

/**
 * PUT /users/profile/face-photos
 * Replaces the user's reference selfie and recomputes their 512d face embedding.
 */
router.put(
  "/profile/face-photos",
  authenticate,
  upload.single("face_photo"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        throw new AppError(400, "MISSING_FACE_PHOTO", "face_photo file is required.");
      }

      const ext =
        req.file.mimetype === "image/png"
          ? "png"
          : req.file.mimetype === "image/webp"
            ? "webp"
            : "jpg";
      const storagePath = `${req.user.id}/reference_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("face_profiles")
        .upload(storagePath, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: true,
        });

      if (uploadError) {
        throw new AppError(500, "STORAGE_UPLOAD_FAILED", "Failed to upload reference selfie.");
      }

      const { error: updateError } = await supabase
        .from("users")
        .update({
          face_photo_path: storagePath,
          face_profile_status: "processing",
        })
        .eq("id", req.user.id);

      if (updateError) {
        throw new AppError(500, "PROFILE_UPDATE_FAILED", updateError.message);
      }

      triggerProcessProfile({
        userId: req.user.id,
        storagePath,
        background: true,
      }).catch(async (err) => {
        console.error("[Face Photo Update ML Error]", err.message);
        await supabase
          .from("users")
          .update({ face_profile_status: "failed" })
          .eq("id", req.user.id);
      });

      return sendSuccess(res, {
        face_profile_status: "processing",
        message: "Reference selfie uploaded. Recomputing facial embedding.",
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;

