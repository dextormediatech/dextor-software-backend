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
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", authenticateUser, authorizeRoles("owner"), fetchQuotations);
router.get("/next-number", authenticateUser, authorizeRoles("owner"), getNextQuotationNumber);
router.post("/", authenticateUser, authorizeRoles("owner"), createQuotation);
router.post("/:id/pdf", authenticateUser, authorizeRoles("owner"), uploadQuotationPdfOnly);
router.put("/:id", authenticateUser, authorizeRoles("owner"), updateQuotation);
router.patch("/:id/status", authenticateUser, authorizeRoles("owner"), updateQuotationStatus);
router.delete("/:id", authenticateUser, authorizeRoles("owner"), deleteQuotation);

export default router;
