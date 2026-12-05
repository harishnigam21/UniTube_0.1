export function requireEnv(name: "DB_STRING" | "ACCESS_TOKEN_KEY" | "REFRESH_TOKEN_KEY"): string {
  const value = process.env[name];
  if (!value) throw new Error("Missing environment variable " + name);
  return value;
}
