import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { authService } from "../../../services/authService.js";
import styles from "../AuthPages.module.css";

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await authService.resetPassword({ token, newPassword });
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Reset token invalid or expired.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        <span className="kicker">Credential Update</span>
        <h1>Reset Password</h1>
        <p className={styles.subtitle}>Provide your reset token and choose a strong new password.</p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {error && <div className={styles.errorBox}>{error}</div>}
          {success && (
            <div className={styles.successBox}>
              Password updated successfully. You may now sign in with your new credentials.
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="rp-token">Reset Token</label>
            <input
              id="rp-token"
              className="field"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="rp-pass">New Password (min 8 chars)</label>
            <input
              id="rp-pass"
              className="field"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="rp-confirm">Confirm New Password</label>
            <input
              id="rp-confirm"
              className="field"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Updating..." : "Update Password"}
          </button>
        </form>

        <div className={styles.linksRow}>
          <Link to={PATHS.LOGIN}>Go to Sign In &rarr;</Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
