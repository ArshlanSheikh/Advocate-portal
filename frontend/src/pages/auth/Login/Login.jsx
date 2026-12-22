import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ADMIN_ROLES, getDashboardPathForRole } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";

const Login = ({ embedded = false, initialSuccess = "", onClose, onSwitch }) => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname;

  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [successMsg, setSuccessMsg] = useState(
    initialSuccess || location.state?.resetSuccessMessage || ""
  );

  useEffect(() => {
    if (initialSuccess) {
      setSuccessMsg(initialSuccess);
    }
  }, [initialSuccess]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccessMsg("");
    if (!form.email.trim() || !form.password) {
      setErrorState({
        code: "VALIDATION",
        title: "",
        message: "Please enter both your email and password.",
      });
      return;
    }

    setSubmitting(true);
    setErrorState(null);

    try {
      const user = await login({
        email: form.email.trim(),
        password: form.password,
      });

      const targetPath =
        from && !ADMIN_ROLES.includes(user.role)
          ? from
          : getDashboardPathForRole(user.role);
      navigate(targetPath, { replace: true });
    } catch (err) {
      const code = err.error || "";
      if (code === "ACCOUNT_PENDING_APPROVAL") {
        setErrorState({
          code,
          title: "Account Pending Administrative Approval",
          message:
            err.message ||
            "Your registration application is currently awaiting Bar Association administration approval.",
        });
      } else if (code === "ACCOUNT_REJECTED") {
        setErrorState({
          code,
          title: "Registration Rejected",
          message: err.message || "Your registration application was rejected.",
        });
      } else if (code === "ACCOUNT_INACTIVE") {
        setErrorState({
          code,
          title: "Account Unavailable",
          message: err.message || "Your account is currently suspended or deactivated.",
        });
      } else {
        setErrorState({
          code: "AUTH_FAILED",
          title: "",
          message: err.message || "Invalid email or password.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formContent = (
    <>
      {!embedded && (
        <div className={styles.cardHeader}>
          <h1>Login</h1>
        </div>
      )}

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {successMsg && (
          <div className={styles.successBox} role="status">
            {successMsg}
          </div>
        )}

        {errorState && (
          <div
            className={
              errorState.code === "ACCOUNT_PENDING_APPROVAL"
                ? styles.warningBox
                : styles.errorBox
            }
            role="alert"
          >
            {errorState.title && <strong>{errorState.title}</strong>}
            <span>{errorState.message}</span>
          </div>
        )}

        <div className={styles.fieldGroup}>
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            className="field"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor="login-password">Password</label>
          <div className={styles.passwordWrap}>
            <input
              id="login-password"
              className="field"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter password"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
            />
            <button
              type="button"
              className={styles.togglePwdBtn}
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Logging in..." : "Login"}
        </button>
      </form>

      <div className={styles.linksRow}>
        {onSwitch ? (
          <button type="button" onClick={() => onSwitch("forgot")}>
            Forgot Password?
          </button>
        ) : (
          <Link to={PATHS.FORGOT_PASSWORD}>Forgot Password?</Link>
        )}

        {onSwitch ? (
          <button type="button" onClick={() => onSwitch("signup")}>
            New user? Signup &rarr;
          </button>
        ) : (
          <Link to={PATHS.SIGNUP}>New user? Signup &rarr;</Link>
        )}
      </div>

      <div className={styles.linksRow} style={{ marginTop: 10 }}>
        <Link to={PATHS.ADMIN_LOGIN} onClick={onClose}>
          Administrator Sign In
        </Link>
      </div>
    </>
  );

  if (embedded) return formContent;

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>{formContent}</div>
    </div>
  );
};

export default Login;
