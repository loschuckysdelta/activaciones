import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;

  try {
    const db = await getDb();
    const sales = db.collection("sales");

    if (req.method === "GET") {
      const data = await sales.find({}).sort({ createdAt: -1 }).limit(300).toArray();
      return res.status(200).json({
        success: true,
        sales: data.map((s) => ({
          id: String(s._id),
          telegramId: s.telegramId || "",
          username: s.username || "",
          email: s.email || "",
          products: Array.isArray(s.products) ? s.products : (s.product ? [s.product] : []),
          creditsUsed: Number(s.creditsUsed) || 0,
          creditsRemaining: Number(s.creditsRemaining) || 0,
          createdAt: s.createdAt || new Date().toISOString()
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
        return res.status(400).json({
          success: false,
          message: "telegramId, email y products son obligatorios"
        });
      }

      const now = new Date();
      const doc = {
        telegramId,
        username,
        email,
        products,
        creditsUsed,
        creditsRemaining,
        createdAt: now
      };

      const inserted = await sales.insertOne(doc);
      return res.status(200).json({
        success: true,
        message: "Venta registrada correctamente",
        sale: { id: String(inserted.insertedId), ...doc }
      });
    }

    return res.status(405).json({ success: false, message: "Método no permitido" });
  } catch (error) {
    console.error("[sales]", error);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
