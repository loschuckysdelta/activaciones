import { getClient, getDb } from "../lib/mongodb.js";

const client = await getClient();
try {
  const db = await getDb();
  const users = db.collection("users");
  const duplicates = await users.aggregate([
    { $match: { telegramId: { $type: "string" } } },
    { $group: { _id: "$telegramId", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } }, { $limit: 1 }
  ]).hasNext();
  if (duplicates) throw new Error("Hay IDs de Telegram duplicados. Revisa esos registros antes de crear el índice único.");
  await users.createIndex({ telegramId: 1 }, {
    unique: true, name: "telegramId_unique", partialFilterExpression: { telegramId: { $type: "string" } }
  });
  await Promise.all([
    users.createIndex({ updatedAt: -1, _id: -1 }),
    db.collection("sales").createIndex({ createdAt: -1, _id: -1 }),
    db.collection("products").createIndex({ createdAt: -1 }),
    db.collection("sales").createIndex({ products: 1 }),
    db.collection("sales").createIndex({ product: 1 })
  ]);
  console.log("Índices preparados.");
} finally {
  await client.close();
}
