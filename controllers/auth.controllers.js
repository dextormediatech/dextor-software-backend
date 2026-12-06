import mongoose from "mongoose";
import User from "../models/user.model.js";
import Project from "../models/projects.model.js";
import bcrypt from "bcryptjs";
import { generateAccessToken, generateRefreshToken, hashRefreshToken } from "../utils/token.js";
import Session from "../models/session.model.js";

export const registerUser = async (req, res) => {
  try {
    const {
      name,
      phoneNumber,
      department,
      designation,
      role,
      salaryType,
      salaryAmount,
      nav_json,
      username,
      password,
    } = req.body;

    const finalUsername = (username || phoneNumber || "").trim();

    const userExists = await User.findOne({ username: finalUsername });

    if (userExists) {
      return res.status(400).json({
        success: false,
        message: "Username already exists",
      });
    }

    const hashPwd = await bcrypt.hash(password, 12);
    const cleanNavJson =
      nav_json && typeof nav_json === "object" && !Array.isArray(nav_json)
        ? nav_json
        : {};
    const cleanSalaryType = ["fixed", "project_based"].includes(salaryType)
      ? salaryType
      : "fixed";
    const cleanSalaryAmount =
      cleanSalaryType === "fixed" ? Math.max(0, Number(salaryAmount) || 0) : 0;

    const newUser = await User.create({
      name,
      phoneNumber,
      department,
      designation: (designation || "").trim(),
      role,
      salaryType: cleanSalaryType,
      salaryAmount: cleanSalaryAmount,
      nav_json: cleanNavJson,
      username: finalUsername,
      password: hashPwd,
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: {
        id: newUser._id,
        name: newUser.name,
        username: newUser.username,
        role: newUser.role,
        department: newUser.department,
        designation: newUser.designation,
        salaryType: newUser.salaryType,
        salaryAmount: newUser.salaryAmount,
        nav_json: newUser.nav_json,
      },
    });
  } catch (error) {
    console.log("Error creating user: ", error);
    return res.status(500).json({
      success: false,
      message: `Error creating user: ${error}`,
    });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { username, password, rememberMe = true } = req.body;

    const userExists = await User.findOne({ username });

    if (!userExists) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, userExists.password);

    if (!isPasswordValid) {
      return res.status(400).json({
        success: false,
        message: "Invalid password",
      });
    }

const accessToken = generateAccessToken(userExists);

const refreshToken = generateRefreshToken();

const tokenHash = hashRefreshToken(refreshToken);

const sessionDays = rememberMe ? 30 : 1;
await Session.create({
  userId: userExists._id,
  tokenHash,
  expiresAt: new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000),
});

return res.status(200).json({
  success: true,
  message: "Login successful",

  accessToken,
  refreshToken,

  user: {
    id: userExists._id,
    name: userExists.name,
    username: userExists.username,
    role: userExists.role,
    department: userExists.department,
    designation: userExists.designation || "",
    salaryType: userExists.salaryType || "fixed",
    salaryAmount: userExists.salaryAmount || 0,
    nav_json: userExists.nav_json || {},
  },
});  } catch (error) {
    console.log("Error login: ", error);
    return res.status(500).json({
      success: false,
      message: `Error login: ${error}`,
    });
  }
};

export const getUsers = async (req, res) => {
  try {
    const users = await User.find().select("-password");

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No data found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Data fetched",
      data: users,
    });
  } catch (error) {
    console.log("Error finding users: ", error);
    return res.status(500).json({
      success: false,
      message: `Error finding users: ${error}`,
    });
  }
};


export const refreshAccessToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: "Refresh token is required",
      });
    }

    const oldHash = hashRefreshToken(refreshToken);

    const now = new Date();

    // Atomically claim and revoke the old session.
    const session = await Session.findOneAndUpdate(
      {
        tokenHash: oldHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: { revokedAt: now },
      },
      { new: false }
    );

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Invalid, expired or revoked refresh token",
      });
    }

    const user = await User.findById(session.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    const newRefreshToken = generateRefreshToken();
    const newHash = hashRefreshToken(newRefreshToken);

    await Session.create({
      userId: user._id,
      tokenHash: newHash,
      expiresAt: new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ),
    });

    await Session.updateOne(
      { _id: session._id },
      { $set: { replacedByTokenHash: newHash } }
    );

    const accessToken = generateAccessToken(user);

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      accessToken,
      refreshToken: newRefreshToken,
    });

  } catch (error) {
    console.error("Refresh Token Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to refresh token",
    });
  }
};


