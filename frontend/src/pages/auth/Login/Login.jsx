import { useState } from "react";
// import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ADMIN_ROLES } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";
// import modalStyles from "./LoginModal.module.css";

const Login = ({ onClose, onSwitch }) => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname;
  // const isModal = Boolean(onClose);

  const [form, setForm] = useState({ email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // useEffect(() => {
  //   if (!isModal) return;

  //   const handleKeyDown = (e) => {
  //     if (e.key === "Escape") onClose();
  //   };

  //   document.addEventListener("keydown", handleKeyDown);
  //   return () => document.removeEventListener("keydown", handleKeyDown);
  // }, [isModal, onClose]);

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

      onClose?.();
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className={styles.authCard}>
      {/* {isModal && (
        <button
          type="button"
          className={modalStyles.closeButton}
          onClick={onClose}
          aria-label="Close login"
        >
          &times;
        </button>
      )} */}

      {/* <span className="kicker">Member Portal Access</span> */}
      <h1 id="auth-modal-title">Advocate Sign In</h1>
      {/* 
      <p className={styles.subtitle}>
        Access your Bar profile, membership card, fee receipts, and uploaded documents.
      </p> */}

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
            onChange={(e) =>
              setForm((p) => ({ ...p, password: e.target.value }))
            }
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Signing In..." : "Sign In to Member Portal"}
        </button>
      </form>

      <div className={styles.linksRow}>
        <Link to={PATHS.FORGOT_PASSWORD} onClick={onClose}>
          Forgot Password?
        </Link>

        {onSwitch ? (
          <a
            href={PATHS.SIGNUP}
            onClick={(e) => {
              e.preventDefault();
              onSwitch("signup");
            }}
          >
            New Advocate? Register →
          </a>
        ) : (
          <Link to={PATHS.SIGNUP}>New Advocate? Register →</Link>
        )}
      </div>

      <div className={styles.linksRow} style={{ marginTop: 10 }}>
        {onSwitch ? (
          <a
            href={PATHS.ADMIN_LOGIN}
            onClick={(e) => {
              e.preventDefault();
              onSwitch("admin");
            }}
          >
            Administrator Sign In
          </a>
        ) : (
          <Link to={PATHS.ADMIN_LOGIN}>Administrator Sign In</Link>
        )}
      </div>
    </div>
  );

  // if (!isModal) {
  //   return <div className={styles.authPage}>{content}</div>;
  // }

  // return (
  //   <div
  //     className={modalStyles.overlay}
  //     onMouseDown={(e) => {
  //       if (e.target === e.currentTarget) onClose();
  //     }}
  //   >
  //     <div
  //       className={modalStyles.modal}
  //       role="dialog"
  //       aria-modal="true"
  //       aria-labelledby="login-modal-title"
  //     >
  //       {content}
  //     </div>
  //   </div>
  // );
  if (onClose) return content;

return <div className={styles.authPage}>{content}</div>;
};

export default Login;
