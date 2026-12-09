import mongoose from "mongoose";

const payoutSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    projectDetails: {
      projectTitle: { type: String, required: true, trim: true },
      organizationName: { type: String, default: "", trim: true },
      service: { type: String, default: "", trim: true },
    },
    employeeDetails: {
      name: { type: String, default: "", trim: true },
      username: { type: String, default: "", trim: true },
      role: { type: String, default: "", trim: true },
    },
    amount: { type: Number, required: true, min: 0.01 },
    paymentDate: { type: Date, required: true, default: Date.now },
    paymentMode: {
      type: String,
      enum: ["UPI", "Bank Transfer", "Cash", "Cheque", "Other"],
      default: "UPI",
    },
    notes: { type: String, default: "", trim: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.models.Payout || mongoose.model("Payout", payoutSchema);
