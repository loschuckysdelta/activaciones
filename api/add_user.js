import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";
import { DAY_MS, MAX_DAYS, expiryExpression, numeric, syncUserDays } from "../lib/subscription.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ success: false, message: "Método no permitido" });
  try {
    const body = req.body ?? {};
    const telegramId = String(body.telegramId || "").trim();
    if (!telegramId) return res.status(400).json({ success: false, message: "telegramId es obligatorio" });
    const patch = body.patch === true;
    const filter = { telegramId };
    const expected = [];
    const now = new Date();
    const fields = { updatedAt: now };
    if (!patch || Object.hasOwn(body, "username")) {
      fields.username = String(body.username || "").trim().replace(/^@/, "");
      if (patch) expected.push({ $eq: [{ $ifNull: ["$username", ""] }, { $literal: String(body.expected?.username ?? "") }] });
    }
    if (!patch || Object.hasOwn(body, "credits")) {
      const credits = Number(body.credits ?? 0);
      if (!Number.isSafeInteger(credits) || credits < 0) return res.status(400).json({ success: false, message: "credits inválido" });
      fields.credits = credits;
      if (patch) expected.push({ $eq: [numeric("$credits"), Number(body.expected?.credits ?? 0)] });
    }
    if (!patch || Object.hasOwn(body, "days")) {
      const days = Number(body.days ?? 0);
      if (!Number.isSafeInteger(days) || days < 0 || days > MAX_DAYS) return res.status(400).json({ success: false, message: "days inválido" });
      fields.days = days;
      fields.daysExpiresAt = days > 0 ? new Date(now.getTime() + days * DAY_MS) : null;
      if (patch) {
        const date = body.expected?.daysExpiresAt ? new Date(body.expected.daysExpiresAt) : null;
        if (date && Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: "Fecha inválida" });
        expected.push({ $eq: [expiryExpression, date] });
      }
    }
    if (expected.length) filter.$expr = { $and: expected };

    const users = (await getDb()).collection("users");
    const updated = patch && !expected.length ? await users.findOne(filter) :
      await users.findOneAndUpdate(filter, { $set: fields, $setOnInsert: { createdAt: now } },
        { upsert: !patch, returnDocument: "after" });
    if (!updated) return res.status(409).json({ success: false, message: "El registro cambió. Cierra el formulario y vuelve a abrirlo." });
    const user = await syncUserDays(users, updated, now);
    return res.status(200).json({
      success: true, message: "Registro guardado correctamente", user: {
        telegramId: user.telegramId, username: user.username || "", credits: Number(user.credits) || 0,
        days: user.days, daysExpiresAt: user.daysExpiresAt, createdAt: user.createdAt || now
      }
    });
  } catch (error) {
    console.error("[add_user]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
