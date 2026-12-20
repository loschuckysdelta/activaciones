import { equalSecret, hasSession, sameOrigin, sessionCookie } from "../lib/auth.js";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ authenticated: hasSession(req) });
  if (!["POST", "DELETE"].includes(req.method)) return res.status(405).json({ success: false });
  if (!sameOrigin(req)) return res.status(403).json({ success: false, message: "Origen no autorizado" });
  if (req.method === "POST") {
    if (!process.env.PANEL_PASSWORD) return res.status(503).json({ success: false, message: "Acceso administrativo sin configurar" });
    if (!equalSecret(req.body?.password, process.env.PANEL_PASSWORD)) {
      return res.status(401).json({ success: false, message: "Contraseña incorrecta" });
    }
  }
  res.setHeader("Set-Cookie", sessionCookie(req.method === "DELETE"));
  return res.status(200).json({ success: true });
}
