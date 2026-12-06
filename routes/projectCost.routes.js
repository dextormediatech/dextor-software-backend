import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  fetchProjectCosts,
  createProjectCost,
  updateProjectCost,
  deleteProjectCost,
} from "../controllers/projectCost.controllers.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("project_costs", "projects"), fetchProjectCosts);
router.post("/", authenticateUser, authorizePage("project_costs", "projects"), createProjectCost);
router.put("/:id", authenticateUser, authorizePage("project_costs", "projects"), updateProjectCost);
router.delete("/:id", authenticateUser, authorizePage("project_costs", "projects"), deleteProjectCost);

export default router;
