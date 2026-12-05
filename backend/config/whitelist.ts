export const whitelist = (process.env.FRONTEND_HOST || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
