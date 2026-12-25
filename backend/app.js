import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import moduleRoutes from "./modules/index.js";
import { getUploadRoot } from "./config/storage.js";
import { globalRateLimiter } from "./middleware/rateLimit.middleware.js";

const app = express();

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// CORS configuration
const allowedOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";
app.use(
  cors({
    origin: allowedOrigin.split(",").map((s) => s.trim()),
    credentials: true,
  })
);

app.use(
  express.json({
    limit: "100kb",
    verify: (req, _res, buf) => {
      if (buf?.length) {
        req.rawBody = buf.toString("utf8");
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());

// Basic recursive Mongo operator sanitization ($ and leading dots)
const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith("$") || k.includes(".")) continue;
    clean[k] = sanitizeObject(v);
  }
  return clean;
};

app.use((req, _res, next) => {
  if (req.body && typeof req.body === "object") req.body = sanitizeObject(req.body);
  next();
});

// Serve ONLY public uploads statically; private verification documents require /api/v1/documents/:id/download
app.use("/uploads/public", express.static(path.join(getUploadRoot(), "public")));

// Central API mount (Global Rate Limiting runs before all API routes)
app.use("/api/v1", globalRateLimiter);
app.use("/api/v1", moduleRoutes);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
    error: "NOT_FOUND",
  });
});

// Global error handler
app.use((err, _req, res, _next) => {
  const statusCode = err.status || (err.name === "MulterError" ? 400 : 500);
  const message =
    statusCode === 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Unexpected error";

  if (process.env.NODE_ENV !== "test") {
    console.error("API Error:", err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    data: null,
    error: statusCode === 500 && process.env.NODE_ENV === "production" ? "SERVER_ERROR" : err.name || "ERROR",
  });
});

export default app;
