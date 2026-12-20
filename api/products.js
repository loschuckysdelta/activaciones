import { getDb } from "../lib/mongodb.js";
import { requireAdmin } from "../lib/auth.js";
import { ObjectId } from "mongodb";

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  try {
    const db = await getDb();
    const products = db.collection("products");

    if (req.method === "GET") {
      const list = await products.find({}).sort({ createdAt: -1 }).limit(200).toArray();
      return res.status(200).json({
        success: true,
        products: list.map((p) => ({
          id: String(p._id),
          name: p.name || "",
          category: p.category || "",
          credits: Number(p.credits) || 0,
          duration: p.duration || "",
          description: p.description || ""
        }))
      });
    }

    if (req.method === "POST") {
      const name = String(req.body?.name || "").trim();
      const category = String(req.body?.category || "").trim();
      const credits = Number(req.body?.credits || 0);
      const duration = String(req.body?.duration || "").trim();
      const description = String(req.body?.description || "").trim();
      if (!name) return res.status(400).json({ success: false, message: "El nombre del producto es obligatorio" });

      const doc = { name, category, credits, duration, description, createdAt: new Date() };
      const inserted = await products.insertOne(doc);
      return res.status(200).json({ success: true, message: "Producto agregado", product: { id: String(inserted.insertedId), ...doc } });
    }

    if (req.method === "DELETE") {
      const id = String(req.query.id || req.body?.id || "").trim();
      if (!id || !ObjectId.isValid(id)) return res.status(400).json({ success: false, message: "ID inválido" });
      await products.deleteOne({ _id: new ObjectId(id) });
      return res.status(200).json({ success: true, message: "Producto eliminado" });
    }

    return res.status(405).json({ success: false, message: "Método no permitido" });
  } catch (error) {
    console.error("[products]", error.name, error.code);
    return res.status(500).json({ success: false, message: "Error interno del servidor" });
  }
}
