// Integration tests need a MongoDB replica set. They use TEST_DATABASE_URL and
// refuse to run against a database whose name doesn't end in "_test".
const url = process.env.TEST_DATABASE_URL;
if (!url) {
  throw new Error(
    'Set TEST_DATABASE_URL, e.g. "mongodb://127.0.0.1:27017/expense-tracker_test?replicaSet=rs0&directConnection=true"',
  );
}
const dbName = new URL(url.replace(/^mongodb(\+srv)?:/, "http:")).pathname.slice(1);
if (!dbName.endsWith("_test")) throw new Error(`Refusing to run tests against non-test database "${dbName}".`);
process.env.DATABASE_URL = url;

// Receipts are written to a throwaway folder, never the real storage directory.
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.RECEIPT_STORAGE_DIR = join(tmpdir(), `expense-tracker-test-receipts-${process.pid}`);
