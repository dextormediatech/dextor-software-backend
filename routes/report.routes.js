import express from "express";
import {
  getRevenueReport,
  getOutstandingReport,
  getClientReport,
} from "../controllers/report.controllers.js";
import { authenticateUser, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

// All reports are accessible by owner
router.get("/revenue", authenticateUser, authorizeRoles("owner"), getRevenueReport);
router.get("/outstanding", authenticateUser, authorizeRoles("owner"), getOutstandingReport);
router.get("/clients", authenticateUser, authorizeRoles("owner"), getClientReport);

export default router;
