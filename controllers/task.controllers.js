import mongoose from "mongoose";
import Task from "../models/tasks.model.js";
import User from "../models/user.model.js";
import Project from "../models/projects.model.js";
import { uploadClientLogo } from "../utils/cloudinary.js";
import { sendPushNotification } from "../utils/pushNotifications.js";

const ALLOWED_STATUSES = ["Pending", "In Progress", "Completed"];
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

const estimateBase64Bytes = (str) => {
  if (!str || typeof str !== "string") return 0;
  const trimmed = str.trim();
  if (/^https?:\/\//i.test(trimmed)) return 0;
  const commaIdx = trimmed.indexOf(",");
  const b64 = commaIdx >= 0 ? trimmed.slice(commaIdx + 1) : trimmed;
  return Math.floor((b64.length * 3) / 4);
};

const validateMediaTotalSize = (mediaAssets) => {
  if (!Array.isArray(mediaAssets)) return true;
  const totalBytes = mediaAssets.reduce((sum, item) => sum + estimateBase64Bytes(item), 0);
  return totalBytes <= MAX_MEDIA_BYTES;
};

const resolveAssignees = async (assigneeIds) => {
  if (!Array.isArray(assigneeIds) || assigneeIds.length === 0) {
    return { ids: [], details: [], usersWithTokens: [] };
  }
  const validIds = [
    ...new Set(
      assigneeIds.filter((id) => id && mongoose.Types.ObjectId.isValid(id)).map(String)
    ),
  ];
  if (validIds.length === 0) {
    return { ids: [], details: [], usersWithTokens: [] };
  }

  const users = await User.find({ _id: { $in: validIds } })
    .select("name username role expoPushToken")
    .lean();

  return {
    ids: users.map((u) => u._id),
    details: users.map((u) => ({
      _id: u._id,
      name: u.name || "",
      username: u.username || "",
      role: u.role || "",
    })),
    usersWithTokens: users,
  };
};

const cleanExternalNames = (names) => {
  if (!Array.isArray(names)) return [];
  return [...new Set(names.map((n) => String(n || "").trim()).filter(Boolean))];
};

const uploadMediaList = async (mediaAssets) => {
  if (!Array.isArray(mediaAssets) || mediaAssets.length === 0) return [];
  const slice = mediaAssets.slice(0, 5);
  const uploaded = [];
  for (const item of slice) {
    const str = String(item || "").trim();
    if (!str) continue;
    if (/^https?:\/\//i.test(str)) {
      uploaded.push(str);
    } else {
      const url = await uploadClientLogo(str);
      if (url) uploaded.push(url);
    }
  }
  return uploaded;
};

const notifyAssignedUsers = async (users, task, creatorId) => {
  if (!Array.isArray(users) || users.length === 0) return;
  const projSuffix = task.projectDetails?.projectTitle
    ? ` • ${task.projectDetails.projectTitle}`
    : "";
  await Promise.all(
    users
      .filter(
        (u) =>
          u.expoPushToken &&
          (!creatorId || String(u._id) !== String(creatorId))
      )
      .map((u) =>
        sendPushNotification(u.expoPushToken, {
          title: "New Task Assigned",
          body: `${task.title}${projSuffix}`,
          data: { type: "task_assigned", taskId: String(task._id) },
        })
      )
  );
};

export const fetchTasks = async (req, res) => {
  try {
    const { status, search } = req.query;
    const andConditions = [];

    if (req.user?.role === "staff") {
      andConditions.push({
        $or: [
          { createdBy: req.user.userId },
          { assignees: req.user.userId },
        ],
      });
    }

    if (status && ALLOWED_STATUSES.includes(status)) {
      andConditions.push({ status });
    }

    if (search && search.trim()) {
      const q = search.trim();
      andConditions.push({
        $or: [
          { title: { $regex: q, $options: "i" } },
          { description: { $regex: q, $options: "i" } },
          { "projectDetails.projectTitle": { $regex: q, $options: "i" } },
          { "assigneeDetails.name": { $regex: q, $options: "i" } },
          { externalAssignees: { $regex: q, $options: "i" } },
        ],
      });
    }

    const filter = andConditions.length > 0 ? { $and: andConditions } : {};
    const tasks = await Task.find(filter).sort({ createdAt: -1 }).lean();

    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No tasks found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Tasks fetched",
      data: tasks,
    });
  } catch (error) {
    console.error("Fetch tasks error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const getTaskById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }

    const task = await Task.findById(id).lean();
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (req.user?.role === "staff") {
      const uid = String(req.user.userId);
      const isCreator = String(task.createdBy || "") === uid;
      const isAssignee = (task.assignees || []).some((a) => String(a) === uid);
      if (!isCreator && !isAssignee) {
        return res.status(403).json({
          success: false,
          message: "You do not have access to this task",
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Task fetched",
      data: task,
    });
  } catch (error) {
    console.error("Get task by id error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const createTask = async (req, res) => {
  try {
    const {
      title,
      description,
      assignees,
      externalAssignees,
      projectId,
      mediaAssets,
      timeline,
      status,
    } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Task title is required",
      });
    }

    if (Array.isArray(mediaAssets) && mediaAssets.length > 5) {
      return res.status(400).json({
        success: false,
        message: "Maximum 5 media assets are allowed",
      });
    }
    if (!validateMediaTotalSize(mediaAssets)) {
      return res.status(400).json({
        success: false,
        message: "Total media assets size cannot exceed 5 MB",
      });
    }

    const resolved = await resolveAssignees(assignees);
    const external = cleanExternalNames(externalAssignees);

    let projectObjId = null;
    let projectDetails = { projectTitle: "", organizationName: "" };
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      const project = await Project.findById(projectId).lean();
      if (project) {
        projectObjId = project._id;
        projectDetails = {
          projectTitle: project.projectTitle || "",
          organizationName:
            project.organizationName ||
            project.clientDetails?.organizationName ||
            "",
        };
      }
    }

    const uploadedMedia = await uploadMediaList(mediaAssets);
    const creator = req.user?.userId
      ? await User.findById(req.user.userId).select("name").lean()
      : null;

    const task = await Task.create({
      title: title.trim(),
      description: String(description || "").trim(),
      assignees: resolved.ids,
      assigneeDetails: resolved.details,
      externalAssignees: external,
      projectId: projectObjId,
      projectDetails,
      mediaAssets: uploadedMedia,
      timeline: String(timeline || "").trim(),
      status: ALLOWED_STATUSES.includes(status) ? status : "Pending",
      createdBy: req.user?.userId || null,
      createdByName: creator?.name || req.user?.username || "",
    });

    await notifyAssignedUsers(resolved.usersWithTokens, task, req.user?.userId);

    return res.status(201).json({
      success: true,
      message: "Task created successfully",
      data: task,
    });
  } catch (error) {
    console.error("Create task error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const updateTask = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (req.user?.role === "staff") {
      const uid = String(req.user.userId);
      const isCreator = String(task.createdBy || "") === uid;
      const isAssignee = (task.assignees || []).some((a) => String(a) === uid);
      if (!isCreator && !isAssignee) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to update this task",
        });
      }
    }

    const {
      title,
      description,
      assignees,
      externalAssignees,
      projectId,
      mediaAssets,
      timeline,
      status,
    } = req.body;

    const previousIds = new Set((task.assignees || []).map(String));
    let newlyAddedUsers = [];

    if (title !== undefined && title.trim()) {
      task.title = title.trim();
    }
    if (description !== undefined) {
      task.description = String(description || "").trim();
    }
    if (assignees !== undefined) {
      const resolved = await resolveAssignees(assignees);
      task.assignees = resolved.ids;
      task.assigneeDetails = resolved.details;
      newlyAddedUsers = resolved.usersWithTokens.filter(
        (u) => !previousIds.has(String(u._id))
      );
    }
    if (externalAssignees !== undefined) {
      task.externalAssignees = cleanExternalNames(externalAssignees);
    }
    if (projectId !== undefined) {
      if (!projectId) {
        task.projectId = null;
        task.projectDetails = { projectTitle: "", organizationName: "" };
      } else if (mongoose.Types.ObjectId.isValid(projectId)) {
        const project = await Project.findById(projectId).lean();
        if (project) {
          task.projectId = project._id;
          task.projectDetails = {
            projectTitle: project.projectTitle || "",
            organizationName:
              project.organizationName ||
              project.clientDetails?.organizationName ||
              "",
          };
        }
      }
    }
    if (mediaAssets !== undefined) {
      if (Array.isArray(mediaAssets) && mediaAssets.length > 5) {
        return res.status(400).json({
          success: false,
          message: "Maximum 5 media assets are allowed",
        });
      }
      if (!validateMediaTotalSize(mediaAssets)) {
        return res.status(400).json({
          success: false,
          message: "Total media assets size cannot exceed 5 MB",
        });
      }
      task.mediaAssets = await uploadMediaList(mediaAssets);
    }
    if (timeline !== undefined) {
      task.timeline = String(timeline || "").trim();
    }
    if (status && ALLOWED_STATUSES.includes(status)) {
      task.status = status;
    }

    await task.save();

    if (newlyAddedUsers.length > 0) {
      await notifyAssignedUsers(newlyAddedUsers, task, req.user?.userId);
    }

    return res.status(200).json({
      success: true,
      message: "Task updated successfully",
      data: task,
    });
  } catch (error) {
    console.error("Update task error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const updateTaskStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (req.user?.role === "staff") {
      const uid = String(req.user.userId);
      const isCreator = String(task.createdBy || "") === uid;
      const isAssignee = (task.assignees || []).some((a) => String(a) === uid);
      if (!isCreator && !isAssignee) {
        return res.status(403).json({
          success: false,
          message: "You can only update your own or assigned tasks",
        });
      }
    }

    const { status } = req.body;
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Pending, In Progress, or Completed",
      });
    }

    task.status = status;
    await task.save();

    return res.status(200).json({
      success: true,
      message: "Task status updated",
      data: task,
    });
  } catch (error) {
    console.error("Update task status error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};

export const deleteTask = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid task ID" });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (
      req.user?.role === "staff" &&
      String(task.createdBy || "") !== String(req.user.userId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only delete tasks you created",
      });
    }

    await Task.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    console.error("Delete task error:", error);
    return res.status(500).json({
      success: false,
      message: `Backend server error: ${error.message || error}`,
    });
  }
};
