export function normalizeStoredPhone(value?: string | null) {
  const phone = value?.trim() ?? "";
  const compact = phone.replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(compact)) return "+91" + compact;
  if (/^91\d{10}$/.test(compact)) return "+" + compact;
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : phone;
}

export function validIndianMobile(value: unknown): value is string {
  return typeof value === "string" && /^\+91[6-9]\d{9}$/.test(normalizeStoredPhone(value));
}
