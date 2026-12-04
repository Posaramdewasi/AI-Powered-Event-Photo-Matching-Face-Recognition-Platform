import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_ROOT = path.resolve(__dirname, "..");
export const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || "development",
  supabaseUrl: (process.env.SUPABASE_URL || "").trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || "").trim(),
  mlWorkerUrl: (process.env.ML_WORKER_URL || "http://localhost:8000").replace(/\/+$/, ""),
  mlWorkerSecret: (process.env.ML_WORKER_SECRET || "").trim(),
  frontendUrl: (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, ""),
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || "").trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || "").trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(),
  googleServiceAccountKey: (process.env.GOOGLE_SERVICE_ACCOUNT_KEY || "").trim(),
  faceMatchThreshold: Number(process.env.FACE_MATCH_THRESHOLD || 0.42),
};

export function resolveServiceAccountPath() {
  const candidates = [
    path.join(BACKEND_ROOT, "service-account.json"),
    path.join(REPO_ROOT, "service-account.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

