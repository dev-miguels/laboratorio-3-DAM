import mongoose from "mongoose";
import { loadConfig } from "./config.js";
import { seedSubjects } from "./subjects.js";

async function run() {
  const config = loadConfig();
  await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 10000 });
  const subjects = await seedSubjects();
  console.log(`Catálogo listo (${subjects.length} materias):`, subjects.map((s) => `${s.code} (${s.name})`).join(", "));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("[seed:subjects]", err.message);
  process.exit(1);
});