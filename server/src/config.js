import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z.string().trim().min(1, "MONGODB_URI es obligatoria"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  WEB_ORIGIN: z.string().trim().min(1, "WEB_ORIGIN es obligatoria"),
});

function normalizeOrigin(value, isProd) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("WEB_ORIGIN no es una URL válida");
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("WEB_ORIGIN no debe incluir ruta, query ni hash");
  }
  if (isProd && parsed.protocol !== "https:") {
    throw new Error("WEB_ORIGIN debe usar HTTPS en producción");
  }
  if (!isProd && !["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("WEB_ORIGIN debe usar HTTP o HTTPS");
  }
  return parsed.origin;
}

export function loadConfig(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".") || "env");
    throw new Error(`Configuración inválida en: ${[...new Set(names)].join(", ")}`);
  }

  const isProd = parsed.data.NODE_ENV === "production";
  const webOrigin = normalizeOrigin(parsed.data.WEB_ORIGIN, isProd);

  return {
    nodeEnv: parsed.data.NODE_ENV,
    isProd,
    port: parsed.data.PORT,
    mongodbUri: parsed.data.MONGODB_URI,
    sessionSecret: parsed.data.SESSION_SECRET,
    webOrigin,
  };
}