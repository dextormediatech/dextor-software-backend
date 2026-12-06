import jwt from "jsonwebtoken";
import User from "../models/user.model.js";

export const authenticateUser = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authorization token required"
      })
    }

    const token = authHeader.split(" ")[1];

    const decode = jwt.verify(
      token,
      process.env.JWT_SECRET_KEY
    );

    req.user = decode;
    next();
  } catch (error) {
    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Authentication failed",
    });
  }
}

export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if(!req.user) {
      return res.status(401).json({
        success: false, 
        message: "Authorization required"
      })
    }

    if(!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this record",
      })
    }

    next();
  }
}

export const authorizePage = (pageKey, parentKey = null) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authorization required",
        });
      }

      if (req.user.role === "owner") {
        return next();
      }

      const user = await User.findById(req.user.userId).select("role nav_json").lean();
      if (!user) {
        return res.status(401).json({
          success: false,
          message: "User not found",
        });
      }

      const nav = user.nav_json && typeof user.nav_json === "object" ? user.nav_json : {};
      let allowed = nav[pageKey] === true;

      if (!allowed && parentKey && nav[parentKey] === true) {
        // Backwards compatibility: if parent is true and no explicit child keys exist for that parent
        const childPrefix = `${parentKey}_`;
        const hasExplicitChild = Object.keys(nav).some((k) => k.startsWith(childPrefix));
        if (!hasExplicitChild) {
          allowed = true;
        }
      }

      if (user.role === "owner" || allowed) {
        return next();
      }

      return res.status(403).json({
        success: false,
        message: `You do not have permission to access ${pageKey}`,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Authorization check failed",
      });
    }
  };
};
