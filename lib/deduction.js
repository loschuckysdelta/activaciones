import { getClient, getDb } from "./mongodb.js";
import { requireAdmin } from "./auth.js";
import { calculatedUser, DAY_MS, dayUpdate, daysExpression, effectiveExpiry, MAX_DAYS } from "./subscription.js";

export function deductBalance(type) {
  return async function handler(req, res) {
    if (!requireAdmin(req, res)) return;
    if (req.method !== "POST") return res.status(405).json({ success: false, message: "Método no permitido" });
    const telegramId = String(req.body?.telegramId || "").trim();
    const amount = Number(req.body?.amount);
    const key = req.headers["idempotency-key"];
    if (!telegramId) return res.status(400).json({ success: false, message: "telegramId es obligatorio" });
    if (!Number.isSafeInteger(amount) || amount <= 0 || (type === "days" && amount > MAX_DAYS)) {
      return res.status(400).json({ success: false, message: "amount inválido" });
    }
    if (key !== undefined && (typeof key !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(key))) {
      return res.status(400).json({ success: false, message: "Idempotency-Key inválida" });
    }

    try {
      const db = await getDb();
      const users = db.collection("users");
      const events = db.collection("balance_deductions");
      async function deduct(session) {
        const now = new Date();
        const expiry = effectiveExpiry(now);
        const filter = type === "credits" ? { credits: { $gte: amount } } :
          { $expr: { $gte: [daysExpression(expiry, now), amount] } };
        const update = type === "credits" ? { $inc: { credits: -amount }, $set: { updatedAt: now } } :
          dayUpdate({ $subtract: [expiry, amount * DAY_MS] }, now);
        const updated = await users.findOneAndUpdate({ telegramId, ...filter }, update, { session, returnDocument: "after" });
        if (updated) return { status: 200, body: {
          success: true, message: `Se descontaron ${amount} ${type === "credits" ? "créditos" : "días"}`,
          deducted: amount, user: calculatedUser(updated, now)
        } };
        const user = await users.findOne({ telegramId }, { session });
        if (!user) return { status: 404, body: { success: false, message: "Usuario no encontrado" } };
        return { status: 409, body: { success: false,
          message: type === "credits" ? "Créditos insuficientes" : "Días insuficientes", user: calculatedUser(user, now)
        } };
      }

      if (!key) {
        const { status, body } = await deduct();
        return res.status(status).json(body);
      }

      const id = JSON.stringify([telegramId, type, key]);
      const client = await getClient();
      function replay(event) {
        return event.amount === amount
          ? { status: 200, body: event.body }
          : { status: 409, body: { success: false, message: "Idempotency-Key ya utilizada con otro importe" } };
      }
      let result;
      try {
        result = await client.withSession(session => session.withTransaction(async () => {
          const event = await events.findOne({ _id: id }, { session });
          if (event) return replay(event);
          const outcome = await deduct(session);
          if (outcome.status === 200) {
            await events.insertOne({ _id: id, amount, body: outcome.body, createdAt: new Date() }, { session });
          }
          return outcome;
        }));
      } catch (error) {
        if (error.code !== 11000) throw error;
        const event = await events.findOne({ _id: id });
        if (!event) throw error;
        result = replay(event);
      }
      return res.status(result.status).json(result.body);
    } catch (error) {
      console.error("[deduct]", error.name, error.code);
      return res.status(500).json({ success: false, message: "Error interno del servidor" });
    }
  };
}
