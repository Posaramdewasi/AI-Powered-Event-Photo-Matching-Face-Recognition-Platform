import express from "express";
import multer from "multer";
import { authenticate } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../middleware/errorHandler.js";
import { triggerProcessProfile } from "../services/mlWorker.js";
import { createSupabaseAuthClient, supabase } from "../services/supabase.js";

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

function getExtFromMime(mime) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

/**
 * POST /auth/signup
 * Multipart registration with reference selfie + mandatory biometric terms acceptance.
 */
router.post("/signup", upload.single("face_photo"), async (req, res, next) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();
    const phone = (req.body.phone || "").trim();
    const password = req.body.password || "";
    const fullName = (req.body.full_name || "").trim();
    const termsAccepted =
      req.body.terms_accepted === true || req.body.terms_accepted === "true";

    if (!email || !phone || !password || !fullName) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "full_name, email, phone, and password are required."
      );
    }
    if (password.length < 6) {
      throw new AppError(
        400,
        "WEAK_PASSWORD",
        "Password must be at least 6 characters long."
      );
    }
    if (!termsAccepted) {
      throw new AppError(
        400,
        "TERMS_NOT_ACCEPTED",
        "You must accept the Biometrics Terms & Conditions before creating an account."
      );
    }
    if (!req.file) {
      throw new AppError(
        400,
        "MISSING_FACE_PHOTO",
        "A clear reference selfie photo (face_photo) is required."
      );
    }

    // Ensure phone is not already used
    const { data: existingPhone } = await supabase
      .from("users")
      .select("id")
      .eq("phone", phone)
      .limit(1);

    if (existingPhone && existingPhone.length > 0) {
      throw new AppError(
        409,
        "PHONE_ALREADY_EXISTS",
        "An account with this phone number already exists."
      );
    }

    const { data: createdAuth, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        phone,
        role: "user",
      },
    });

    if (createError || !createdAuth?.user) {
      const code = createError?.message?.toLowerCase().includes("already")
        ? "EMAIL_ALREADY_EXISTS"
        : "SIGNUP_FAILED";
      throw new AppError(
        code === "EMAIL_ALREADY_EXISTS" ? 409 : 400,
        code,
        createError?.message || "Could not create user account."
      );
    }

    const userId = createdAuth.user.id;
    const ext = getExtFromMime(req.file.mimetype);
    const storagePath = `${userId}/reference_${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("face_profiles")
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: true,
      });

    if (uploadError) {
      await supabase.auth.admin.deleteUser(userId).catch(() => {});
      throw new AppError(500, "STORAGE_UPLOAD_FAILED", "Failed to store reference selfie.");
    }

    const { error: userUpdateError } = await supabase.from("users").upsert(
      {
        id: userId,
        role: "user",
        full_name: fullName,
        phone,
        email,
        face_photo_path: storagePath,
        face_profile_status: "processing",
        terms_accepted_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (userUpdateError) {
      throw new AppError(500, "PROFILE_SAVE_FAILED", "Failed to save user profile.");
    }

    // Trigger asynchronous ML worker embedding extraction
    triggerProcessProfile({
      userId,
      storagePath,
      background: true,
    }).catch(async (err) => {
      console.error("[Signup ML Trigger Error]", err.message);
      await supabase
        .from("users")
        .update({ face_profile_status: "failed" })
        .eq("id", userId);
    });

    return sendSuccess(
      res,
      {
        user: {
          id: userId,
          email,
          role: "user",
        },
        face_profile_status: "processing",
      },
      201
    );
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /auth/login
 * Unified login accepting either email or phone number + password.
 */
router.post("/login", async (req, res, next) => {
  try {
    const rawIdentifier = (
      req.body.identifier ||
      req.body.email ||
      req.body.phone ||
      ""
    ).trim();
    const password = req.body.password || "";

    if (!rawIdentifier || !password) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Email or phone number and password are required."
      );
    }

    let resolvedEmail = rawIdentifier.toLowerCase();
    if (!rawIdentifier.includes("@")) {
      const { data: userMatch, error: lookupError } = await supabase
        .from("users")
        .select("email")
        .eq("phone", rawIdentifier)
        .limit(1)
        .maybeSingle();

      if (lookupError || !userMatch?.email) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid phone number or password.");
      }
      resolvedEmail = userMatch.email;
    }

    const authClient = createSupabaseAuthClient();
    const { data: signInData, error: signInError } =
      await authClient.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

    if (signInError || !signInData?.session) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid credentials.");
    }

    const { data: profile } = await supabase
      .from("users")
      .select(
        "id, role, full_name, phone, email, face_profile_status, face_profile_processed_at, event_cap, events_used, subscription_expires_at, subscription_status"
      )
      .eq("id", signInData.user.id)
      .single();

    return sendSuccess(res, {
      session: signInData.session,
      user: profile,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /auth/face-profile-status
 * Polls the user's biometric embedding extraction status.
 */
router.get("/face-profile-status", authenticate, async (req, res, next) => {
  try {
    return sendSuccess(res, {
      status: req.user.face_profile_status,
      processed_at: req.user.face_profile_processed_at,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

