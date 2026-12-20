import { syncUserDays } from "../lib/subscription.js";
import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Método no permitido" });
  }
  try {
    const telegramId = String(req.body?.telegramId || "").trim();
    const username = String(req.body?.username || "").trim().replace(/^@/, "");
    if (!telegramId) {
      return res.status(400).json({ success: false, message: "telegramId es obligatorio" });
    }
    const db = await getDb();
    const users = db.collection("users");
    const now = new Date();
    const updated = await users.findOneAndUpdate(
      { telegramId },
      {
        $setOnInsert: { telegramId, credits: 0, days: 0, daysExpiresAt: null, createdAt: now },
        $set: { username, updatedAt: now }
      },
      { upsert: true, returnDocument: "after" }
    );
    const user = await syncUserDays(users, updated, now);
    return res.status(200).json({
      success: true,
      message: "Usuario registrado o actualizado",
      user: {
        telegramId: user.telegramId,
        username: user.username || "",
        credits: Number(user.credits) || 0,
        days: Number(user.days) || 0,
        createdAt: user.createdAt || now
      }
    });
  } catch (error) {
    console.error("[register]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
