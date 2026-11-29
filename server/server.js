require("dotenv").config();
const connectDB = require("./config/db");
const app = require("./app");
const reminders = require("./services/reminderService");

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    const server = app.listen(PORT, () => {
      console.log(`Methynix server running on port ${PORT}`);
    });

    // Behind Coolify's proxy, Node's default 5s keep-alive closes idle sockets
    // that the proxy still tries to reuse, so the first request after a quiet
    // spell fails and the retry works. Keep ours longer than the proxy's.
    server.keepAliveTimeout = 65 * 1000;
    server.headersTimeout = 66 * 1000;

    reminders.start();

    process.on("unhandledRejection", (err) => {
      console.error("Unhandled rejection:", err.message);
      server.close(() => process.exit(1));
    });
  })
  .catch((err) => {
    console.error("Could not connect to the database:", err.message);
    process.exit(1);
  });
