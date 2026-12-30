import crypto from "crypto";

const ALLOWED_TRANSITIONS = {
  PENDING: ["SUCCESS", "FAILED", "CANCELLED"],
  FAILED: ["SUCCESS"],
  CANCELLED: [],
  SUCCESS: ["PARTIALLY_REFUNDED", "REFUNDED"],
  PARTIALLY_REFUNDED: ["PARTIALLY_REFUNDED", "REFUNDED"],
  REFUNDED: [],
};

// Decoupled registry allowing business modules to subscribe to verified payment completions
const serviceHandlers = new Map();

export const registerServiceHandler = (serviceType, handlerFn) => {
  if (!serviceType || typeof handlerFn !== "function") {
    throw new Error(`Invalid payment service handler for: ${serviceType}`);
  }
  serviceHandlers.set(String(serviceType).trim().toUpperCase(), handlerFn);
};

export const getServiceHandler = (serviceType) => {
  if (!serviceType) return null;
  return serviceHandlers.get(String(serviceType).trim().toUpperCase()) || null;
};

export const clearServiceHandlers = () => {
  serviceHandlers.clear();
};

export const buildPaymentError = (status, message, errorCode = "PAYMENT_ERROR") => {
  const err = new Error(message);
  err.status = status;
  err.errorCode = errorCode;
  return err;
};

export const assertPositiveIntegerAmount = (amount, fieldName = "amount") => {
  const parsed = Number(amount);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw buildPaymentError(
      400,
      `${fieldName} must be a positive integer in the smallest currency unit (paise for INR)`,
      [fieldName]
    );
  }
  return parsed;
};

export const normalizeServiceRefId = (value) => {
  if (value === undefined || value === null || value === "") return null;
  return String(value).trim() || null;
};

const LEGACY_SANDBOX_ID_PATTERN = /^(order|pay|rfnd)_sbx_/i;

export const isLegacySandboxIdentifier = (id) =>
  Boolean(id && LEGACY_SANDBOX_ID_PATTERN.test(String(id).trim()));

export const canTransitionStatus = (fromStatus, toStatus) => {
  if (fromStatus === toStatus) return false;
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
};

export const generateCode = (prefix) => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${year}-${suffix}`;
};

export const generateUniqueFieldCode = async (Model, field, prefix) => {
  let code = generateCode(prefix);
  while (await Model.exists({ [field]: code })) {
    code = generateCode(prefix);
  }
  return code;
};

export const buildPagination = (query = {}, defaultLimit = 15, maxLimit = 50) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(query.limit) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};
