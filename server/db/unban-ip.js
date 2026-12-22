require("dotenv").config();
const connectDB = require("../config/db");
const LoginLockout = require("../models/loginLockoutModel");

// Emergency recovery CLI:
//   node db/unban-ip.js <ip>
//   node db/unban-ip.js --all
const target = process.argv[2];
if (!target) {
  console.log("Usage: node db/unban-ip.js <ip-address | --all>");
  process.exit(1);
}

connectDB()
  .then(async () => {
    if (target === "--all") {
      const res = await LoginLockout.model.deleteMany({});
      console.log(`Cleared ${res.deletedCount} IP lockout/ban record(s).`);
    } else {
      const res = await LoginLockout.model.deleteOne({ ip: target.replace(/^::ffff:/, "").trim() });
      console.log(res.deletedCount ? `Unbanned IP ${target}.` : `No lockout record found for ${target}.`);
    }
    process.exit(0);
  })
  .catch((err) => {
    console.error("Unban failed:", err.message);
    process.exit(1);
  });
