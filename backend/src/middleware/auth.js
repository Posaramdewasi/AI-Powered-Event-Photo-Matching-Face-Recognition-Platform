import { supabase } from "../services/supabase.js";
import { AppError } from "./errorHandler.js";

async function verifyBearerToken(token) {
  if (!token) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication token is required.");
  }

  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData?.user) {
    throw new AppError(401, "INVALID_TOKEN", "Invalid or expired authentication token.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("*")
    .eq("id", authData.user.id)
    .single();

  if (profileError || !profile) {
    throw new AppError(401, "USER_PROFILE_NOT_FOUND", "User profile record not found.");
  }

  return profile;
}

function extractBearer(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

/**
 * Standard JWT authentication middleware via Authorization: Bearer <token>.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = extractBearer(req);
    req.user = await verifyBearerToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Media streaming auth allowing either Authorization header or ?token= query param
 * so browser <img> tags and direct download links work securely.
 */
export async function authenticateMedia(req, _res, next) {
  try {
    const token = extractBearer(req) || (typeof req.query.token === "string" ? req.query.token.trim() : null);
    req.user = await verifyBearerToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Role-based access control guard.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, "FORBIDDEN", "You do not have permission to perform this action.")
      );
    }
    return next();
  };
}

