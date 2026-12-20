// Initialises a single-node MongoDB replica set (required by Prisma for writes).
// Usage: node scripts/init-replica-set.mjs [mongodb://127.0.0.1:27017]
import { MongoClient } from "mongodb";

const uri = process.argv[2] ?? "mongodb://127.0.0.1:27017";
const client = new MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 10_000 });

try {
  await client.connect();
  const admin = client.db("admin");
  try {
    const status = await admin.command({ replSetGetStatus: 1 });
    console.log(`Replica set "${status.set}" is already initialised.`);
  } catch (err) {
    if (err?.codeName === "NotYetInitialized") {
      const host = new URL(uri.replace(/^mongodb:/, "http:")).host;
      await admin.command({ replSetInitiate: { _id: "rs0", members: [{ _id: 0, host }] } });
      console.log(`Initialised replica set "rs0" on ${host}.`);
    } else if (err?.codeName === "NoReplicationEnabled") {
      console.error("This server is not running with replication enabled (replSetName: rs0).");
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
} finally {
  await client.close();
}
