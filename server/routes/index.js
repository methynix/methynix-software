const express = require("express");
const contactRoutes = require("./contactRoutes");
const adminRoutes = require("./adminRoutes");
const projectController = require("../controllers/projectController");
const postController = require("../controllers/postController");
const settingsController = require("../controllers/settingsController");
const overviewController = require("../controllers/overviewController");

const animationController = require("../controllers/animationController");
const peopleRoutes = require("./peopleRoutes");
const gymRoutes = require("./gymRoutes");

const router = express.Router();

router.get("/projects", projectController.list);
router.use("/people", peopleRoutes);
router.get("/animations", animationController.list);
router.get("/posts", postController.list);
router.get("/site/status", settingsController.status);
router.use("/contact", contactRoutes);
router.use("/gym", gymRoutes.public);
router.use("/admin", adminRoutes);
router.post("/cron/reminders", overviewController.cronReminders);

module.exports = router;
