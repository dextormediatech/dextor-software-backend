import mongoose from "mongoose";
import Project from "../models/projects.model.js";
import Client from "../models/clients.model.js";
import User from "../models/user.model.js";
import { uploadClientLogo } from "../utils/cloudinary.js";
import { sendPushNotification } from "../utils/pushNotifications.js";

const ALLOWED_STATUS = ["On hold", "In process", "Completed"];
const ALLOWED_PAYMENT_STATUS = ["Unpaid", "Partial", "Paid"];

const normalizePayment = (paymentStatus, amount, paymentAmount) => {
  const cleanStatus = ALLOWED_PAYMENT_STATUS.includes(paymentStatus)
    ? paymentStatus
    : "Unpaid";
  const total = Math.max(0, Number(amount) || 0);

  if (cleanStatus === "Unpaid") {
    return { paymentStatus: "Unpaid", paymentAmount: 0 };
  }

  if (cleanStatus === "Paid") {
    const paid = Number(paymentAmount);
    return {
      paymentStatus: "Paid",
      paymentAmount: Number.isFinite(paid) && paid > 0 ? paid : total,
    };
  }

  // Partial
  const partialPaid = Math.max(0, Number(paymentAmount) || 0);
  return {
    paymentStatus: "Partial",
    paymentAmount: partialPaid,
  };
};

const resolveAssignee = async (assignedTo) => {
  if (!assignedTo || !mongoose.Types.ObjectId.isValid(assignedTo)) {
    return {
      assignedTo: null,
      assignedUserDetails: { name: "", username: "", role: "", salaryType: "" },
    };
  }
  const user = await User.findById(assignedTo)
    .select("name username role salaryType")
    .lean();
  if (!user) {
    return {
      assignedTo: null,
      assignedUserDetails: { name: "", username: "", role: "", salaryType: "" },
    };
  }
  return {
    assignedTo: user._id,
    assignedUserDetails: {
      name: user.name || "",
      username: user.username || "",
      role: user.role || "",
      salaryType: user.salaryType || "fixed",
    },
  };
};

const notifyProjectAssignee = async (userId, project) => {
  try {
    if (!userId) return;
    const assignedUser = await User.findById(userId).select("expoPushToken name").lean();
    if (!assignedUser?.expoPushToken) return;
    const orgLabel =
      project.organizationName || project.clientDetails?.organizationName || "Client";
    await sendPushNotification(assignedUser.expoPushToken, {
      title: "New Project Assigned",
      body: `You have been assigned to "${project.projectTitle}" (${orgLabel})`,
      data: { type: "project_assigned", projectId: String(project._id) },
    });
  } catch (err) {
    console.warn("Notify project assignee error:", err?.message || err);
  }
};

