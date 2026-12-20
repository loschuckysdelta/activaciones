import { pageNumber, searchRegex } from "../lib/query.js";
import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  try {
    const db = await getDb();
    const sales = db.collection("sales");
    if (req.method === "GET") {
      if (req.query?.summary === "1") {
        return res.status(200).json({ success: true, total: await sales.countDocuments({}) });
      }
      const query = req.query ?? {};
      const paged = query.page !== undefined;
      const filter = {};
      const conditions = [];
      if (paged) {
        const regex = searchRegex(query.q);
        if (regex) conditions.push({ $or: [{ telegramId: regex }, { username: regex }, { email: regex }] });
        if (query.product) conditions.push({ $or: [
          { products: String(query.product) },
          { $and: [{ $expr: { $not: [{ $isArray: "$products" }] } }, { product: String(query.product) }] }
        ] });
        const period = Number(query.period);
        if ([1, 7, 30].includes(period)) {
          const threshold = new Date(Date.now() - period * 86400000);
          conditions.push({ $or: [{ createdAt: { $gte: threshold } }, { createdAt: { $gte: threshold.toISOString() } }] });
        }
        if (conditions.length) filter.$and = conditions;
      }
      const direction = paged && query.dir === "asc" ? 1 : -1;
      const cursor = sales.find(filter).sort({ createdAt: direction, _id: direction });
      if (paged) cursor.skip((pageNumber(query.page) - 1) * 10).limit(10);
      else cursor.limit(300);
      const [data, total, products, legacyProducts] = await Promise.all([
        cursor.toArray(), sales.countDocuments(filter),
        paged && query.facets === "1" ? sales.distinct("products", { products: { $type: "array" } }) : null,
        paged && query.facets === "1" ? sales.distinct("product", { $expr: { $not: [{ $isArray: "$products" }] } }) : null
      ]);
      return res.status(200).json({
        success: true, total,
        ...(products ? { productOptions: [...new Set([...products, ...legacyProducts].filter(value => typeof value === "string"))].sort() } : {}),
        sales: data.map((s) => ({
          id: String(s._id),
          telegramId: s.telegramId || "",
          username: s.username || "",
          email: s.email || "",
          products: Array.isArray(s.products) ? s.products : (s.product ? [s.product] : []),
          creditsUsed: Number(s.creditsUsed) || 0,
          creditsRemaining: Number(s.creditsRemaining) || 0,
          createdAt: s.createdAt || null
        }))
      });
    }
    if (req.method === "POST") {
      const telegramId = String(req.body?.telegramId || "").trim();
      const username = String(req.body?.username || "").trim().replace(/^@/, "");
      const email = String(req.body?.email || "").trim();
      const rawProducts = req.body?.products;
      const products = Array.isArray(rawProducts)
        ? rawProducts.map((p) => String(p).trim()).filter(Boolean)
        : String(rawProducts || "").split(",").map((p) => p.trim()).filter(Boolean);
      const creditsUsed = Number(req.body?.creditsUsed || 0);
      const creditsRemaining = Number(req.body?.creditsRemaining || 0);
      if (!telegramId || !email || products.length === 0) {
        return res.status(400).json({ success: false, message: "telegramId, email y products son obligatorios" });
      }
      if (![creditsUsed, creditsRemaining].every(value => Number.isSafeInteger(value) && value >= 0)) {
        return res.status(400).json({ success: false, message: "Créditos inválidos" });
      }
      const now = new Date();
      const doc = { telegramId, username, email, products, creditsUsed, creditsRemaining, createdAt: now };
      const inserted = await sales.insertOne(doc);
      return res.status(200).json({ success: true, message: "Venta registrada", sale: { id: String(inserted.insertedId), ...doc } });
    }
    return res.status(405).json({ success: false, message: "Método no permitido" });
  } catch (error) {
    console.error("[sales]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
