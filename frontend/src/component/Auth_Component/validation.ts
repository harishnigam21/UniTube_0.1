export const validEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const validSignupEmail = (value: string) =>
  validEmail(value) && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value.trim());
export const validMobile = (value: string) => /^[6-9]\d{9}$/.test(value);
export const validOtp = (value: string) => /^\d{6}$/.test(value);
export const passwordBytes = (value: string) => new TextEncoder().encode(value).length;

export function passwordError(password: string, confirmation: string) {
  if (password.length < 8 || passwordBytes(password) > 72 || /\s/.test(password) ||
      !/[A-Z]/.test(password) || !/\d/.test(password) || !/[!@#$%^&*()_+]/.test(password)) {
    return "Use at least 8 characters with an uppercase letter, a number and a symbol. Avoid spaces and stay within 72 bytes.";
  }
  return password === confirmation ? "" : "Passwords do not match.";
}