export const logoutUser = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: "Refresh token is required",
      });
    }

    const tokenHash = hashRefreshToken(refreshToken);

    const filter = {
      tokenHash,
      revokedAt: null,
      ...(req.user?.userId ? { userId: req.user.userId } : {}),
    };

    const session = await Session.findOneAndUpdate(
      filter,
      {
        $set: { revokedAt: new Date() },
      }
    );

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Session not found or already revoked",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });

  } catch (error) {
    console.error("Logout Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to logout",
    });
  }
};

export const getAssignees = async (req, res) => {
  try {
    const users = await User.find()
      .select("_id name username role department designation salaryType")
      .sort({ name: 1 })
      .lean();
    return res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: `Error fetching assignees: ${error.message || error}`,
    });
  }
};

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      phoneNumber,
      department,
      designation,
      role,
      salaryType,
      salaryAmount,
      nav_json,
      username,
      password,
    } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (username && username.trim() && username.trim() !== user.username) {
      const existingUser = await User.findOne({ username: username.trim(), _id: { $ne: id } });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: "Username is already taken by another employee",
        });
      }
      user.username = username.trim();
    }

    if (name && name.trim()) user.name = name.trim();
    if (phoneNumber && phoneNumber.trim()) user.phoneNumber = phoneNumber.trim();
    if (department !== undefined) user.department = department;
    if (designation !== undefined) user.designation = String(designation || "").trim();
    if (role && ["owner", "staff"].includes(role)) user.role = role;
    if (salaryType && ["fixed", "project_based"].includes(salaryType)) {
      user.salaryType = salaryType;
      if (salaryType === "project_based") {
        user.salaryAmount = 0;
      }
    }
    if (salaryAmount !== undefined && user.salaryType === "fixed") {
      user.salaryAmount = Math.max(0, Number(salaryAmount) || 0);
    }
    if (nav_json !== undefined && nav_json && typeof nav_json === "object" && !Array.isArray(nav_json)) {
      user.nav_json = nav_json;
      user.markModified("nav_json");
    }

    if (password && password.trim().length >= 6) {
      user.password = await bcrypt.hash(password.trim(), 12);
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      data: {
        id: user._id,
        name: user.name,
        username: user.username,
        phoneNumber: user.phoneNumber,
        department: user.department,
        designation: user.designation,
        role: user.role,
        salaryType: user.salaryType,
        salaryAmount: user.salaryAmount,
        nav_json: user.nav_json,
      },
    });
  } catch (error) {
    console.error("Update Employee Error:", error);
    return res.status(500).json({
      success: false,
      message: `Error updating employee: ${error.message || error}`,
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user && req.user.userId === id) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own account",
      });
    }

    const user = await User.findByIdAndDelete(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    await Session.deleteMany({ userId: id });

    return res.status(200).json({
      success: true,
      message: "Employee deleted successfully",
    });
  } catch (error) {
    console.error("Delete Employee Error:", error);
    return res.status(500).json({
      success: false,
      message: `Error deleting employee: ${error.message || error}`,
    });
  }
};

export const getUserDetails = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid employee ID" });
    }

    const user = await User.findById(id).select("-password").lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "Employee not found" });
    }

    const projects = await Project.find({ assignedTo: user._id })
      .sort({ createdAt: -1 })
      .lean();

    const sumStaffAmount = projects.reduce(
      (sum, p) => sum + (Number(p.staffAmount) || 0),
      0
    );
    const isProjectBased = user.salaryType === "project_based";
    const totalPayout = isProjectBased
      ? sumStaffAmount
      : Number(user.salaryAmount) || 0;
    const avgPerProjectPayout =
      projects.length > 0 ? Math.round(sumStaffAmount / projects.length) : 0;

    return res.status(200).json({
      success: true,
      data: {
        user,
        projects,
        summary: {
          totalProjects: projects.length,
          sumStaffAmount,
          totalPayout,
          avgPerProjectPayout,
        },
      },
    });
  } catch (error) {
    console.error("Get User Details Error:", error);
    return res.status(500).json({
      success: false,
      message: `Error fetching employee details: ${error.message || error}`,
    });
  }
};

export const savePushToken = async (req, res) => {
  try {
    const userId = req.user?.userId;
    const expoPushToken = String(req.body?.expoPushToken || "").trim();
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    await User.findByIdAndUpdate(userId, { expoPushToken });

    return res.status(200).json({
      success: true,
      message: "Push token saved",
    });
  } catch (error) {
    console.error("Save Push Token Error:", error);
    return res.status(500).json({
      success: false,
      message: `Error saving push token: ${error.message || error}`,
    });
  }
};


