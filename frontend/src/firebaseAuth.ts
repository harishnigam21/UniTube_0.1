"use client";

import { getApps, initializeApp } from "firebase/app";
import { browserPopupRedirectResolver, getAuth, initializeAuth, inMemoryPersistence } from "firebase/auth";

export function firebaseAuth(name: "phone" | "google") {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !authDomain || !projectId) throw new Error("Firebase sign-in is not configured.");
  const existing = getApps().find((app) => app.name === name);
  if (existing) return getAuth(existing);
  const app = initializeApp({ apiKey, authDomain, projectId }, name);
  return initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
}