export const fetchProjects = async (req, res) => {
  try {
    const { status, paymentStatus, clientId, search } = req.query;
    const filter = {};

    if (req.user?.role === "staff") {
      filter.assignedTo = req.user.userId;
    }

    if (status && ALLOWED_STATUS.includes(status)) {
      filter.status = status;
    }

    if (paymentStatus && ALLOWED_PAYMENT_STATUS.includes(paymentStatus)) {
      filter.paymentStatus = paymentStatus;
    }

    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) {
      filter.clientId = clientId;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { projectTitle: { $regex: q, $options: "i" } },
        { service: { $regex: q, $options: "i" } },
        { organizationName: { $regex: q, $options: "i" } },
        { "clientDetails.organizationName": { $regex: q, $options: "i" } },
        { "clientDetails.clientName": { $regex: q, $options: "i" } },
      ];
    }

    const projects = await Project.find(filter).sort({ createdAt: -1 }).lean();
    if (projects.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No projects found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Projects fetched",
      data: projects,
    });
  } catch (error) {
    console.error("Fetch projects error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const getProjectById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid project ID" });
    }
    const project = await Project.findById(id).lean();
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (
      req.user?.role === "staff" &&
      String(project.assignedTo || "") !== String(req.user.userId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this project",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Project fetched",
      data: project,
    });
  } catch (error) {
    console.error("Get project by id error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const createProject = async (req, res) => {
  try {
    const {
      clientId,
      organizationName,
      organizationType,
      organizationLogo,
      assignedTo,
      staffAmount,
      completionPercentage,
      projectTitle,
      projectDescription,
      timeline,
      service,
      amount,
      status,
      paymentStatus,
      paymentAmount,
    } = req.body;

    if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
      return res.status(400).json({
        success: false,
        message: "A valid client is required",
      });
    }

    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Selected client not found",
      });
    }

    if (!projectTitle?.trim() || !timeline?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Project title and timeline are required",
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      return res.status(400).json({
        success: false,
        message: "Valid project amount is required",
      });
    }

    const cleanStatus = ALLOWED_STATUS.includes(status) ? status : "In process";
    const payment = normalizePayment(paymentStatus, numericAmount, paymentAmount);

    if (payment.paymentStatus === "Partial" && payment.paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be greater than 0 for partial payment",
      });
    }

    let uploadedLogo = "";
    if (organizationLogo && String(organizationLogo).trim()) {
      uploadedLogo = await uploadClientLogo(String(organizationLogo).trim());
    }

    const assignee = await resolveAssignee(assignedTo);
    const cleanOrgName =
      (organizationName || "").trim() ||
      client.organizationName ||
      client.clientName;
    const cleanOrgType = (organizationType || "").trim();
    const numericStaffAmount =
      assignee.assignedUserDetails.salaryType === "project_based"
        ? Math.max(0, Number(staffAmount) || 0)
        : 0;
    const numericCompletion = Math.min(
      100,
      Math.max(0, Number(completionPercentage) || 0)
    );

    const project = await Project.create({
      clientId: client._id,
      clientDetails: {
        organizationName: cleanOrgName,
        clientName: client.clientName,
        clientPhone: client.clientPhone,
        clientEmail: client.clientEmail || "",
      },
      organizationName: (organizationName || "").trim(),
      organizationType: cleanOrgType,
      organizationLogo: uploadedLogo,
      assignedTo: assignee.assignedTo,
      assignedUserDetails: assignee.assignedUserDetails,
      staffAmount: numericStaffAmount,
      completionPercentage: numericCompletion,
      projectTitle: projectTitle.trim(),
      projectDescription: (projectDescription || "").trim(),
      timeline: timeline.trim(),
      service: (service && service.trim()) || client.clientService || "Digital Marketing",
      amount: numericAmount,
      status: cleanStatus,
      paymentStatus: payment.paymentStatus,
      paymentAmount: payment.paymentAmount,
    });

    if (assignee.assignedTo) {
      await notifyProjectAssignee(assignee.assignedTo, project);
    }

    return res.status(201).json({
      success: true,
      message: "Project created successfully",
      data: project,
    });
  } catch (error) {
    console.error("Create project error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const updateProject = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid project ID" });
    }

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    const previousAssigneeId = project.assignedTo ? String(project.assignedTo) : "";

    const {
      clientId,
      organizationName,
      organizationType,
      organizationLogo,
      assignedTo,
      staffAmount,
      completionPercentage,
      projectTitle,
      projectDescription,
      timeline,
      service,
      amount,
      status,
      paymentStatus,
      paymentAmount,
    } = req.body;

    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) {
      const client = await Client.findById(clientId);
      if (!client) {
        return res.status(404).json({ success: false, message: "Selected client not found" });
      }
      project.clientId = client._id;
      const orgName =
        (organizationName !== undefined ? organizationName : project.organizationName || "").trim() ||
        client.organizationName ||
        client.clientName;
      project.clientDetails = {
        organizationName: orgName,
        clientName: client.clientName,
        clientPhone: client.clientPhone,
        clientEmail: client.clientEmail || "",
      };
      if (!service && client.clientService) {
        project.service = client.clientService;
      }
    }

    if (organizationName !== undefined) {
      project.organizationName = String(organizationName || "").trim();
      if (project.organizationName) {
        project.clientDetails.organizationName = project.organizationName;
      }
    }
    if (organizationType !== undefined) {
      project.organizationType = String(organizationType || "").trim();
    }
    if (organizationLogo !== undefined) {
      const cleanLogo = String(organizationLogo || "").trim();
      if (!cleanLogo) {
        project.organizationLogo = "";
      } else if (cleanLogo.startsWith("http://") || cleanLogo.startsWith("https://")) {
        project.organizationLogo = cleanLogo;
      } else {
        project.organizationLogo = await uploadClientLogo(cleanLogo);
      }
    }
    if (assignedTo !== undefined) {
      const assignee = await resolveAssignee(assignedTo);
      project.assignedTo = assignee.assignedTo;
      project.assignedUserDetails = assignee.assignedUserDetails;
      if (assignee.assignedUserDetails.salaryType !== "project_based") {
        project.staffAmount = 0;
      }
    }
    if (staffAmount !== undefined) {
      const isProjectBased =
        project.assignedUserDetails?.salaryType === "project_based";
      project.staffAmount = isProjectBased ? Math.max(0, Number(staffAmount) || 0) : 0;
    }
    if (completionPercentage !== undefined) {
      const pct = Number(completionPercentage);
      if (Number.isFinite(pct)) {
        project.completionPercentage = Math.min(100, Math.max(0, Math.round(pct)));
      }
    }

    if (service !== undefined && service.trim()) {
      project.service = service.trim();
    }

    if (projectTitle !== undefined && projectTitle.trim()) {
      project.projectTitle = projectTitle.trim();
    }
    if (projectDescription !== undefined) {
      project.projectDescription = String(projectDescription || "").trim();
    }
    if (timeline !== undefined && timeline.trim()) {
      project.timeline = timeline.trim();
    }
    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount < 0) {
        return res.status(400).json({ success: false, message: "Invalid project amount" });
      }
      project.amount = numericAmount;
    }
    if (status && ALLOWED_STATUS.includes(status)) {
      project.status = status;
    }

    const nextPaymentStatus = paymentStatus ?? project.paymentStatus;
    const nextPaymentAmount =
      paymentAmount !== undefined ? paymentAmount : project.paymentAmount;
    const payment = normalizePayment(nextPaymentStatus, project.amount, nextPaymentAmount);

    if (payment.paymentStatus === "Partial" && payment.paymentAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be greater than 0 for partial payment",
      });
    }

    project.paymentStatus = payment.paymentStatus;
    project.paymentAmount = payment.paymentAmount;

    await project.save();

    const currentAssigneeId = project.assignedTo ? String(project.assignedTo) : "";
    if (currentAssigneeId && currentAssigneeId !== previousAssigneeId) {
      await notifyProjectAssignee(currentAssigneeId, project);
    }

    return res.status(200).json({
      success: true,
      message: "Project updated successfully",
      data: project,
    });
  } catch (error) {
    console.error("Update project error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const updateProjectCompletion = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid project ID" });
    }

    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    if (
      req.user?.role === "staff" &&
      String(project.assignedTo || "") !== String(req.user.userId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only update completion for your assigned projects",
      });
    }

    const pct = Number(req.body?.completionPercentage);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return res.status(400).json({
        success: false,
        message: "Completion percentage must be between 0 and 100",
      });
    }

    project.completionPercentage = Math.round(pct);
    await project.save();

    return res.status(200).json({
      success: true,
      message: "Project completion updated",
      data: project,
    });
  } catch (error) {
    console.error("Update project completion error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const deleteProject = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid project ID" });
    }

    const deleted = await Project.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Project deleted successfully",
    });
  } catch (error) {
    console.error("Delete project error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};
