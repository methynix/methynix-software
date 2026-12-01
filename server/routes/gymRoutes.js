const express = require("express");
const gymController = require("../controllers/gymController");

// What visitors can read.
const publicRouter = express.Router();
publicRouter.get("/", gymController.list);
publicRouter.get("/:slug", gymController.getOne);

// What the signed-in admin manages (mounted after the auth middleware).
const adminRouter = express.Router();
adminRouter.get("/", gymController.adminList);
adminRouter.post("/", gymController.create);
adminRouter.post("/demo-file", gymController.uploadDemoFile);
adminRouter.patch("/:id", gymController.update);
adminRouter.delete("/:id", gymController.remove);

exports.public = publicRouter;
exports.admin = adminRouter;
