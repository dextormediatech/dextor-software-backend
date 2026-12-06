import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  getNextBillNumber,
  fetchBills,
  createBill,
  updateBill,
  deleteBill,
} from "../controllers/bill.controllers.js";

const router = express.Router();

router.get("/next-number", authenticateUser, authorizePage("bills"), getNextBillNumber);
router.get("/", authenticateUser, authorizePage("bills"), fetchBills);
router.post("/", authenticateUser, authorizePage("bills"), createBill);
router.put("/:id", authenticateUser, authorizePage("bills"), updateBill);
router.delete("/:id", authenticateUser, authorizePage("bills"), deleteBill);

export default router;
