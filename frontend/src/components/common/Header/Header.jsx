import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth.js";
import { PATHS } from "../../../constants/paths.js";
import {
  ADMIN_ROLES,
  ROLE_LABELS,
  getDashboardPathForRole,
} from "../../../constants/roles.js";
import styles from "./Header.module.css";
import {
  House,
  Info,
  Newspaper,
  Bell,
  Landmark,
  BookOpen,
  Images,
  CalendarDays,
  Phone,
  ChevronRight,
  ChevronDown,
} from "lucide-react";

const BAR_DROPDOWN_LINKS = [
  { to: PATHS.DIRECTORY, label: "Advocates" },
  { to: PATHS.CLERKS, label: "Clerks" },
  { to: PATHS.INTERNS, label: "Interns" },
  { to: PATHS.COMMITTEE, label: "Governing Committee" },
];

const Header = ({ settings }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [barMenuOpen, setBarMenuOpen] = useState(false);
  const [mobileBarExpanded, setMobileBarExpanded] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const { isAuthenticated, initializing, user, logout, openAuthModal } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const barDropdownRef = useRef(null);
  const userMenuRef = useRef(null);

  const associationName =
    settings?.associationName || "District Bar Association";
  const phone = settings?.phone || "+91-755-248-9100";

  const isAdmin = Boolean(user && ADMIN_ROLES.includes(user.role));
  const dashboardPath = getDashboardPathForRole(user?.role);
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";

  const isBarSubRouteActive = BAR_DROPDOWN_LINKS.some((item) =>
    location.pathname.startsWith(item.to),
  );

  useEffect(() => {
    setBarMenuOpen(false);
    setUserMenuOpen(false);
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocMouseDown = (e) => {
      if (
        barDropdownRef.current &&
        !barDropdownRef.current.contains(e.target)
      ) {
        setBarMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setBarMenuOpen(false);
        setUserMenuOpen(false);
        setDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const navClass = ({ isActive }) =>
    `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`;

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setDrawerOpen(false);
    await logout();
    navigate(PATHS.HOME);
  };

  return (
    <>
      <div className={styles.topline}>
        <div className={styles.toplineInner}>
          <span className={styles.toplineText}>
            <img
              src="/images/Emblem_of_India.svg"
              alt="National Emblem of India"
              className={styles.ashokaIcon}
            />
            Official website of the {associationName}
          </span>
          {/* <span className={styles.toplineRight}>
            Helpdesk: {phone} &nbsp;|&nbsp;{" "}
            <Link to={PATHS.CONTACT}>Contact office</Link>
          </span> */}
        </div>
      </div>

      <header className={styles.header}>
        <div className={styles.headerGrid}>
          <button
            type="button"
            className={styles.hamburgerTrigger}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
          >
            <svg
              width="32"
              height="25"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Left side links */}
          <nav className={styles.navLeft} aria-label="Primary Navigation Left">
            <NavLink to={PATHS.HOME} end className={navClass}>
              Home
            </NavLink>
            <NavLink to={PATHS.ABOUT} className={navClass}>
              About
            </NavLink>
            <NavLink to={PATHS.NEWS} className={navClass}>
              News
            </NavLink>
            <NavLink to={PATHS.NOTICES} className={navClass}>
              Notices
            </NavLink>
            <div className={styles.dropdownWrap} ref={barDropdownRef}>
              <button
                type="button"
                className={`${styles.navLink} ${isBarSubRouteActive ? styles.navLinkActive : ""}`}
                aria-haspopup="menu"
                aria-expanded={barMenuOpen}
                onClick={() => {
                  setBarMenuOpen((o) => !o);
                  setUserMenuOpen(false);
                }}
              >
                <span>Bar Association</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`${styles.chevron} ${barMenuOpen ? styles.chevronOpen : ""}`}
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {barMenuOpen && (
                <div
                  className={styles.dropdownMenu}
                  role="menu"
                  aria-label="Bar Association sections"
                >
                  {BAR_DROPDOWN_LINKS.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      className={({ isActive }) =>
                        `${styles.dropdownItem} ${isActive ? styles.dropdownItemActive : ""}`
                      }
                      onClick={() => setBarMenuOpen(false)}
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true">&rarr;</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Centered Logo + Association Name */}
          <Link
            to={PATHS.HOME}
            className={styles.brandCentered}
            aria-label={`${associationName} Home`}
          >
            <span className={styles.brandCrest} aria-hidden="true">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3v18M5 7h14M7 21h10M5 7l-2.5 6h5L5 7zM19 7l-2.5 6h5L19 7z" />
              </svg>
            </span>
            <strong>{associationName}</strong>
          </Link>

          {/* Right side links + Single Auth Icon (logged out) or Dashboard (logged in) */}
          <div className={styles.navRightZone}>
            <nav
              className={styles.navRight}
              aria-label="Primary Navigation Right"
            >
              <NavLink to={PATHS.COMMITTEE} className={navClass}>
                Committee
              </NavLink>
              <NavLink to={PATHS.GALLERY} className={navClass}>
                Gallery
              </NavLink>
              <NavLink to={PATHS.CONTACT} className={navClass}>
                Contact
              </NavLink>

              <div className={styles.headerIcons} ref={userMenuRef}>
                {initializing ? (
                  <span
                    className={styles.authPlaceholder}
                    aria-label="Checking session"
                  />
                ) : isAuthenticated ? (
                  <div className={styles.authActions}>
                    <Link to={dashboardPath} className={styles.dashboardNavBtn}>
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      className={`${styles.userAction} ${userMenuOpen ? styles.userActionOpen : ""}`}
                      aria-label="User account menu"
                      aria-haspopup="menu"
                      aria-expanded={userMenuOpen}
                      onClick={() => {
                        setBarMenuOpen(false);
                        setUserMenuOpen((o) => !o);
                      }}
                    >
                      <svg
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span className={styles.authDot} aria-hidden="true" />
                    </button>

                    {userMenuOpen && (
                      <div
                        className={styles.userMenu}
                        role="menu"
                        aria-label="Signed In Menu"
                      >
                        <div className={styles.userMenuHead}>
                          <strong>{user?.fullName || "User Account"}</strong>
                          <span>{roleLabel}</span>
                        </div>
                        <Link
                          to={dashboardPath}
                          className={styles.userMenuLink}
                          role="menuitem"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <span>Open Dashboard</span>
                          <span aria-hidden="true">&rarr;</span>
                        </Link>
                        {!isAdmin && (
                          <Link
                            to={PATHS.USER_PROFILE}
                            className={styles.userMenuLink}
                            role="menuitem"
                            onClick={() => setUserMenuOpen(false)}
                          >
                            <span>My Profile</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          className={`${styles.userMenuLink} ${styles.userMenuDanger}`}
                          role="menuitem"
                          onClick={handleLogout}
                        >
                          <span>Sign Out</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    className={styles.userAction}
                    aria-label="Login or Signup"
                    title="Login / Signup"
                    onClick={() => {
                      setBarMenuOpen(false);
                      openAuthModal("login");
                    }}
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  </button>
                )}
              </div>
            </nav>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div
            className={styles.drawerMask}
            onClick={() => setDrawerOpen(false)}
          />
          <aside className={styles.mobileDrawer} aria-label="Mobile Navigation">
            <div className={styles.drawerHead}>
              <strong style={{ fontFamily: "var(--font-serif)" }}>
                {associationName}
              </strong>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
              >
                &times;
              </button>
            </div>
            <ul className={styles.drawerNav}>
              <li>
                <Link
                  to={PATHS.HOME}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <House /> Home
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.ABOUT}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Info /> About
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.NEWS}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Newspaper /> News
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.NOTICES}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Bell /> Notices
                  </span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className={styles.drawerAccordionBtn}
                  onClick={() => setMobileBarExpanded((v) => !v)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Landmark /> Bar Association
                  </span>
                  <ChevronDown
                    size={18}
                    className={`${styles.chevron} ${
                      mobileBarExpanded ? styles.chevronOpen : ""
                    }`}
                  />
                </button>
                {mobileBarExpanded && (
                  <ul
                    className={styles.drawerSubList}
                    onClick={() => setDrawerOpen(false)}
                  >
                    {BAR_DROPDOWN_LINKS.map((item) => (
                      <li key={item.to}>
                        <Link to={item.to}>
                          {" "}
                          <ChevronRight />
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
              <li>
                <Link
                  to={PATHS.RESOURCES}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <BookOpen /> Official Resources
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.GALLERY}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Images /> Photo Gallery
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.EVENTS}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <CalendarDays /> Events &amp; Activities
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  to={PATHS.CONTACT}
                  className={styles.drawerNavLink}
                  onClick={() => setDrawerOpen(false)}
                >
                  <span className={styles.drawerLinkContent}>
                    <Phone /> Contact
                  </span>
                </Link>
              </li>
            </ul>
            <div className={styles.drawerFoot}>
              {initializing ? (
                <span style={{ fontSize: 13, color: "var(--muted)" }}>
                  Checking account session...
                </span>
              ) : isAuthenticated ? (
                <>
                  <div className={styles.drawerUserSummary}>
                    <strong>{user?.fullName || "Signed In User"}</strong>
                    <span>{roleLabel}</span>
                  </div>
                  <Link
                    to={dashboardPath}
                    className="btn btn-primary"
                    onClick={() => setDrawerOpen(false)}
                  >
                    Dashboard
                  </Link>
                  {!isAdmin && (
                    <Link
                      to={PATHS.USER_PROFILE}
                      className="btn btn-outline"
                      onClick={() => setDrawerOpen(false)}
                    >
                      My Profile
                    </Link>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setDrawerOpen(false);
                    openAuthModal("login");
                  }}
                >
                  Login / Signup
                </button>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
};

export default Header;
