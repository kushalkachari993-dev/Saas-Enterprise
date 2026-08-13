const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const source = path.resolve(__dirname, "..", "data", "db.json");
const target = path.join(os.tmpdir(), `tradeos-product-e2e-${process.pid}.json`);

fs.copyFileSync(source, target);
process.env.PORT = process.env.PORT || "4173";
process.env.TRADEOS_DEMO_DB_FILE = target;

function cleanup() {
  try {
    fs.rmSync(target, { force: true });
  } catch {
    // The operating system will eventually clear its temporary directory.
  }
}

process.once("exit", cleanup);
process.once("SIGINT", () => process.exit(0));
process.once("SIGTERM", () => process.exit(0));

require("../server.cjs");
