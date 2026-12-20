import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_SECONDS = 8 * 60 * 60;
const cookieName = "activation_session";

export function equalSecret(value, expected) {
  if (typeof value !== "string" || !expected) return false;
  const actual = Buffer.from(value);
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

function signature(expiry) {
  return createHmac("sha256", process.env.PANEL_PASSWORD).update("activation-session:" + expiry).digest("base64url");
}

export function hasSession(req) {
  const token = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(cookieName + "="))?.split("=")[1];
  if (!token || !process.env.PANEL_PASSWORD) return false;
  const [expiry, tag] = token.split(".");
  return /^\d+$/.test(expiry) && Number(expiry) > Date.now() && equalSecret(tag, signature(expiry));
}

export function sameOrigin(req) {
  const origin = req.headers.origin;
  return req.headers["sec-fetch-site"] !== "cross-site" &&
    (!origin || origin === (process.env.PANEL_ORIGIN || `https://${req.headers.host}`) ||
      (process.env.NODE_ENV !== "production" && origin === `http://${req.headers.host}`));
}

export function sessionCookie(clear = false) {
  const expiry = String(Date.now() + SESSION_SECONDS * 1000);
  const value = clear ? "" : expiry + "." + signature(expiry);
  return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : SESSION_SECONDS}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

export function requireAdmin(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (equalSecret(bearer, process.env.BOT_API_TOKEN)) return true;
  if (hasSession(req) && (req.method === "GET" || sameOrigin(req))) return true;
  res.status(401).json({ success: false, message: "Autenticación requerida" });
  return false;
}
