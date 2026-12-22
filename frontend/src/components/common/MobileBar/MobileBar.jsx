import { NavLink } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { getDashboardPathForRole } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "./MobileBar.module.css";

const MobileBar = () => {
  const { isAuthenticated, initializing, user, openAuthModal } = useAuth();
  const dashboardPath = getDashboardPathForRole(user?.role);

  const linkClass = ({ isActive }) =>
    `${styles.tab} ${isActive ? styles.tabActive : ""}`;
  const iconProps = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  return (
    <nav className={styles.mobilebar} aria-label="Mobile Bottom Navigation">
      <NavLink to={PATHS.HOME} end className={linkClass}>
        <svg {...iconProps}>
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
        <span>Home</span>
      </NavLink>

      <NavLink to={PATHS.NEWS} className={linkClass}>
        <svg {...iconProps}>
          <path d="M4 5h16v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5z" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </svg>
        <span>News</span>
      </NavLink>

      <NavLink to={PATHS.NOTICES} className={linkClass}>
        <svg {...iconProps}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span>Notices</span>
      </NavLink>

      <NavLink to={PATHS.DIRECTORY} className={linkClass}>
        <svg {...iconProps}>
          <path d="M12 3v18M5 7h14M7 21h10M5 7l-2.5 6h5L5 7zM19 7l-2.5 6h5L19 7z" />
        </svg>
        <span>Bar</span>
      </NavLink>

      {!initializing && (
        isAuthenticated ? (
          <NavLink to={dashboardPath} className={linkClass}>
            <svg {...iconProps}>
              <rect x="3" y="3" width="7" height="9" rx="1" />
              <rect x="14" y="3" width="7" height="5" rx="1" />
              <rect x="14" y="12" width="7" height="9" rx="1" />
              <rect x="3" y="16" width="7" height="5" rx="1" />
            </svg>
            <span>Dashboard</span>
          </NavLink>
        ) : (
          <button
            type="button"
            className={styles.tab}
            aria-label="Account login or signup"
            onClick={() => openAuthModal("login")}
          >
            <svg {...iconProps}>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Account</span>
          </button>
        )
      )}
    </nav>
  );
};

export default MobileBar;
