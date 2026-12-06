import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  fetchLeads,
  createLead,
  updateLead,
  convertLeadToClient,
  deleteLead,
} from "../controllers/lead.controllers.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("leads"), fetchLeads);
router.post("/", authenticateUser, authorizePage("leads"), createLead);
router.put("/:id", authenticateUser, authorizePage("leads"), updateLead);
router.post("/:id/convert", authenticateUser, authorizePage("leads"), convertLeadToClient);
router.delete("/:id", authenticateUser, authorizePage("leads"), deleteLead);

export default router;
