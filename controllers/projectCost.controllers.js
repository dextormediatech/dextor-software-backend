import mongoose from "mongoose";
import ProjectCost from "../models/projectCosts.model.js";
import Project from "../models/projects.model.js";

const ALLOWED_CATEGORIES = [
  "Staff Payout",
  "Rent",
  "Vendor / Software",
  "Marketing / Ads",
  "Other",
];

export const fetchProjectCosts = async (req, res) => {
  try {
    const { projectId, category, search } = req.query;
    const filter = {};

    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      filter.projectId = projectId;
    }
    if (category && ALLOWED_CATEGORIES.includes(category)) {
      filter.category = category;
    }
    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { title: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
        { "projectDetails.projectTitle": { $regex: q, $options: "i" } },
        { "projectDetails.organizationName": { $regex: q, $options: "i" } },
      ];
    }

    const costs = await ProjectCost.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .lean();

    if (costs.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No project expenses found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Project expenses fetched",
      data: costs,
    });
  } catch (error) {
    console.error("Fetch project costs error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const createProjectCost = async (req, res) => {
  try {
    const { projectId, title, category, amount, date, notes } = req.body;

    if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({
        success: false,
        message: "A valid project is required",
      });
    }

    const project = await Project.findById(projectId).lean();
    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Selected project not found",
      });
    }

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Expense title is required",
      });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 0) {
      return res.status(400).json({
        success: false,
        message: "Valid expense amount is required",
      });
    }

    const cleanCategory = ALLOWED_CATEGORIES.includes(category)
      ? category
      : "Other";
    const parsedDate = date ? new Date(date) : new Date();

    const cost = await ProjectCost.create({
      projectId: project._id,
      projectDetails: {
        projectTitle: project.projectTitle,
        organizationName:
          project.organizationName ||
          project.clientDetails?.organizationName ||
          "",
        service: project.service || "",
      },
      title: title.trim(),
      category: cleanCategory,
      amount: numAmount,
      date: !Number.isNaN(parsedDate.getTime()) ? parsedDate : new Date(),
      notes: String(notes || "").trim(),
      createdBy: req.user?.userId || null,
    });

    return res.status(201).json({
      success: true,
      message: "Project expense added",
      data: cost,
    });
  } catch (error) {
    console.error("Create project cost error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const updateProjectCost = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid expense ID" });
    }

    const cost = await ProjectCost.findById(id);
    if (!cost) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }

    const { projectId, title, category, amount, date, notes } = req.body;

    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      const project = await Project.findById(projectId).lean();
      if (!project) {
        return res.status(404).json({ success: false, message: "Selected project not found" });
      }
      cost.projectId = project._id;
      cost.projectDetails = {
        projectTitle: project.projectTitle,
        organizationName:
          project.organizationName ||
          project.clientDetails?.organizationName ||
          "",
        service: project.service || "",
      };
    }

    if (title !== undefined && title.trim()) {
      cost.title = title.trim();
    }
    if (category && ALLOWED_CATEGORIES.includes(category)) {
      cost.category = category;
    }
    if (amount !== undefined) {
      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount < 0) {
        return res.status(400).json({ success: false, message: "Invalid expense amount" });
      }
      cost.amount = numAmount;
    }
    if (date !== undefined) {
      const parsedDate = date ? new Date(date) : new Date();
      if (!Number.isNaN(parsedDate.getTime())) {
        cost.date = parsedDate;
      }
    }
    if (notes !== undefined) {
      cost.notes = String(notes || "").trim();
    }

    await cost.save();

    return res.status(200).json({
      success: true,
      message: "Project expense updated",
      data: cost,
    });
  } catch (error) {
    console.error("Update project cost error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const deleteProjectCost = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid expense ID" });
    }

    const deleted = await ProjectCost.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Project expense deleted",
    });
  } catch (error) {
    console.error("Delete project cost error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};
