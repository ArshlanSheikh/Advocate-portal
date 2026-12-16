import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth.js";
import { PATHS } from "../../../constants/paths.js";
import { ADMIN_ROLES } from "../../../constants/roles.js";
import styles from "./Header.module.css";

const Header = ({ settings }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();

  const associationName = settings?.associationName || "District Bar Association";
  const motto = settings?.motto || "Justice · Service · Dignity";
  const phone = settings?.phone || "+91-755-248-9100";

  const dashboardPath =
    user && ADMIN_ROLES.includes(user.role) ? PATHS.ADMIN_DASHBOARD : PATHS.MEMBER_DASHBOARD;

  const navClass = ({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`;

  return (
    <>
      <div className={styles.topline}>
        <div className={`wrap ${styles.toplineInner}`}>
          <span>Official website of the {associationName}</span>
          <span className={styles.toplineRight}>
            Helpdesk: {phone} &nbsp;|&nbsp; <Link to={PATHS.CONTACT}>Contact office</Link>
          </span>
        </div>
      </div>

      <header className={styles.header}>
        <div className={`wrap ${styles.headerGrid}`}>
          <button
            type="button"
            className={styles.hamburgerTrigger}
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <nav className={styles.navLeft} aria-label="Primary Navigation Left">
            <NavLink to={PATHS.HOME} end className={navClass}>Home</NavLink>
            <NavLink to={PATHS.ABOUT} className={navClass}>About</NavLink>
            <NavLink to={PATHS.DIRECTORY} className={navClass}>Members</NavLink>
          </nav>

          <Link to={PATHS.HOME} className={styles.brandCentered} aria-label={`${associationName} Home`}>
            <span className={styles.brandCrest} aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v18M5 7h14M7 21h10M5 7l-2.5 6h5L5 7zM19 7l-2.5 6h5L19 7z" />
              </svg>
            </span>
            <strong>{associationName}</strong>
            <small>{motto}</small>
          </Link>

          <div className={styles.navRightZone}>
            <nav className={styles.navRight} aria-label="Primary Navigation Right">
              <NavLink to={PATHS.COMMITTEE} className={navClass}>Committee</NavLink>
              <NavLink to={PATHS.GALLERY} className={navClass}>Gallery</NavLink>
              <NavLink to={PATHS.CONTACT} className={navClass}>Contact</NavLink>
            </nav>

            <div className={styles.headerIcons}>
              {isAuthenticated ? (
                <Link
                  to={dashboardPath}
                  className={styles.iconAction}
                  data-tooltip={`Dashboard (${user.fullName.split(" ")[0]})`}
                  aria-label="Open Dashboard"
                >
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                </Link>
              ) : (
                <>
                  <Link
                    to={PATHS.LOGIN}
                    className={styles.iconAction}
                    data-tooltip="Member Login"
                    aria-label="Member Login"
                  >
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                      <polyline points="10 17 15 12 10 7" />
                      <line x1="15" y1="12" x2="3" y2="12" />
                    </svg>
                  </Link>
                  <Link
                    to={PATHS.SIGNUP}
                    className={styles.iconAction}
                    data-tooltip="Membership Registration"
                    aria-label="Membership Registration"
                  >
                    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="8.5" cy="7" r="4" />
                      <line x1="20" y1="8" x2="20" y2="14" />
                      <line x1="23" y1="11" x2="17" y2="11" />
                    </svg>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div className={styles.drawerMask} onClick={() => setDrawerOpen(false)} />
          <aside className={styles.mobileDrawer} aria-label="Mobile Navigation">
            <div className={styles.drawerHead}>
              <strong style={{ fontFamily: "var(--font-serif)" }}>{associationName}</strong>
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
              >
                &times;
              </button>
            </div>
            <ul className={styles.drawerNav} onClick={() => setDrawerOpen(false)}>
              <li><Link to={PATHS.HOME}>Home <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.NOTICES}>Notices &amp; Circulars <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.RESOURCES}>Official Resources <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.ABOUT}>About Association <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.COMMITTEE}>Governing Committee <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.DIRECTORY}>Advocate Directory <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.MEMBERSHIP_INFO}>Membership &amp; Fees <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.GALLERY}>Photo Gallery <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.EVENTS}>Events &amp; Activities <span>&rarr;</span></Link></li>
              <li><Link to={PATHS.CONTACT}>Contact <span>&rarr;</span></Link></li>
            </ul>
            <div className={styles.drawerFoot} onClick={() => setDrawerOpen(false)}>
              {isAuthenticated ? (
                <Link to={dashboardPath} className="btn btn-primary">Go to Dashboard</Link>
              ) : (
                <>
                  <Link to={PATHS.SIGNUP} className="btn btn-primary">Membership Registration</Link>
                  <Link to={PATHS.LOGIN} className="btn btn-outline">Member Login</Link>
                </>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
};

export default Header;
