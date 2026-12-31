import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "./Footer.module.css";
import {
  Info,
  Users,
  Contact,
  Images,
  LogIn,
  BookOpen,
  Bell,
  Phone,
  CalendarDays,
  ShieldCheck,
  Compass, UserRound,
} from "lucide-react";

const Footer = ({ settings }) => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const associationName =
    settings?.associationName || "District Bar Association";
  const motto = settings?.motto || "Justice · Service · Dignity";

  return (
    <footer className={styles.footer}>
      <div className="wrap">
        <div className={styles.footerGrid}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  border: "1px solid var(--gold)",
                  display: "grid",
                  placeItems: "center",
                  color: "var(--gold)",
                }}
              >
                &#9878;
              </span>
              <div>
                <strong
                  style={{ color: "#fff", fontFamily: "var(--font-serif)" }}
                >
                  {associationName}
                </strong>
                <small
                  style={{ display: "block", color: "#bdc9d4", fontSize: 11 }}
                >
                  {motto}
                </small>
              </div>
            </div>
            <p style={{ maxWidth: "100%", marginTop: 12 }}>
              A professional community committed to supporting advocates and
              upholding the values of the legal profession.
            </p>
          </div>

          <div>
            <h3><Compass /> Explore</h3>
            <div className={styles.footerLinks}>
              <Link to={PATHS.ABOUT}>
                <Info /> About association
              </Link>
              <Link to={PATHS.COMMITTEE}>
                <Users /> Governing committee
              </Link>
              <Link to={PATHS.DIRECTORY}>
                <Contact /> User directory
              </Link>
              <Link to={PATHS.GALLERY}>
                <Images /> Photo gallery
              </Link>
            </div>
          </div>

          <div>
            <h3><UserRound /> User Portal</h3>
            <div className={styles.footerLinks}>
              {!isAuthenticated && (
                <a
                  href={PATHS.LOGIN}
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal("login");
                  }}
                >
                  <LogIn /> User sign in
                </a>
              )}
              <Link to={PATHS.RESOURCES}><BookOpen /> Legal resources</Link>
              <Link to={PATHS.NOTICES}><Bell /> Notices &amp; circulars</Link>
            </div>
          </div>

          <div>
            <h3><Info /> Information</h3>
            <div className={styles.footerLinks}>
              <Link to={PATHS.CONTACT}><Phone /> Contact us</Link>
              <Link to={PATHS.EVENTS}><CalendarDays /> Events &amp; activities</Link>
              <Link to={PATHS.ADMIN_LOGIN}><ShieldCheck /> Admin portal</Link>
            </div>
          </div>
        </div>

        <div className={styles.copyright}>
          <span>
            &copy; {new Date().getFullYear()} {associationName}. All rights
            reserved.
          </span>
          <span>Bar Association Management System</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
