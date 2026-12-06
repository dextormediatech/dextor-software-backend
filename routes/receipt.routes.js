import express from "express";
import {
  fetchReceipts,
  getNextReceiptNumber,
  createReceipt,
  updateReceipt,
  deleteReceipt,
} from "../controllers/receipt.controllers.js";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("documentation_receipts", "documentation"), fetchReceipts);
router.get("/next-number", authenticateUser, authorizePage("documentation_receipts", "documentation"), getNextReceiptNumber);
router.post("/", authenticateUser, authorizePage("documentation_receipts", "documentation"), createReceipt);
router.put("/:id", authenticateUser, authorizePage("documentation_receipts", "documentation"), updateReceipt);
router.delete("/:id", authenticateUser, authorizePage("documentation_receipts", "documentation"), deleteReceipt);

export default router;
