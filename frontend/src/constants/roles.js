import { PATHS } from "./paths.js";

export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  ADVOCATE: "ADVOCATE",
  CLERK: "CLERK",
  TYPIST: "TYPIST",
  STAMP_VENDOR: "STAMP_VENDOR",
};

export const ADMIN_ROLES = [ROLES.ADMIN, ROLES.SUPER_ADMIN];
export const USER_PORTAL_ROLES = [
  ROLES.ADVOCATE,
  ROLES.CLERK,
  ROLES.TYPIST,
  ROLES.STAMP_VENDOR,
];

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: "Super Admin",
  [ROLES.ADMIN]: "Admin",
  [ROLES.ADVOCATE]: "Advocate",
  [ROLES.CLERK]: "Clerk",
  [ROLES.TYPIST]: "Typist",
  [ROLES.STAMP_VENDOR]: "Stamp Vendor",
};

export const ROLE_DASHBOARD_CONFIG = {
  [ROLES.SUPER_ADMIN]: {
    dashboardPath: PATHS.ADMIN_DASHBOARD,
    portalLabel: "Super Admin Portal",
    subtitle: "Full registry governance, role permissions, and institutional administration.",
    badgeTone: "gold",
  },
  [ROLES.ADMIN]: {
    dashboardPath: PATHS.ADMIN_DASHBOARD,
    portalLabel: "Admin Secretariat",
    subtitle: "Review registrations, manage members, and oversee Bar operations.",
    badgeTone: "navy",
  },
  [ROLES.ADVOCATE]: {
    dashboardPath: PATHS.USER_DASHBOARD,
    portalLabel: "Advocate Portal",
    subtitle: "Manage your Bar standing, enrollment profile, dues, and official notices.",
    badgeTone: "navy",
  },
  [ROLES.CLERK]: {
    dashboardPath: PATHS.USER_DASHBOARD,
    portalLabel: "Clerk Portal",
    subtitle: "Manage your filing clerk registration, court affiliation, and Bar updates.",
    badgeTone: "slate",
  },
  [ROLES.TYPIST]: {
    dashboardPath: PATHS.USER_DASHBOARD,
    portalLabel: "Typist Portal",
    subtitle: "Manage your court typist listing, documents, and association communications.",
    badgeTone: "slate",
  },
  [ROLES.STAMP_VENDOR]: {
    dashboardPath: PATHS.USER_DASHBOARD,
    portalLabel: "Stamp Vendor Portal",
    subtitle: "Manage your licensed vendor profile, membership standing, and notices.",
    badgeTone: "slate",
  },
};

export const getDashboardPathForRole = (role) =>
  ROLE_DASHBOARD_CONFIG[role]?.dashboardPath || PATHS.USER_DASHBOARD;

export const hasPermission = (user, permission) => {
  if (!user || !Array.isArray(user.permissions)) return false;
  if (user.permissions.includes("*")) return true;
  if (Array.isArray(permission)) {
    return permission.some((p) => user.permissions.includes(p));
  }
  return user.permissions.includes(permission);
};
