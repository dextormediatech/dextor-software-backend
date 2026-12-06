import express from "express";
import {
  getRevenueReport,
  getOutstandingReport,
  getClientReport,
  getProjectMarginReport,
} from "../controllers/report.controllers.js";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";

const router = express.Router();

// All reports are accessible by owner or staff with reports permission
router.get("/revenue", authenticateUser, authorizePage("reports_sales", "reports"), getRevenueReport);
router.get("/outstanding", authenticateUser, authorizePage("reports_clients", "reports"), getOutstandingReport);
router.get("/clients", authenticateUser, authorizePage("reports_client_report", "reports"), getClientReport);
router.get("/project-margins", authenticateUser, authorizePage("reports_project_margins", "reports"), getProjectMarginReport);

export default router;
