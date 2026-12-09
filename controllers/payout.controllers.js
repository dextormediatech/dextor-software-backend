import mongoose from "mongoose";
import Payout from "../models/payouts.model.js";
import Project from "../models/projects.model.js";
import User from "../models/user.model.js";
import { sendPushNotification } from "../utils/pushNotifications.js";

const ALLOWED_PAYMENT_MODES = ["UPI", "Bank Transfer", "Cash", "Cheque", "Other"];

const formatInr = (num) => {
  const n = Number(num) || 0;
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
};

const formatPayoutDate = (dateObj) => {
  const d = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const fetchPayoutOverview = async (req, res) => {
  try {
    const { status, projectId, employeeId, search } = req.query;
    const projectFilter = {};

    if (req.user?.role === "staff") {
      projectFilter.assignedTo = req.user.userId;
    } else if (employeeId && mongoose.Types.ObjectId.isValid(employeeId)) {
      projectFilter.assignedTo = employeeId;
    } else {
      projectFilter.assignedTo = { $ne: null };
    }

    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      projectFilter._id = projectId;
    } else {
      projectFilter.staffAmount = { $gt: 0 };
    }

    if (search && search.trim()) {
      const q = search.trim();
      projectFilter.$or = [
        { projectTitle: { $regex: q, $options: "i" } },
        { organizationName: { $regex: q, $options: "i" } },
        { "clientDetails.organizationName": { $regex: q, $options: "i" } },
        { "assignedUserDetails.name": { $regex: q, $options: "i" } },
        { "assignedUserDetails.username": { $regex: q, $options: "i" } },
        { service: { $regex: q, $options: "i" } },
      ];
    }

    const projects = await Project.find(projectFilter)
      .sort({ createdAt: -1 })
      .lean();

    if (projects.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No payouts found",
        data: [],
        summary: {
          totalPayable: 0,
          totalPaid: 0,
          totalBalance: 0,
          projectCount: 0,
        },
      });
    }

    const projectIds = projects.map((p) => p._id);
    const employeeIds = [
      ...new Set(
        projects
          .map((p) => (p.assignedTo ? String(p.assignedTo) : null))
          .filter(Boolean)
      ),
    ];

    const [payoutLogs, users] = await Promise.all([
      Payout.find({ projectId: { $in: projectIds } })
        .sort({ paymentDate: -1, createdAt: -1 })
        .lean(),
      employeeIds.length > 0
        ? User.find({ _id: { $in: employeeIds } })
            .select("name username role designation salaryType")
            .lean()
        : [],
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const logsByProject = new Map();
    for (const log of payoutLogs) {
      const key = String(log.projectId);
      if (!logsByProject.has(key)) logsByProject.set(key, []);
      logsByProject.get(key).push(log);
    }

    let items = projects.map((p) => {
      const key = String(p._id);
      const logs = logsByProject.get(key) || [];
      const totalPayout = Math.max(0, Number(p.staffAmount) || 0);
      const paidAmount = logs.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
      const balanceAmount = Math.max(0, totalPayout - paidAmount);

      let payoutStatus = "Unpaid";
      if (totalPayout > 0 && balanceAmount === 0) {
        payoutStatus = "Paid";
      } else if (paidAmount > 0 && balanceAmount > 0) {
        payoutStatus = "Partial";
      }

      const empUser = p.assignedTo ? userMap.get(String(p.assignedTo)) : null;

      return {
        projectId: p._id,
        projectTitle: p.projectTitle,
        organizationName:
          p.organizationName || p.clientDetails?.organizationName || "",
        service: p.service || "",
        projectStatus: p.status,
        completionPercentage: Number(p.completionPercentage) || 0,
        employeeId: p.assignedTo,
        employeeDetails: {
          name: empUser?.name || p.assignedUserDetails?.name || "Unassigned",
          username: empUser?.username || p.assignedUserDetails?.username || "",
          role: empUser?.role || p.assignedUserDetails?.role || "",
          designation: empUser?.designation || "",
          salaryType:
            empUser?.salaryType || p.assignedUserDetails?.salaryType || "fixed",
        },
        totalPayout,
        paidAmount,
        balanceAmount,
        payoutStatus,
        payouts: logs,
      };
    });

    if (status && ["Unpaid", "Partial", "Paid"].includes(status)) {
      items = items.filter((item) => item.payoutStatus === status);
    }

    const summary = items.reduce(
      (acc, item) => {
        acc.totalPayable += item.totalPayout;
        acc.totalPaid += item.paidAmount;
        acc.totalBalance += item.balanceAmount;
        acc.projectCount += 1;
        return acc;
      },
      { totalPayable: 0, totalPaid: 0, totalBalance: 0, projectCount: 0 }
    );

    return res.status(200).json({
      success: true,
      message: "Payouts fetched",
      data: items,
      summary,
    });
  } catch (error) {
    console.error("Fetch payouts error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const createPayout = async (req, res) => {
  try {
    const { projectId, amount, paymentDate, paymentMode, notes } = req.body;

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
        message: "Project not found",
      });
    }

    if (!project.assignedTo) {
      return res.status(400).json({
        success: false,
        message: "No employee is assigned to this project",
      });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid payout amount greater than 0 is required",
      });
    }

    const parsedDate = paymentDate ? new Date(paymentDate) : new Date();
    const validDate = !Number.isNaN(parsedDate.getTime()) ? parsedDate : new Date();

    const cleanMode = ALLOWED_PAYMENT_MODES.includes(paymentMode)
      ? paymentMode
      : "UPI";

    const employee = await User.findById(project.assignedTo)
      .select("name username role expoPushToken")
      .lean();

    const payout = await Payout.create({
      projectId: project._id,
      employeeId: project.assignedTo,
      projectDetails: {
        projectTitle: project.projectTitle,
        organizationName:
          project.organizationName ||
          project.clientDetails?.organizationName ||
          "",
        service: project.service || "",
      },
      employeeDetails: {
        name: employee?.name || project.assignedUserDetails?.name || "",
        username:
          employee?.username || project.assignedUserDetails?.username || "",
        role: employee?.role || project.assignedUserDetails?.role || "",
      },
      amount: numAmount,
      paymentDate: validDate,
      paymentMode: cleanMode,
      notes: String(notes || "").trim(),
      createdBy: req.user?.userId || null,
    });

    const existingLogs = await Payout.find({ projectId: project._id }).lean();
    const paidAmount = existingLogs.reduce(
      (sum, l) => sum + (Number(l.amount) || 0),
      0
    );
    const totalPayout = Math.max(0, Number(project.staffAmount) || 0);
    const balanceAmount = Math.max(0, totalPayout - paidAmount);

    if (employee?.expoPushToken) {
      const formattedAmount = formatInr(numAmount);
      const formattedDate = formatPayoutDate(validDate);
      await sendPushNotification(employee.expoPushToken, {
        title: "Payout Received",
        body: `₹${formattedAmount} for ${project.projectTitle} received on ${formattedDate}.`,
        data: {
          type: "payout_received",
          projectId: String(project._id),
          payoutId: String(payout._id),
          amount: numAmount,
        },
      });
    }

    return res.status(201).json({
      success: true,
      message: "Payout logged successfully",
      data: {
        payout,
        totalPayout,
        paidAmount,
        balanceAmount,
      },
    });
  } catch (error) {
    console.error("Create payout error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const deletePayout = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payout ID",
      });
    }

    const deleted = await Payout.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Payout log not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Payout log deleted",
    });
  } catch (error) {
    console.error("Delete payout error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};
