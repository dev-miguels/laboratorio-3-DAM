import mongoose from "mongoose";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
import { User } from "./users.js";
import { seedSubjects } from "./subjects.js";
import { Activity } from "./activities.js";

async function start() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    console.error(`[arranque:config] ${err.message}`);
    process.exit(1);
  }

  try {
    await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 10000 });
    await User.syncIndexes();
    await Activity.syncIndexes();
    await seedSubjects();
  } catch (err) {
    console.error(`[arranque:db] Error conectando o inicializando datos: ${err.message}`);
    process.exit(1);
  }

  const app = createApp({ config });
  app.listen(config.port, () => {
    console.log(`API escuchando en http://localhost:${config.port}`);
  });
}

start();