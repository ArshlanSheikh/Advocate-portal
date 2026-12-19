/**
 * Centralized Rate Limiting Configuration
 *
 * Controls both application-wide global limits and role-based internal route policies.
 * Switches in RATE_LIMIT_SETTINGS and individual `enabled` flags operate independently.
 */

export const RATE_LIMIT_SETTINGS = {
  global: {
    enabled: true,
  },
  internal: {
    enabled: true,
  },
};

export const GLOBAL_RATE_LIMIT = {
  enabled: true,
  windowMs: 15 * 60 * 1000,
  maxRequests: 300,
  // Intentionally excluded infrastructure/static paths
  excludedPaths: ["/api/v1/health", "/health", "/uploads/public"],
  // Optional per-client global overrides keyed by identifier (e.g., "user_<id>" or "ip_<addr>")
  clientOverrides: {},
  message: "Too many requests from this client. Please try again later.",
};

export const RATE_LIMIT_CONFIG = {
  auth: {
    enabled: true,
    windowMs: 15 * 60 * 1000,
    limits: {
      guest: 25,
      advocate: 25,
      clerk: 25,
      typist: 25,
      stampVendor: 25,
      admin: 40,
      superAdmin: 60,
      default: 25,
    },
    message: "Too many authentication attempts. Please try again later.",
  },

  contactSubmit: {
    enabled: true,
    windowMs: 15 * 60 * 1000,
    limits: {
      guest: 20,
      advocate: 20,
      clerk: 20,
      typist: 20,
      stampVendor: 20,
      admin: 50,
      superAdmin: 100,
      default: 20,
    },
    message: "Too many contact requests. Please try again later.",
  },

  documentUpload: {
    enabled: true,
    windowMs: 60 * 1000,
    limits: {
      advocate: 10,
      clerk: 10,
      typist: 10,
      stampVendor: 10,
      admin: 20,
      superAdmin: 30,
      default: 10,
    },
    message: "Document upload rate limit exceeded. Please wait before uploading again.",
  },

  profileUpdate: {
    enabled: true,
    windowMs: 60 * 1000,
    limits: {
      advocate: 5,
      clerk: 5,
      typist: 5,
      stampVendor: 5,
      admin: 15,
      superAdmin: 25,
      default: 5,
    },
    message: "Too many profile update requests. Please wait a moment and try again.",
  },

  paymentAction: {
    enabled: true,
    windowMs: 60 * 1000,
    limits: {
      advocate: 10,
      clerk: 10,
      typist: 10,
      stampVendor: 10,
      admin: 25,
      superAdmin: 40,
      default: 10,
    },
    message: "Too many payment requests. Please wait before retrying.",
  },

  membershipApply: {
    enabled: true,
    windowMs: 15 * 60 * 1000,
    limits: {
      advocate: 10,
      clerk: 10,
      typist: 10,
      stampVendor: 10,
      admin: 25,
      superAdmin: 50,
      default: 10,
    },
    message: "Too many membership application requests. Please try again later.",
  },
};
