import crypto from "crypto";
import { redirect } from "react-router";

const COOKIE_NAME = "cs_admin";
const SESSION_SECONDS = 24 * 60 * 60;

function adminPassword() {
  const configured = process.env.DEVELOPER_ADMIN_PASSWORD;
  if (configured) return configured;
  // A guessable default must never open the panel on the live server.
  return process.env.NODE_ENV === "production" ? null : "admin123";
}

// Signed with the password too, so changing it signs everyone out.
function sign(expires) {
  return crypto
    .createHmac("sha256", `${process.env.SHOPIFY_API_SECRET || ""}:${adminPassword()}`)
    .update(`admin:${expires}`)
    .digest("hex");
}

export function safeEqual(a, b) {
  const hash = (v) => crypto.createHash("sha256").update(String(v ?? "")).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

export function isAdminLoginConfigured() {
  return Boolean(adminPassword());
}

export function checkAdminPassword(password) {
  const expected = adminPassword();
  return Boolean(expected) && safeEqual(password, expected);
}

const cookie = (value, maxAge) => {
  const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${maxAge}`;
};

export function createAdminCookie() {
  const expires = Date.now() + SESSION_SECONDS * 1000;
  return cookie(`${expires}.${sign(expires)}`, SESSION_SECONDS);
}

export const clearAdminCookie = () => cookie("", 0);

export function isAdminRequest(request) {
  if (!adminPassword()) return false;
  const match = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=(\\d+)\\.([a-f0-9]+)`));
  if (!match) return false;
  return Number(match[1]) > Date.now() && safeEqual(match[2], sign(match[1]));
}

export function requireAdmin(request) {
  if (!isAdminRequest(request)) throw redirect("/super-admin/login");
}
