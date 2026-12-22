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

export const hasPermission = (user, permission) => {
  if (!user || !Array.isArray(user.permissions)) return false;
  if (user.permissions.includes("*")) return true;
  if (Array.isArray(permission)) {
    return permission.some((p) => user.permissions.includes(p));
  }
  return user.permissions.includes(permission);
};
