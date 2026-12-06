import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    department: { type: String },
    designation: { type: String, default: "", trim: true },
    role: { type: String, enum: ["owner", "staff"], required: true },
    salaryType: {
      type: String,
      enum: ["fixed", "project_based"],
      default: "fixed",
    },
    salaryAmount: { type: Number, default: 0, min: 0 },
    nav_json: { type: mongoose.Schema.Types.Mixed, default: {} },
    expoPushToken: { type: String, default: "", trim: true },
    username: { type: String, required: true },
    password: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model("User", userSchema);
