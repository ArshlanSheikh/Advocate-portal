import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PATHS } from "../constants/paths.js";
import { ADMIN_ROLES } from "../constants/roles.js";
import { AUTH_POPUP_PATHS } from "../context/AuthProvider.jsx";
import Loader from "../components/common/Loader/Loader.jsx";
import {
  RequireAuth,
  RequireRole,
  RedirectIfAuthenticated,
} from "../components/auth/RouteGuards.jsx";
import MainLayout from "../layouts/MainLayout/MainLayout.jsx";
import AuthModal from "../components/auth/AuthModal/AuthModal.jsx";

// Public pages
import Home from "../pages/public/Home/Home.jsx";
import About from "../pages/public/About/About.jsx";
import News from "../pages/public/News/News.jsx";
import Notices from "../pages/public/Notices/Notices.jsx";
import Directory from "../pages/public/Directory/Directory.jsx";
import UserDirectoryProfile from "../pages/public/UserDirectoryProfile/UserDirectoryProfile.jsx";
import BarRegistry from "../pages/public/BarRegistry/BarRegistry.jsx";
import Committee from "../pages/public/Committee/Committee.jsx";
import Resources from "../pages/public/Resources/Resources.jsx";
import Gallery from "../pages/public/Gallery/Gallery.jsx";
import Events from "../pages/public/Events/Events.jsx";
import Contact from "../pages/public/Contact/Contact.jsx";

// Standalone Admin Auth page
import AdminLogin from "../pages/auth/AdminLogin/AdminLogin.jsx";

// Lazy-loaded User & Admin interfaces for bundle splitting
const UserLayout = lazy(() => import("../layouts/UserLayout/UserLayout.jsx"));
const UserDashboard = lazy(() => import("../pages/user/UserDashboard.jsx"));
const UserProfile = lazy(() => import("../pages/user/UserProfile.jsx"));
const UserMembership = lazy(() => import("../pages/user/Membership/UserMembership.jsx"));
const UserDocuments = lazy(() => import("../pages/user/UserDocuments.jsx"));
const UserNotifications = lazy(() => import("../pages/user/UserNotifications.jsx"));

const AdminLayout = lazy(() => import("../layouts/AdminLayout/AdminLayout.jsx"));
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboard.jsx"));
const AdminApplications = lazy(() => import("../pages/admin/AdminApplications.jsx"));
const AdminUsers = lazy(() => import("../pages/admin/AdminUsers.jsx"));
const AdminMemberships = lazy(() => import("../pages/admin/Membership/AdminMemberships.jsx"));
const AdminMembershipDetail = lazy(() => import("../pages/admin/Membership/AdminMembershipDetail.jsx"));
const PaymentDashboard = lazy(() => import("../features/payments/pages/PaymentDashboard.jsx"));
const PaymentDetails = lazy(() => import("../features/payments/components/PaymentDetails.jsx"));
const AdminCommittee = lazy(() => import("../pages/admin/AdminCommittee.jsx"));
const AdminDirectory = lazy(() => import("../pages/admin/AdminDirectory.jsx"));
const AdminGallery = lazy(() => import("../pages/admin/AdminGallery.jsx"));
const AdminEvents = lazy(() => import("../pages/admin/AdminEvents.jsx"));
const AdminEnquiries = lazy(() => import("../pages/admin/AdminEnquiries.jsx"));
const AdminSettings = lazy(() => import("../pages/admin/AdminSettings.jsx"));
const AdminAuditLogs = lazy(() => import("../pages/admin/AdminAuditLogs.jsx"));

const DEFAULT_BACKGROUND_LOCATION = { pathname: PATHS.HOME, search: "", hash: "" };

