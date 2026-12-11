import { MongoClient, type Db } from "mongodb";

// ใช้ client ตัวเดียวทั้งแอป (cache ไว้ที่ globalThis กัน hot-reload เปิด connection ซ้ำ)
const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };

function client(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  g._mongo ??= new MongoClient(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 8000 }).connect();
  return g._mongo;
}

export async function getDb(): Promise<Db> {
  return (await client()).db(process.env.MONGODB_DB);
}
