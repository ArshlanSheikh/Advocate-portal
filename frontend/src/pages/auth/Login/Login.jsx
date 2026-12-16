import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ADMIN_ROLES } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname;

  const [form, setForm] = useState({ email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const user = await login(form);
      if (from) {
        navigate(from, { replace: true });
      } else if (ADMIN_ROLES.includes(user.role)) {
        navigate(PATHS.ADMIN_DASHBOARD, { replace: true });
      } else {
        navigate(PATHS.MEMBER_DASHBOARD, { replace: true });
      }
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        <span className="kicker">Member Portal Access</span>
        <h1>Advocate Sign In</h1>
        <p className={styles.subtitle}>
          Access your Bar profile, membership card, fee receipts, and uploaded documents.
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {error && <div className={styles.errorBox}>{error}</div>}
          <div className={styles.fieldGroup}>
            <label htmlFor="login-email">Registered Email</label>
            <input
              id="login-email"
              className="field"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="field"
              type="password"
              required
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Signing In..." : "Sign In to Member Portal"}
          </button>
        </form>

        <div className={styles.linksRow}>
          <Link to={PATHS.FORGOT_PASSWORD}>Forgot Password?</Link>
          <Link to={PATHS.SIGNUP}>New Advocate? Register &rarr;</Link>
        </div>

        <div className={styles.linksRow} style={{ marginTop: 10 }}>
          <Link to={PATHS.ADMIN_LOGIN}>Administrator Sign In</Link>
        </div>
      </div>
    </div>
  );
};

export default Login;
