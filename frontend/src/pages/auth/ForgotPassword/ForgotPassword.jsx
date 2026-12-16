import { useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { authService } from "../../../services/authService.js";
import styles from "../AuthPages.module.css";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setResult(null);
    try {
      const data = await authService.forgotPassword(email);
      setResult(data || { sent: true });
    } catch (err) {
      setError(err.message || "Unable to request password reset.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        <span className="kicker">Account Recovery</span>
        <h1>Forgot Password</h1>
        <p className={styles.subtitle}>
          Enter your registered email address to receive a password reset token.
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {error && <div className={styles.errorBox}>{error}</div>}
          {result && (
            <div className={styles.successBox}>
              If your email is registered, a password reset link has been issued.
              {result.devResetToken && (
                <div style={{ marginTop: 8, wordBreak: "break-all" }}>
                  <strong>Development Reset Token:</strong> <code>{result.devResetToken}</code>
                  <div style={{ marginTop: 6 }}>
                    <Link to={`${PATHS.RESET_PASSWORD}?token=${encodeURIComponent(result.devResetToken)}`}>
                      Proceed to Reset Password &rarr;
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="fp-email">Registered Email</label>
            <input
              id="fp-email"
              className="field"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Requesting..." : "Request Reset Token"}
          </button>
        </form>

        <div className={styles.linksRow}>
          <Link to={PATHS.LOGIN}>&larr; Back to Sign In</Link>
          <Link to={PATHS.RESET_PASSWORD}>Have a Reset Token?</Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
