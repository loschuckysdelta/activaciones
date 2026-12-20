import { MAX_DAYS } from "../lib/subscription.js";
import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";
import { addSubscriptionDays } from "../lib/subscription.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ success: false, message: "Método no permitido" });
  try {
    const telegramId = String(req.body?.telegramId || "").trim();
    const amount = Number(req.body?.amount);
    if (!telegramId) return res.status(400).json({ success: false, message: "telegramId es obligatorio" });
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_DAYS) return res.status(400).json({ success: false, message: "amount inválido" });
    const db = await getDb();
    const user = await addSubscriptionDays(db.collection("users"), telegramId, amount, new Date());
    return res.status(200).json({ success: true, message: `Se agregaron ${amount} días`, user });
  } catch (error) {
    console.error("[add_days]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
