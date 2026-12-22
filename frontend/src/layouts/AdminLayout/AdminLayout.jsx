import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { PATHS } from "../../constants/paths.js";
import { hasPermission } from "../../constants/roles.js";
import styles from "../DashboardLayout.module.css";

const AdminLayout = () => {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate(PATHS.ADMIN_LOGIN);
  };

  const linkClass = ({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`;

  const links = [
    { to: PATHS.ADMIN_DASHBOARD, label: "Overview", perm: "admin:overview" },
    { to: PATHS.ADMIN_APPLICATIONS, label: "Applications", perm: ["user:read_all", "membership:read_all"] },
    { to: PATHS.ADMIN_USERS, label: "Users", perm: "user:read_all" },
    { to: PATHS.ADMIN_MEMBERSHIPS, label: "Categories & Fees", perm: "membership:manage_categories" },
    { to: PATHS.ADMIN_PAYMENTS, label: "Payments", perm: "payment:read_all" },
    { to: PATHS.ADMIN_COMMITTEE, label: "Committee CMS", perm: "committee:manage" },
    { to: PATHS.ADMIN_DIRECTORY, label: "Directory Moderation", perm: "profile:read_all" },
    { to: PATHS.ADMIN_GALLERY, label: "Gallery CMS", perm: "gallery:manage" },
    { to: PATHS.ADMIN_EVENTS, label: "Events CMS", perm: "event:manage" },
    { to: PATHS.ADMIN_ENQUIRIES, label: "Contact Enquiries", perm: "contact:manage" },
    { to: PATHS.ADMIN_SETTINGS, label: "Site Settings", perm: "settings:manage" },
    { to: PATHS.ADMIN_AUDIT_LOGS, label: "Audit Logs", perm: "audit:read" },
  ];

  return (
    <div className={styles.shell}>
      {open && <div className={styles.drawerMask} onClick={() => setOpen(false)} />}
      <aside className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""}`}>
        <div className={styles.brandBox}>
          <span>Admin Console</span>
          <strong>Bar Registry CMS</strong>
        </div>

        <nav className={styles.navList} onClick={() => setOpen(false)}>
          {links
            .filter((item) => hasPermission(user, item.perm))
            .map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
        </nav>

        <div className={styles.sidebarFoot}>
          <Link to={PATHS.HOME} className="btn btn-sm btn-outline-light">View Public Site &#8599;</Link>
          <button type="button" className="btn btn-sm btn-gold" onClick={handleLogout}>Sign Out</button>
        </div>
      </aside>

      <div className={styles.mainArea}>
        {/* <header className={styles.topbar}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" className={styles.menuToggle} onClick={() => setOpen(true)} aria-label="Menu">
              &#9776;
            </button>
            <strong style={{ color: "var(--navy)" }}>Bar Administration</strong>
          </div>
          <div className={styles.userMeta}>
            <span>{user?.fullName}</span>
            <span className="status-pill status-pill--warning">{user?.role?.replace("_", " ")}</span>
          </div>
        </header> */}




<header className={styles.topbar}>
  <div className={styles.headerBrand}>
    <button
      type="button"
      className={styles.menuToggle}
      onClick={() => setOpen(true)}
      aria-label="Menu"
    >
      &#9776;
    </button>

    <div className={styles.brandInfo}>
      <strong>Bar Registry</strong>
      <span>Administration Portal</span>
    </div>
  </div>

  <div className={styles.userMeta}>
    <div className={styles.userAvatar}>
      <span>
        {user?.fullName?.charAt(0)?.toUpperCase() || "A"}
      </span>
    </div>

    <div className={styles.userDetails}>
      <strong>{user?.fullName}</strong>
      <span>{user?.role?.replace("_", " ")}</span>
    </div>
  </div>
</header>







        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
