import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  fetchProjects,
  getProjectById,
  createProject,
  updateProject,
  updateProjectCompletion,
  deleteProject,
} from "../controllers/project.controllers.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("projects"), fetchProjects);
router.get("/:id", authenticateUser, authorizePage("projects"), getProjectById);
router.post("/", authenticateUser, authorizePage("projects"), createProject);
router.put("/:id", authenticateUser, authorizePage("projects"), updateProject);
router.patch("/:id/completion", authenticateUser, authorizePage("projects"), updateProjectCompletion);
router.delete("/:id", authenticateUser, authorizePage("projects"), deleteProject);

export default router;
