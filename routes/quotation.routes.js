import express from "express";
import {
  fetchQuotations,
  getNextQuotationNumber,
  createQuotation,
  updateQuotation,
  updateQuotationStatus,
  deleteQuotation,
  uploadQuotationPdfOnly,
} from "../controllers/quotation.controllers.js";
import {
  authenticateUser,
  authorizePage,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("documentation_quotations", "documentation"), fetchQuotations);
router.get("/next-number", authenticateUser, authorizePage("documentation_quotations", "documentation"), getNextQuotationNumber);
router.post("/", authenticateUser, authorizePage("documentation_quotations", "documentation"), createQuotation);
router.post("/:id/pdf", authenticateUser, authorizePage("documentation_quotations", "documentation"), uploadQuotationPdfOnly);
router.put("/:id", authenticateUser, authorizePage("documentation_quotations", "documentation"), updateQuotation);
router.patch("/:id/status", authenticateUser, authorizePage("documentation_quotations", "documentation"), updateQuotationStatus);
router.delete("/:id", authenticateUser, authorizePage("documentation_quotations", "documentation"), deleteQuotation);

export default router;
