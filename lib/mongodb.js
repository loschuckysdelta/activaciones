import { MongoClient } from "mongodb";

let connection;

export async function getClient() {
  if (!connection) {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI no configurada");
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000, maxPoolSize: 15
    });
    connection = client.connect().catch(async (error) => {
      connection = undefined;
      await client.close().catch(() => {});
      throw error;
    });
  }
  return connection;
}

export async function getDb() {
  return (await getClient()).db(process.env.MONGODB_DB || "telegram_bot");
}
