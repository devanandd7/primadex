import { MongoClient } from "mongodb";

const options = {
  tls: true,
  tlsAllowInvalidCertificates: true,
  serverSelectionTimeoutMS: 12000,
  connectTimeoutMS: 12000,
};

let inkmotionClientPromise: Promise<MongoClient> | null = null;

export function getInkMotionMongoUri(): string {
  return (
    process.env.INKMOTION_MONGODB_URL?.trim() ||
    process.env.MONGODB_CLUSTER_INKMOTION_LOG_URL?.trim() ||
    ""
  );
}

export function isInkMotionMongoConfigured(): boolean {
  return Boolean(getInkMotionMongoUri());
}

export async function getInkMotionMongoClient(): Promise<MongoClient | null> {
  const uri = getInkMotionMongoUri();
  if (!uri) return null;

  if (process.env.NODE_ENV === "development") {
    const globalWithMongo = global as typeof globalThis & {
      _inkmotionClientPromise?: Promise<MongoClient>;
    };
    if (!globalWithMongo._inkmotionClientPromise) {
      globalWithMongo._inkmotionClientPromise = new MongoClient(uri, options).connect();
    }
    return globalWithMongo._inkmotionClientPromise;
  }

  if (!inkmotionClientPromise) {
    inkmotionClientPromise = new MongoClient(uri, options).connect();
  }
  return inkmotionClientPromise;
}