const AppRoutes = () => {
  const location = useLocation();
  const isAuthPopupRoute = AUTH_POPUP_PATHS.includes(location.pathname);
  const backgroundLocation = location.state?.backgroundLocation;
  const mainRoutesLocation = isAuthPopupRoute
    ? backgroundLocation || DEFAULT_BACKGROUND_LOCATION
    : location;

  return (
    <Suspense fallback={<Loader fullPage label="Loading module..." />}>
      <Routes location={mainRoutesLocation}>
        {/* Public Website Routes */}
        <Route element={<MainLayout />}>
          <Route path={PATHS.HOME} element={<Home />} />
          <Route path={PATHS.ABOUT} element={<About />} />
          <Route path={PATHS.NEWS} element={<News />} />
          <Route path={PATHS.NOTICES} element={<Notices />} />
          <Route path={PATHS.DIRECTORY} element={<Directory />} />
          <Route path={PATHS.USER_PUBLIC_PROFILE} element={<UserDirectoryProfile />} />
          <Route path={PATHS.CLERKS} element={<BarRegistry section="clerks" />} />
          <Route path={PATHS.INTERNS} element={<BarRegistry section="interns" />} />
          <Route path={PATHS.COMMITTEE} element={<Committee />} />
          <Route path={PATHS.RESOURCES} element={<Resources />} />
          <Route path={PATHS.GALLERY} element={<Gallery />} />
          <Route path={PATHS.EVENTS} element={<Events />} />
          <Route path={PATHS.CONTACT} element={<Contact />} />
        </Route>

        {/* Dedicated Admin Auth Route */}
        <Route element={<RedirectIfAuthenticated adminOnly />}>
          <Route path={PATHS.ADMIN_LOGIN} element={<AdminLogin />} />
        </Route>

        {/* Authenticated User Dashboard Routes */}
        <Route element={<RequireAuth redirectTo={PATHS.LOGIN} />}>
          <Route element={<UserLayout />}>
            <Route path={PATHS.USER_DASHBOARD} element={<UserDashboard />} />
            <Route path={PATHS.USER_PROFILE} element={<UserProfile />} />
            <Route path={PATHS.USER_MEMBERSHIP} element={<UserMembership />} />
            <Route path={PATHS.USER_DOCUMENTS} element={<UserDocuments />} />
            <Route path={PATHS.USER_NOTIFICATIONS} element={<UserNotifications />} />
          </Route>
        </Route>

        {/* Authenticated RBAC Admin Dashboard Routes */}
        <Route element={<RequireRole allowedRoles={ADMIN_ROLES} redirectTo={PATHS.USER_DASHBOARD} />}>
          <Route element={<AdminLayout />}>
            <Route path={PATHS.ADMIN_DASHBOARD} element={<AdminDashboard />} />
            <Route path={PATHS.ADMIN_APPLICATIONS} element={<AdminApplications />} />
            <Route path={PATHS.ADMIN_USERS} element={<AdminUsers />} />
            <Route path={PATHS.ADMIN_MEMBERSHIPS} element={<AdminMemberships />} />
            <Route path={PATHS.ADMIN_MEMBERSHIP_USER_DETAIL} element={<AdminMembershipDetail />} />
            <Route path={PATHS.ADMIN_PAYMENTS} element={<PaymentDashboard />} />
            <Route path={PATHS.ADMIN_PAYMENT_DETAIL} element={<PaymentDetails />} />
            <Route path={PATHS.ADMIN_COMMITTEE} element={<AdminCommittee />} />
            <Route path={PATHS.ADMIN_DIRECTORY} element={<AdminDirectory />} />
            <Route path={PATHS.ADMIN_GALLERY} element={<AdminGallery />} />
            <Route path={PATHS.ADMIN_EVENTS} element={<AdminEvents />} />
            <Route path={PATHS.ADMIN_ENQUIRIES} element={<AdminEnquiries />} />
            <Route path={PATHS.ADMIN_SETTINGS} element={<AdminSettings />} />
            <Route path={PATHS.ADMIN_AUDIT_LOGS} element={<AdminAuditLogs />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to={PATHS.HOME} replace />} />
      </Routes>

      {/* URL-driven Authentication Popup Overlay */}
      {isAuthPopupRoute && (
        <Routes>
          <Route element={<RedirectIfAuthenticated silentInitializing />}>
            <Route path={PATHS.LOGIN} element={<AuthModal mode="login" />} />
            <Route path={PATHS.SIGNUP} element={<AuthModal mode="signup" />} />
            <Route path={PATHS.FORGOT_PASSWORD} element={<AuthModal mode="forgot" />} />
          </Route>
        </Routes>
      )}
    </Suspense>
  );
};

export default AppRoutes;
