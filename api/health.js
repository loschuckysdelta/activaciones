import { getDb } from "../lib/mongodb.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ connected: false });
  try {
    await (await getDb()).command({ ping: 1 });
    return res.status(200).json({ connected: true });
  } catch {
    return res.status(503).json({ connected: false });
  }
}
