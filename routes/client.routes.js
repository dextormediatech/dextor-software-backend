import express from "express";
import {
  fetchClients,
  getClientById,
  onboardNewClient,
  updateClient,
  deleteClient,
} from "../controllers/client.controllers.js";
import {
  authenticateUser,
  authorizePage,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, fetchClients);
router.get("/:id", authenticateUser, getClientById);
router.post("/", authenticateUser, authorizePage("clients"), onboardNewClient);
router.put("/:id", authenticateUser, authorizePage("clients"), updateClient);
router.delete("/:id", authenticateUser, authorizePage("clients"), deleteClient);

export default router;
