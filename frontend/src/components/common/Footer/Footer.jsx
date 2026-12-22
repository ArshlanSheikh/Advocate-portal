import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "./Footer.module.css";

const Footer = ({ settings }) => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const associationName = settings?.associationName || "District Bar Association";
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
                <strong style={{ color: "#fff", fontFamily: "var(--font-serif)" }}>{associationName}</strong>
                <small style={{ display: "block", color: "#bdc9d4", fontSize: 11 }}>{motto}</small>
              </div>
            </div>
            <p style={{ maxWidth: 270, marginTop: 12 }}>
              A professional community committed to supporting advocates and upholding the values of the legal profession.
            </p>
          </div>

          <div>
            <h3>Explore</h3>
            <div className={styles.footerLinks}>
              <Link to={PATHS.ABOUT}>About association</Link>
              <Link to={PATHS.COMMITTEE}>Governing committee</Link>
              <Link to={PATHS.DIRECTORY}>User directory</Link>
              <Link to={PATHS.GALLERY}>Photo gallery</Link>
            </div>
          </div>

          <div>
            <h3>User Portal</h3>
            <div className={styles.footerLinks}>
              {!isAuthenticated && (
                <a
                  href={PATHS.LOGIN}
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal("login");
                  }}
                >
                  User sign in
                </a>
              )}
              <Link to={PATHS.MEMBERSHIP_INFO}>Membership &amp; fees</Link>
              <Link to={PATHS.RESOURCES}>Legal resources</Link>
              <Link to={PATHS.NOTICES}>Notices &amp; circulars</Link>
            </div>
          </div>

          <div>
            <h3>Information</h3>
            <div className={styles.footerLinks}>
              <Link to={PATHS.CONTACT}>Contact us</Link>
              <Link to={PATHS.EVENTS}>Events &amp; activities</Link>
              <Link to={PATHS.ADMIN_LOGIN}>Admin portal</Link>
            </div>
          </div>
        </div>

        <div className={styles.copyright}>
          <span>&copy; {new Date().getFullYear()} {associationName}. All rights reserved.</span>
          <span>Bar Association Management System</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
