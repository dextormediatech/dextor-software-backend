import express from "express";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";
import {
  fetchTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
} from "../controllers/task.controllers.js";

const router = express.Router();

router.get("/", authenticateUser, authorizePage("tasks"), fetchTasks);
router.get("/:id", authenticateUser, authorizePage("tasks"), getTaskById);
router.post("/", authenticateUser, authorizePage("tasks"), createTask);
router.put("/:id", authenticateUser, authorizePage("tasks"), updateTask);
router.patch("/:id/status", authenticateUser, authorizePage("tasks"), updateTaskStatus);
router.delete("/:id", authenticateUser, authorizePage("tasks"), deleteTask);

export default router;
