import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  fetchPipelines,
  createPipeline,
  updatePipeline,
  deletePipeline,
} from "../controllers/pipeline.controllers.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("pipelines"), fetchPipelines);
router.post("/", authenticateUser, authorizePage("pipelines"), createPipeline);
router.put("/:id", authenticateUser, authorizePage("pipelines"), updatePipeline);
router.delete("/:id", authenticateUser, authorizePage("pipelines"), deletePipeline);

export default router;
