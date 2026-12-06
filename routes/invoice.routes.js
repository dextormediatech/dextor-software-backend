import express from "express";
import {
  fetchInvoices,
  getNextInvoiceNumber,
  createInvoice,
  updateInvoice,
  deleteInvoice,
} from "../controllers/invoice.controllers.js";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("documentation_invoice", "documentation"), fetchInvoices);
router.get("/next-number", authenticateUser, authorizePage("documentation_invoice", "documentation"), getNextInvoiceNumber);
router.post("/", authenticateUser, authorizePage("documentation_invoice", "documentation"), createInvoice);
router.put("/:id", authenticateUser, authorizePage("documentation_invoice", "documentation"), updateInvoice);
router.delete("/:id", authenticateUser, authorizePage("documentation_invoice", "documentation"), deleteInvoice);

export default router;
