import express from "express";
import {
  registerUser,
  loginUser,
  getUsers,
  getAssignees,
  getUserDetails,
  savePushToken,
  refreshAccessToken,
  logoutUser,
  updateUser,
  deleteUser,
} from "../controllers/auth.controllers.js";
import { authenticateUser, authorizePage } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/register", authenticateUser, authorizePage("employees"), registerUser);
router.post("/login", loginUser);
router.get("/", authenticateUser, authorizePage("employees"), getUsers);
router.get("/assignees", authenticateUser, getAssignees);
router.post("/push-token", authenticateUser, savePushToken);
router.get("/:id/details", authenticateUser, authorizePage("employees"), getUserDetails);
router.put("/:id", authenticateUser, authorizePage("employees"), updateUser);
router.delete("/:id", authenticateUser, authorizePage("employees"), deleteUser);
router.post("/refresh", refreshAccessToken);
router.post("/logout", logoutUser);

export default router;
