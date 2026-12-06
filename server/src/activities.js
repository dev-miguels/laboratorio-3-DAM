import mongoose from "mongoose";

export const PRIORITIES = ["Baja", "Media", "Alta"];
export const STATUSES = ["Pendiente", "En progreso", "Hecho"];

const activitySchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 140,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 50,
    },
    priority: {
      type: String,
      required: true,
      enum: PRIORITIES,
      default: "Media",
    },
    status: {
      type: String,
      required: true,
      enum: STATUSES,
      default: "Pendiente",
    },
    dueDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  { timestamps: true }
);

export const Activity =
  mongoose.models.Activity || mongoose.model("Activity", activitySchema);

export function publicActivity(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    title: doc.title,
    subject: doc.subject,
    priority: doc.priority,
    status: doc.status,
    dueDate: doc.dueDate ? new Date(doc.dueDate).toISOString().slice(0, 10) : "",
    notes: doc.notes || "",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}