import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PATHS } from "../constants/paths.js";
import { ADMIN_ROLES } from "../constants/roles.js";
import Loader from "../components/common/Loader/Loader.jsx";
import { RequireAuth, RequireRole } from "../components/auth/RouteGuards.jsx";
import MainLayout from "../layouts/MainLayout/MainLayout.jsx";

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
import MembershipInfo from "../pages/public/MembershipInfo/MembershipInfo.jsx";
import Contact from "../pages/public/Contact/Contact.jsx";

// Auth pages
import Login from "../pages/auth/Login/Login.jsx";
import Signup from "../pages/auth/Signup/Signup.jsx";
import ForgotPassword from "../pages/auth/ForgotPassword/ForgotPassword.jsx";
import ResetPassword from "../pages/auth/ResetPassword/ResetPassword.jsx";
import AdminLogin from "../pages/auth/AdminLogin/AdminLogin.jsx";

// Lazy-loaded User & Admin interfaces for bundle splitting
const UserLayout = lazy(() => import("../layouts/UserLayout/UserLayout.jsx"));
const UserDashboard = lazy(() => import("../pages/user/UserDashboard.jsx"));
const UserProfile = lazy(() => import("../pages/user/UserProfile.jsx"));
const UserMembership = lazy(() => import("../pages/user/UserMembership.jsx"));
const UserPayments = lazy(() => import("../pages/user/UserPayments.jsx"));
const UserDocuments = lazy(() => import("../pages/user/UserDocuments.jsx"));
const UserNotifications = lazy(() => import("../pages/user/UserNotifications.jsx"));

const AdminLayout = lazy(() => import("../layouts/AdminLayout/AdminLayout.jsx"));
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboard.jsx"));
const AdminApplications = lazy(() => import("../pages/admin/AdminApplications.jsx"));
const AdminUsers = lazy(() => import("../pages/admin/AdminUsers.jsx"));
const AdminMemberships = lazy(() => import("../pages/admin/AdminMemberships.jsx"));
const AdminPayments = lazy(() => import("../pages/admin/AdminPayments.jsx"));
const AdminCommittee = lazy(() => import("../pages/admin/AdminCommittee.jsx"));
const AdminDirectory = lazy(() => import("../pages/admin/AdminDirectory.jsx"));
const AdminGallery = lazy(() => import("../pages/admin/AdminGallery.jsx"));
const AdminEvents = lazy(() => import("../pages/admin/AdminEvents.jsx"));
const AdminEnquiries = lazy(() => import("../pages/admin/AdminEnquiries.jsx"));
const AdminSettings = lazy(() => import("../pages/admin/AdminSettings.jsx"));
const AdminAuditLogs = lazy(() => import("../pages/admin/AdminAuditLogs.jsx"));

const AppRoutes = () => (
  <Suspense fallback={<Loader fullPage label="Loading module..." />}>
    <Routes>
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
        <Route path={PATHS.MEMBERSHIP_INFO} element={<MembershipInfo />} />
        <Route path={PATHS.CONTACT} element={<Contact />} />
        <Route path={PATHS.LOGIN} element={<Login />} />
        <Route path={PATHS.SIGNUP} element={<Signup />} />
        <Route path={PATHS.FORGOT_PASSWORD} element={<ForgotPassword />} />
        <Route path={PATHS.RESET_PASSWORD} element={<ResetPassword />} />
      </Route>

      {/* Dedicated Admin Auth Route */}
      <Route path={PATHS.ADMIN_LOGIN} element={<AdminLogin />} />

      {/* Authenticated User Dashboard Routes */}
      <Route element={<RequireAuth redirectTo={PATHS.LOGIN} />}>
        <Route element={<UserLayout />}>
          <Route path={PATHS.USER_DASHBOARD} element={<UserDashboard />} />
          <Route path={PATHS.USER_PROFILE} element={<UserProfile />} />
          <Route path={PATHS.USER_MEMBERSHIP} element={<UserMembership />} />
          <Route path={PATHS.USER_PAYMENTS} element={<UserPayments />} />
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
          <Route path={PATHS.ADMIN_PAYMENTS} element={<AdminPayments />} />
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
  </Suspense>
);

export default AppRoutes;
