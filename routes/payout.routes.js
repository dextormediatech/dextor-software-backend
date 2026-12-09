import express from "express";
import {
  fetchPayoutOverview,
  createPayout,
  deletePayout,
} from "../controllers/payout.controllers.js";
import { authenticateUser, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, fetchPayoutOverview);
router.post("/", authenticateUser, authorizeRoles("owner"), createPayout);
router.delete("/:id", authenticateUser, authorizeRoles("owner"), deletePayout);

export default router;
