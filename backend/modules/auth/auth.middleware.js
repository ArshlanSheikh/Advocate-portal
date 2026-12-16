import jwt from "jsonwebtoken";
import User from "../users/user.model.js";

export const ROLE_PERMISSIONS = {
  member: [
    "public:read",
    "profile:manage_own",
    "membership:apply_own",
    "payment:create_own",
    "payment:read_own",
    "document:manage_own",
    "notification:read_own",
  ],
  committee_staff: [
    "public:read",
    "profile:manage_own",
    "membership:apply_own",
    "payment:create_own",
    "payment:read_own",
    "document:manage_own",
    "notification:read_own",
    "admin:overview",
    "membership:read_all",
    "document:verify",
    "notice:manage",
    "resource:manage",
    "gallery:manage",
    "event:manage",
    "contact:manage",
  ],
  admin: [
    "public:read",
    "profile:manage_own",
    "profile:read_all",
    "profile:manage_all",
    "membership:apply_own",
    "membership:read_all",
    "membership:approve",
    "membership:manage_categories",
    "payment:create_own",
    "payment:read_own",
    "payment:read_all",
    "payment:verify_offline",
    "payment:refund",
    "document:manage_own",
    "document:verify",
    "notification:read_own",
    "admin:overview",
    "user:read_all",
    "user:manage_status",
    "notice:manage",
    "resource:manage",
    "committee:manage",
    "gallery:manage",
    "event:manage",
    "contact:manage",
    "audit:read",
  ],
  super_admin: ["*"],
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
      fullName: user.fullName,
      role: user.role,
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
