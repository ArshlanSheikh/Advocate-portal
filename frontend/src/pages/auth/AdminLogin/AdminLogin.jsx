import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";

const AdminLogin = ({ onClose, onSwitch }) => {
  const { adminLogin } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await adminLogin(form);
      navigate(PATHS.ADMIN_DASHBOARD, { replace: true });
    } catch (err) {
      setError(err.message || "Administrative access denied.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.adminAuthPage}>
      <div className={styles.authCard}>
        <span className="kicker">Authorized Administration Console</span>
       <h1 id="auth-modal-title">Bar Secretariat Admin Login</h1>
        <p className={styles.subtitle}>
          Restricted to Super Admins, Administrators, and Authorized Committee
          Staff. All actions are audited.
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {error && <div className={styles.errorBox}>{error}</div>}
          <div className={styles.fieldGroup}>
            <label htmlFor="admin-email">Administrative Email</label>
            <input
              id="admin-email"
              className="field"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) =>
                setForm((p) => ({ ...p, email: e.target.value }))
              }
            />
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              className="field"
              type="password"
              required
              autoComplete="current-password"
              value={form.password}
              onChange={(e) =>
                setForm((p) => ({ ...p, password: e.target.value }))
              }
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? "Verifying Credentials..." : "Access Admin Dashboard"}
          </button>
        </form>

        <div className={styles.linksRow}>
          <Link to={PATHS.HOME} onClick={onClose}>
            ← Public Website
          </Link>

          {onSwitch ? (
            <a
              href={PATHS.LOGIN}
              onClick={(e) => {
                e.preventDefault();
                onSwitch("member");
              }}
            >
              Member Sign In
            </a>
          ) : (
            <Link to={PATHS.LOGIN}>Member Sign In</Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
