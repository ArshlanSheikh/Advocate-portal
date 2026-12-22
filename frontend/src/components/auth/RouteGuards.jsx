import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { PATHS } from "../../constants/paths.js";
import { ADMIN_ROLES, getDashboardPathForRole } from "../../constants/roles.js";
import Loader from "../common/Loader/Loader.jsx";

export const RequireAuth = ({ redirectTo = PATHS.LOGIN }) => {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();

  if (initializing) return <Loader fullPage label="Verifying session..." />;
  if (!isAuthenticated) return <Navigate to={redirectTo} state={{ from: location }} replace />;

  return <Outlet />;
};

export const RedirectIfAuthenticated = ({ adminOnly = false, silentInitializing = false }) => {
  const { user, initializing, isAuthenticated } = useAuth();

  if (initializing) {
    return silentInitializing ? null : <Loader fullPage label="Verifying session..." />;
  }
  if (!isAuthenticated) return <Outlet />;

  if (adminOnly && !ADMIN_ROLES.includes(user?.role)) {
    return <Outlet />;
  }

  return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
};

export const RequireRole = ({ allowedRoles = [], redirectTo = PATHS.HOME }) => {
  const { user, initializing, isAuthenticated } = useAuth();
  const location = useLocation();

  if (initializing) return <Loader fullPage label="Verifying permissions..." />;
  if (!isAuthenticated) {
    return <Navigate to={PATHS.ADMIN_LOGIN} state={{ from: location }} replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={redirectTo} replace />;
  }

  return <Outlet />;
};
