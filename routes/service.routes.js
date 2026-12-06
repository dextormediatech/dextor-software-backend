import express from "express";
import {
  addServices,
  fetchServices,
  updateService,
  deleteService,
} from "../controllers/service.controllers.js";
import {
  authenticateUser,
  authorizePage,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("settings_services", "settings"), fetchServices);
router.post("/", authenticateUser, authorizePage("settings_services", "settings"), addServices);
router.put("/:id", authenticateUser, authorizePage("settings_services", "settings"), updateService);
router.delete("/:id", authenticateUser, authorizePage("settings_services", "settings"), deleteService);

export default router;
