import jwt from "jsonwebtoken";
import User from "../users/user.model.js";

const MEMBER_BASE_PERMISSIONS = [
  "public:read",
  "profile:manage_own",
  "membership:read_own",
  "payment:create_own",
  "payment:read_own",
  "document:manage_own",
  "notification:read_own",
];

export const ROLE_PERMISSIONS = {
  ADVOCATE: [...MEMBER_BASE_PERMISSIONS, "advocate:access"],
  CLERK: [...MEMBER_BASE_PERMISSIONS, "clerk:access"],
  TYPIST: [...MEMBER_BASE_PERMISSIONS, "typist:access"],
  STAMP_VENDOR: [...MEMBER_BASE_PERMISSIONS, "stamp_vendor:access"],
  ADMIN: [
    ...MEMBER_BASE_PERMISSIONS,
    "profile:read_all",
    "profile:manage_all",
    "membership:read_all",
    "membership:manage",
    "membership:block",
    "membership:offline_payment",
    "membership:refund",
    "payment:read_all",
    "payment:record_offline",
    "payment:refund",
    "document:verify",
    "admin:overview",
    "user:read_all",
    "user:manage_status",
    "user:manage_roles",
    "committee:manage",
    "gallery:manage",
    "event:manage",
    "contact:manage",
    "audit:read",
  ],
  SUPER_ADMIN: ["*"],
};

export const resolvePermissions = (role, customPermissions = []) => {
  const base = ROLE_PERMISSIONS[role] || [];
  if (base.includes("*")) return ["*"];
  return Array.from(new Set([...base, ...(customPermissions || [])]));
};

export const hasPermission = (permissions, required) => {
  if (!Array.isArray(permissions)) return false;
  if (permissions.includes("*")) return true;
  if (Array.isArray(required)) {
    return required.some((perm) => permissions.includes(perm));
  }
  return permissions.includes(required);
};

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token required",
        data: null,
        error: "UNAUTHORIZED",
      });
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env.JWT_ACCESS_SECRET;
    const decoded = jwt.verify(token, secret);

    const user = await User.findById(decoded.sub).lean();
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
        data: null,
        error: "UNAUTHORIZED",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Account is not active. Please contact the Bar Secretariat.",
        data: null,
        error: "ACCOUNT_INACTIVE",
      });
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      mobile: user.mobile,
      fullName: user.fullName,
      role: user.role,
      requestedRole: user.requestedRole || user.role,
      accountStatus: user.accountStatus,
      isMobileVerified: Boolean(user.isMobileVerified),
      permissions: resolvePermissions(user.role, user.customPermissions),
    };

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
      data: null,
      error: "INVALID_TOKEN",
    });
  }
};

export const requirePermission = (requiredPermission) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
      data: null,
      error: "UNAUTHORIZED",
    });
  }

  if (!hasPermission(req.user.permissions, requiredPermission)) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to perform this action",
      data: null,
      error: "FORBIDDEN",
    });
  }

  next();
};

export const requireRole = (...allowedRoles) => {
  const flatRoles = allowedRoles.flat();
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
        data: null,
        error: "UNAUTHORIZED",
      });
    }

    if (!flatRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Your role is not authorized to access this resource",
        data: null,
        error: "FORBIDDEN",
      });
    }

    return next();
  };
};
