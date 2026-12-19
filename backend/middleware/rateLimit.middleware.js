import jwt from "jsonwebtoken";
import {
  RATE_LIMIT_SETTINGS,
  GLOBAL_RATE_LIMIT,
  RATE_LIMIT_CONFIG,
} from "../config/rateLimit.config.js";
import { defaultRateLimitStore } from "./rateLimit.store.js";

const ROLE_LIMIT_KEY_ALIASES = {
  SUPER_ADMIN: ["SUPER_ADMIN", "superAdmin", "super_admin"],
  ADMIN: ["ADMIN", "admin"],
  ADVOCATE: ["ADVOCATE", "advocate"],
  CLERK: ["CLERK", "clerk"],
  TYPIST: ["TYPIST", "typist"],
  STAMP_VENDOR: ["STAMP_VENDOR", "stampVendor", "stamp_vendor"],
};

const normalizeIp = (rawIp) => {
  if (!rawIp) return "unknown";
  return rawIp.startsWith("::ffff:") ? rawIp.slice(7) : rawIp;
};

export const getClientIp = (req) => normalizeIp(req.ip || req.socket?.remoteAddress);

/**
 * Extracts an authenticated user ID for rate-limit key partitioning.
 * Falls back safely to null if the Bearer token is missing or invalid so guests use IP keys.
 */
const resolveAuthenticatedUserId = (req) => {
  if (req.user?.id) return String(req.user.id);

  const authHeader = req.headers?.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return null;

  const token = authHeader.slice(7).trim();
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!token || !secret) return null;

  try {
    const decoded = jwt.verify(token, secret);
    return decoded?.sub ? String(decoded.sub) : null;
  } catch {
    return null;
  }
};

export const resolveClientIdentifier = (req) => {
  const userId = resolveAuthenticatedUserId(req);
  if (userId) return `user_${userId}`;
  return `ip_${getClientIp(req)}`;
};

const isPathExcluded = (req, excludedPaths = []) => {
  const targetPath = (req.originalUrl || req.url || "").split("?")[0];
  return excludedPaths.some(
    (prefix) => targetPath === prefix || targetPath.startsWith(`${prefix}/`)
  );
};

export const resolveLimitForRole = (limits, role) => {
  if (!limits || typeof limits !== "object") return null;

  if (!role) {
    return typeof limits.guest === "number"
      ? limits.guest
      : typeof limits.default === "number"
        ? limits.default
        : null;
  }

  const candidateKeys = ROLE_LIMIT_KEY_ALIASES[role] || [role, role.toLowerCase()];
  for (const key of candidateKeys) {
    if (typeof limits[key] === "number" && limits[key] > 0) {
      return limits[key];
    }
  }

  return typeof limits.default === "number" && limits.default > 0 ? limits.default : null;
};

/**
 * Shared quota evaluator used by both global and internal rate limiters.
 */
const enforceQuota = async ({
  store,
  key,
  windowMs,
  maxRequests,
  message,
  res,
  next,
}) => {
  const { count, resetAt, remainingMs } = await store.increment(key, windowMs);
  const remaining = Math.max(0, maxRequests - count);

  res.setHeader("X-RateLimit-Limit", String(maxRequests));
  res.setHeader("X-RateLimit-Remaining", String(remaining));
  res.setHeader("X-RateLimit-Reset", String(Math.ceil(resetAt / 1000)));

  if (count > maxRequests) {
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil(remainingMs / 1000))));
    return res.status(429).json({
      success: false,
      message: message || "Too many requests. Please try again later.",
      data: null,
      error: "RATE_LIMITED",
    });
  }

  return next();
};

/**
 * Creates a centralized global rate-limiter middleware protecting all API endpoints.
 */
export const createGlobalRateLimiter = (store = defaultRateLimitStore) => {
  return async (req, res, next) => {
    try {
      if (!RATE_LIMIT_SETTINGS.global?.enabled || !GLOBAL_RATE_LIMIT.enabled) {
        return next();
      }

      if (isPathExcluded(req, GLOBAL_RATE_LIMIT.excludedPaths)) {
        return next();
      }

      const identifier = resolveClientIdentifier(req);
      const overrideLimit = GLOBAL_RATE_LIMIT.clientOverrides?.[identifier];
      const maxRequests =
        typeof overrideLimit === "number" && overrideLimit > 0
          ? overrideLimit
          : GLOBAL_RATE_LIMIT.maxRequests;

      if (typeof maxRequests !== "number" || maxRequests <= 0) {
        return next();
      }

      return await enforceQuota({
        store,
        key: `rate-limit:global:${identifier}`,
        windowMs: GLOBAL_RATE_LIMIT.windowMs,
        maxRequests,
        message: GLOBAL_RATE_LIMIT.message,
        res,
        next,
      });
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Creates a role-aware, route-specific rate-limiter middleware bound to a configured policy.
 * Must be placed after `authenticate` on authenticated routes so `req.user.role` is resolved.
 */
export const rateLimitPolicy = (policyName, store = defaultRateLimitStore) => {
  return async (req, res, next) => {
    try {
      if (!RATE_LIMIT_SETTINGS.internal?.enabled) {
        return next();
      }

      const policy = RATE_LIMIT_CONFIG[policyName];
      if (!policy || policy.enabled === false) {
        return next();
      }

      const maxRequests = resolveLimitForRole(policy.limits, req.user?.role);
      if (typeof maxRequests !== "number" || maxRequests <= 0) {
        return next();
      }

      const identifier = resolveClientIdentifier(req);
      return await enforceQuota({
        store,
        key: `rate-limit:${policyName}:${identifier}`,
        windowMs: policy.windowMs,
        maxRequests,
        message: policy.message,
        res,
        next,
      });
    } catch (err) {
      return next(err);
    }
  };
};

export const globalRateLimiter = createGlobalRateLimiter(defaultRateLimitStore);
