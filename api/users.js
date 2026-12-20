import health from "../lib/health.js";
import { pageNumber, searchRegex } from "../lib/query.js";
import { getDb } from "../lib/mongodb.js";
import { daysExpression, effectiveExpiry, expiryExpression, numeric } from "../lib/subscription.js";

const fields = {
  _id: 0, telegramId: 1, username: { $ifNull: ["$username", ""] },
  credits: 1, days: 1, daysExpiresAt: 1, updatedAt: { $ifNull: ["$updatedAt", null] },
  createdAt: { $ifNull: ["$createdAt", { $ifNull: ["$updatedAt", null] }] }
};
const categories = ["total", "paid", "free", "expired", "credits", "days"];
const sortFields = ["updatedAt", "createdAt", "telegramId", "days", "credits"];

export default async function handler(req, res) {
  if (req.query?.health === "1") return health(req, res);
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ success: false, message: "Método no permitido" });
  try {
    const users = (await getDb()).collection("users");
    const now = new Date();
    const legacy = {
      days: { $exists: true, $nin: [0, null] },
      $expr: { $and: [{ $eq: [expiryExpression, null] }, { $gt: [numeric("$days"), 0] }] }
    };
    // Inicializa fechas heredadas solamente cuando aún faltan. El filtro protege las escrituras concurrentes.
    await users.updateMany(legacy, [{ $set: { daysExpiresAt: effectiveExpiry(now) } }]);
    const computed = [
      { $set: { daysExpiresAt: effectiveExpiry(now), credits: numeric("$credits") } },
      { $set: {
        days: daysExpression("$daysExpiresAt", now),
        status: { $switch: { branches: [
          { case: { $gt: ["$daysExpiresAt", now] }, then: "paid" },
          { case: { $eq: ["$daysExpiresAt", null] }, then: "free" }
        ], default: "expired" } }
      } }
    ];
    if (req.query.page === undefined && req.query.summary !== "1") {
      const rows = await users.aggregate([
        { $sort: { updatedAt: -1, _id: -1 } }, ...computed, { $project: fields }
      ], { allowDiskUse: true }).toArray();
      return res.status(200).json({ success: true, users: rows });
    }

    const counts = {
      _id: null, total: { $sum: 1 }, sumCredits: { $sum: "$credits" },
      ...Object.fromEntries(categories.slice(1).map(category => [category, {
        $sum: { $cond: [
          ["days", "credits"].includes(category) ? { $gt: ["$" + category, 0] } : { $eq: ["$status", category] }, 1, 0
        ] }
      }]))
    };
    const emptyCounts = Object.fromEntries([...categories, "sumCredits"].map(category => [category, 0]));
    if (req.query.summary === "1") {
      const [stats] = await users.aggregate([...computed, { $group: counts }, { $project: { _id: 0 } }]).toArray();
      return res.status(200).json({ success: true, stats: stats ?? emptyCounts });
    }

    const page = pageNumber(req.query.page);
    const sort = sortFields.includes(req.query.sort) ? req.query.sort : "updatedAt";
    const dir = req.query.dir === "asc" ? 1 : -1;
    const category = req.query.category;
    const match = { $and: [{}] };
    if (category === "days" || category === "credits") match.$and.push({ [category]: { $gt: 0 } });
    if (["paid", "free", "expired"].includes(category)) match.$and.push({ status: category });
    if (req.query.version === "pago") match.$and.push({ status: { $ne: "free" } });
    if (req.query.version === "gratis") match.$and.push({ status: "free" });
    if (["paid", "free", "expired"].includes(req.query.status)) match.$and.push({ status: req.query.status });
    const regex = searchRegex(req.query.q);
    if (regex) match.$and.push({ $or: [{ telegramId: regex }, { username: regex }] });
    const [result] = await users.aggregate([...computed,
      { $facet: {
        stats: [{ $group: counts }, { $project: { _id: 0 } }],
        total: [{ $match: match }, { $count: "value" }],
        users: [{ $match: match }, { $sort: { [sort]: dir, _id: dir } },
          { $skip: (page - 1) * 10 }, { $limit: 10 }, { $project: fields }]
      } }
    ]).toArray();
    return res.status(200).json({
      success: true, users: result.users, total: result.total[0]?.value ?? 0, stats: result.stats[0] ?? emptyCounts
    });
  } catch (error) {
    console.error("[users]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
