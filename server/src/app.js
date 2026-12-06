import crypto from "node:crypto";
import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { createUser, User, verifyUserCredentials } from "./users.js";
import { Subject } from "./subjects.js";
import { Activity, PRIORITIES, publicActivity, STATUSES } from "./activities.js";

export const IDLE_MS = 30 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[a-zA-Z0-9_-]+$/, "Usuario inválido"),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(128),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

const createActivitySchema = z
  .object({
    title: z.string().trim().min(1).max(140),
    subject: z.string().trim().min(1).max(50),
    priority: z.enum(PRIORITIES).default("Media"),
    status: z.enum(STATUSES).default("Pendiente"),
    dueDate: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => {
        if (!val) return null;
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? undefined : d;
      }),
    notes: z.string().trim().max(1000).optional().default(""),
  })
  .strict();

const updateActivitySchema = createActivitySchema.partial();

function ensureCsrfToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(24).toString("hex");
  }
  return req.session.csrfToken;
}

export function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ message: "No autenticado" });
  }
  return next();
}

export function createApp({ config, sessionStore }) {
  const app = express();

  if (config.isProd) {
    app.set("trust proxy", 1);
  }

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "64kb" }));

  const store =
    sessionStore ||
    MongoStore.create({
      mongoUrl: config.mongodbUri,
      ttl: Math.floor(MAX_AGE_MS / 1000),
    });

  app.use(
    session({
      name: "agenda.sid",
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      store,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: config.isProd,
        path: "/api",
        maxAge: MAX_AGE_MS,
      },
    })
  );

  // Control de caducidad por inactividad y duración absoluta
  app.use("/api", async (req, res, next) => {
    if (!req.session?.userId) return next();

    const now = Date.now();
    const createdAt = req.session.createdAt || now;
    const lastActive = req.session.lastActive || now;

    if (now - createdAt > MAX_AGE_MS || now - lastActive > IDLE_MS) {
      req.session.destroy(() => {});
      res.clearCookie("agenda.sid", { path: "/api" });
      return res.status(401).json({ message: "Sesión expirada" });
    }

    req.session.createdAt = createdAt;
    req.session.lastActive = now;
    return next();
  });

  // Protección de origen y CSRF en métodos de escritura
  app.use("/api", (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

    const origin = req.get("origin");
    if (!origin || origin !== config.webOrigin) {
      return res.status(403).json({ message: "Origen no permitido" });
    }

    const tokenHeader = req.get("x-csrf-token");
    const expected = req.session?.csrfToken;
    if (
      !tokenHeader ||
      !expected ||
      tokenHeader.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(tokenHeader), Buffer.from(expected))
    ) {
      return res.status(403).json({ message: "Token CSRF inválido" });
    }

    return next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/auth/csrf", (req, res) => {
    const csrfToken = ensureCsrfToken(req);
    res.json({ csrfToken });
  });

  app.get("/api/auth/me", async (req, res, next) => {
    try {
      if (!req.session?.userId) {
        return res.json({ user: null });
      }
      const doc = await User.findById(req.session.userId).lean();
      if (!doc) {
        req.session.destroy(() => {});
        return res.json({ user: null });
      }
      return res.json({
        user: { id: String(doc._id), username: doc.username, email: doc.email },
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/auth/register", authLimiter, async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Datos de registro inválidos" });
      }
      const user = await createUser(parsed.data);
      const csrfToken = ensureCsrfToken(req);
      req.session.userId = user.id;
      req.session.createdAt = Date.now();
      req.session.lastActive = Date.now();
      return res.status(201).json({ user, csrfToken });
    } catch (err) {
      if (err.status === 409) {
        return res.status(409).json({ message: err.message });
      }
      return next(err);
    }
  });

  app.post("/api/auth/login", authLimiter, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Credenciales inválidas" });
      }
      const user = await verifyUserCredentials(parsed.data);
      if (!user) {
        return res.status(401).json({ message: "Correo o contraseña incorrectos" });
      }
      const csrfToken = ensureCsrfToken(req);
      req.session.userId = user.id;
      req.session.createdAt = Date.now();
      req.session.lastActive = Date.now();
      return res.json({ user, csrfToken });
    } catch (err) {
      return next(err);
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.clearCookie("agenda.sid", { path: "/api" });
      res.status(204).end();
    });
  });

  app.get("/api/subjects", requireAuth, async (_req, res, next) => {
    try {
      const items = await Subject.find({}).sort({ name: 1 }).lean();
      res.json({
        subjects: items.map((s) => ({ code: s.code, name: s.name })),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/activities", requireAuth, async (req, res, next) => {
    try {
      const filter = { owner: req.session.userId };
      if (req.query.priority && PRIORITIES.includes(String(req.query.priority))) {
        filter.priority = String(req.query.priority);
      }
      if (req.query.status && STATUSES.includes(String(req.query.status))) {
        filter.status = String(req.query.status);
      }
      if (req.query.subject) {
        filter.subject = String(req.query.subject).trim().toLowerCase();
      }

      const docs = await Activity.find(filter)
        .sort({ updatedAt: -1, createdAt: -1 })
        .lean();

      res.json({ activities: docs.map(publicActivity) });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/activities", requireAuth, async (req, res, next) => {
    try {
      const parsed = createActivitySchema.safeParse(req.body);
      if (!parsed.success || parsed.data.dueDate === undefined) {
        return res.status(400).json({ message: "Datos de actividad inválidos" });
      }

      const created = await Activity.create({
        ...parsed.data,
        owner: req.session.userId,
      });

      return res.status(201).json({ activity: publicActivity(created) });
    } catch (err) {
      return next(err);
    }
  });

  app.patch("/api/activities/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!/^[a-fA-F0-9]{24}$/.test(id)) {
        return res.status(400).json({ message: "ID de actividad inválido" });
      }

      const parsed = updateActivitySchema.safeParse(req.body);
      if (!parsed.success || parsed.data.dueDate === undefined) {
        return res.status(400).json({ message: "Datos de actualización inválidos" });
      }

      const updated = await Activity.findOneAndUpdate(
        { _id: id, owner: req.session.userId },
        { $set: parsed.data },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        return res.status(404).json({ message: "Actividad no encontrada" });
      }

      return res.json({ activity: publicActivity(updated) });
    } catch (err) {
      return next(err);
    }
  });

  app.delete("/api/activities/:id", requireAuth, async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!/^[a-fA-F0-9]{24}$/.test(id)) {
        return res.status(400).json({ message: "ID de actividad inválido" });
      }

      const deleted = await Activity.findOneAndDelete({
        _id: id,
        owner: req.session.userId,
      }).lean();

      if (!deleted) {
        return res.status(404).json({ message: "Actividad no encontrada" });
      }

      return res.status(204).end();
    } catch (err) {
      return next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ message: "Error interno del servidor" });
  });

  return app;
}