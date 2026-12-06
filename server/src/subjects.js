import mongoose from "mongoose";

export const DEFAULT_SUBJECTS = [
  { code: "calculo", name: "Cálculo / Matemáticas" },
  { code: "programacion", name: "Programación" },
  { code: "redes", name: "Redes / Sistemas" },
  { code: "general", name: "General" },
];

const subjectSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
  },
  { timestamps: true }
);

export const Subject =
  mongoose.models.Subject || mongoose.model("Subject", subjectSchema);

export async function seedSubjects() {
  await Subject.syncIndexes();
  for (const item of DEFAULT_SUBJECTS) {
    await Subject.updateOne(
      { code: item.code },
      { $setOnInsert: item },
      { upsert: true }
    );
  }
  return Subject.find({}).sort({ name: 1 }).lean();
}