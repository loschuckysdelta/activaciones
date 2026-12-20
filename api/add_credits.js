import { syncUserDays } from "../lib/subscription.js";
import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ success: false, message: "Método no permitido" });
  try {
    const telegramId = String(req.body?.telegramId || "").trim();
    const amount = Number(req.body?.amount);
    if (!telegramId) return res.status(400).json({ success: false, message: "telegramId es obligatorio" });
    if (!Number.isSafeInteger(amount) || amount <= 0) return res.status(400).json({ success: false, message: "amount inválido" });
    const db = await getDb();
    const users = db.collection("users");
    const now = new Date();
    const updated = await users.findOneAndUpdate(
      { telegramId },
      { $setOnInsert: { telegramId, username: "", days: 0, daysExpiresAt: null, createdAt: now }, $inc: { credits: amount }, $set: { updatedAt: now } },
      { upsert: true, returnDocument: "after" }
    );
    const user = await syncUserDays(users, updated, now);
    return res.status(200).json({ success: true, message: `Se agregaron ${amount} créditos`, user });
  } catch (error) {
    console.error("[add_credits]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
