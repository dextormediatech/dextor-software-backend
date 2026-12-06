import mongoose from "mongoose";

const projectCostSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    projectDetails: {
      projectTitle: { type: String, required: true, trim: true },
      organizationName: { type: String, default: "", trim: true },
      service: { type: String, default: "", trim: true },
    },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["Staff Payout", "Rent", "Vendor / Software", "Marketing / Ads", "Other"],
      default: "Staff Payout",
    },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    notes: { type: String, default: "", trim: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.models.ProjectCost ||
  mongoose.model("ProjectCost", projectCostSchema);
