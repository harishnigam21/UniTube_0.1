import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { requireEnv } from "./env.js";
import { HttpError } from "../middlewares/httpError.js";

function firebaseApp() {
  const existing = getApps()[0];
  if (existing) return existing;
  try {
    const projectId = requireEnv("FIREBASE_PROJECT_ID");
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    return initializeApp({
      projectId,
      credential: serviceAccount ? cert(JSON.parse(serviceAccount)) : applicationDefault(),
    });
  } catch (error) {
    console.error("Firebase Auth initialization failed:", error instanceof Error ? error.name : "UnknownError");
    throw new HttpError(503, "Mobile or Google verification is temporarily unavailable. Try again later.");
  }
}

export async function firebaseProof(value: unknown, provider: "phone" | "google.com") {
  if (typeof value !== "string" || !value || value.length > 8192) return null;
  const app = firebaseApp();
  try {
    const token = await getAuth(app).verifyIdToken(value, true);
    const age = Date.now() / 1000 - token.auth_time;
    return token.firebase.sign_in_provider === provider && age >= -30 && age <= 600 ? token : null;
  } catch {
    return null;
  }
}
