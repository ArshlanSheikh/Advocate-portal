export const ROLES = {
  MEMBER: "member",
  COMMITTEE_STAFF: "committee_staff",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
};

export const ADMIN_ROLES = [ROLES.COMMITTEE_STAFF, ROLES.ADMIN, ROLES.SUPER_ADMIN];

export const hasPermission = (user, permission) => {
  if (!user || !Array.isArray(user.permissions)) return false;
  if (user.permissions.includes("*")) return true;
  if (Array.isArray(permission)) {
    return permission.some((p) => user.permissions.includes(p));
  }
  return user.permissions.includes(permission);
};
