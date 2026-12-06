import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    assignees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    assigneeDetails: [
      {
        _id: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        name: { type: String, default: "", trim: true },
        username: { type: String, default: "", trim: true },
        role: { type: String, default: "", trim: true },
      },
    ],
    externalAssignees: {
      type: [String],
      default: [],
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    projectDetails: {
      projectTitle: { type: String, default: "", trim: true },
      organizationName: { type: String, default: "", trim: true },
    },
    mediaAssets: {
      type: [String],
      default: [],
      validate: [(v) => !v || v.length <= 5, "Maximum 5 media assets allowed"],
    },
    timeline: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    createdByName: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

export default mongoose.models.Task || mongoose.model("Task", taskSchema);
