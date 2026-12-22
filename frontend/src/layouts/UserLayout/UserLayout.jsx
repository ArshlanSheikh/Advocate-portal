import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { PATHS } from "../../constants/paths.js";
import { ROLE_LABELS, ROLE_DASHBOARD_CONFIG } from "../../constants/roles.js";
import styles from "../DashboardLayout.module.css";

const UserLayout = () => {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate(PATHS.LOGIN);
  };

  const linkClass = ({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemActive : ""}`;

  const portalMeta = ROLE_DASHBOARD_CONFIG[user?.role];

  return (
    <div className={styles.shell}>
      {open && <div className={styles.drawerMask} onClick={() => setOpen(false)} />}
      <aside className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""}`}>
        <div className={styles.brandBox}>
          <span>{portalMeta?.portalLabel || "User Portal"}</span>
          <strong>District Bar Association</strong>
        </div>

        <nav className={styles.navList} onClick={() => setOpen(false)}>
          <NavLink to={PATHS.USER_DASHBOARD} className={linkClass}>Dashboard Overview</NavLink>
          <NavLink to={PATHS.USER_PROFILE} className={linkClass}>My Profile</NavLink>
          <NavLink to={PATHS.USER_MEMBERSHIP} className={linkClass}>My Membership</NavLink>
          <NavLink to={PATHS.USER_PAYMENTS} className={linkClass}>Payments &amp; Receipts</NavLink>
          <NavLink to={PATHS.USER_DOCUMENTS} className={linkClass}>My Documents</NavLink>
          <NavLink to={PATHS.USER_NOTIFICATIONS} className={linkClass}>Notifications</NavLink>
        </nav>

        <div className={styles.sidebarFoot}>
          <Link to={PATHS.HOME} className="btn btn-sm btn-outline-light">Public Website &#8599;</Link>
          <button type="button" className="btn btn-sm btn-gold" onClick={handleLogout}>Sign Out</button>
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" className={styles.menuToggle} onClick={() => setOpen(true)} aria-label="Menu">
              &#9776;
            </button>
            <strong style={{ color: "var(--navy)" }}>User Workspace</strong>
          </div>
          <div className={styles.userMeta}>
            <span>{user?.fullName}</span>
            <span className="status-pill status-pill--success">
              {ROLE_LABELS[user?.role] || user?.role || "User"}
            </span>
          </div>
        </header>

        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default UserLayout;
