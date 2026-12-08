import fs from "fs";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const envPath = ".env";
const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

if (env.includes("NEXT_PUBLIC_VAPID_PUBLIC_KEY")) {
  console.log("✅ VAPID keys are already configured in .env");
} else {
  const keys = webpush.generateVAPIDKeys();
  const block = [
    "",
    "# Web Push (VAPID) Keys for Phone & Desktop Notifications",
    `NEXT_PUBLIC_VAPID_PUBLIC_KEY="${keys.publicKey}"`,
    `VAPID_PRIVATE_KEY="${keys.privateKey}"`,
    `VAPID_SUBJECT="mailto:admin@dms.local"`,
    "",
  ].join("\n");

  fs.appendFileSync(envPath, block, "utf8");
  console.log("✅ Generated VAPID keys and added them to .env");
}
