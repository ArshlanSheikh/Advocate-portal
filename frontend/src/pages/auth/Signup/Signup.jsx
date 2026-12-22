import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ROLES, USER_PORTAL_ROLES, ROLE_LABELS } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";

const Signup = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    mobile: "",
    role: ROLES.ADVOCATE,
    enrollmentNumber: "",
    stateBarCouncil: "State Bar Council",
    password: "",
    confirmPassword: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await register({
        fullName: form.fullName,
        email: form.email,
        mobile: form.mobile,
        role: form.role,
        enrollmentNumber: form.role === ROLES.ADVOCATE ? form.enrollmentNumber : "",
        stateBarCouncil: form.role === ROLES.ADVOCATE ? form.stateBarCouncil : "",
        password: form.password,
      });
      navigate(PATHS.USER_PROFILE, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to complete registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard} style={{ width: "min(520px, 100%)" }}>
        <span className="kicker">User Registration</span>
        <h1>Create User Account</h1>
        <p className={styles.subtitle}>
          Register as an Advocate, Clerk, Typist, or Stamp Vendor to manage your profile and access portal services.
        </p>

        <form className={styles.form} onSubmit={handleSubmit}>
          {error && <div className={styles.errorBox}>{error}</div>}
          <div className={styles.fieldGroup}>
            <label htmlFor="reg-role">Designation / Role</label>
            <select
              id="reg-role"
              className="field"
              value={form.role}
              onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
            >
              {USER_PORTAL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r] || r}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.fieldGroup}>
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              className="field"
              required
              placeholder="Adv. Full Name"
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
            />
          </div>

          <div className={styles.twoColRow}>
            <div className={styles.fieldGroup}>
              <label htmlFor="reg-email">Email Address</label>
              <input
                id="reg-email"
                className="field"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label htmlFor="reg-mobile">Mobile Number</label>
              <input
                id="reg-mobile"
                className="field"
                required
                placeholder="+91..."
                value={form.mobile}
                onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
              />
            </div>
          </div>

          {form.role === ROLES.ADVOCATE && (
            <div className={styles.twoColRow}>
              <div className={styles.fieldGroup}>
                <label htmlFor="reg-enroll">Enrollment Number</label>
                <input
                  id="reg-enroll"
                  className="field"
                  placeholder="e.g. MP/1234/2020"
                  value={form.enrollmentNumber}
                  onChange={(e) => setForm((p) => ({ ...p, enrollmentNumber: e.target.value }))}
                />
              </div>
              <div className={styles.fieldGroup}>
                <label htmlFor="reg-council">State Bar Council</label>
                <input
                  id="reg-council"
                  className="field"
                  value={form.stateBarCouncil}
                  onChange={(e) => setForm((p) => ({ ...p, stateBarCouncil: e.target.value }))}
                />
              </div>
            </div>
          )}

          <div className={styles.twoColRow}>
            <div className={styles.fieldGroup}>
              <label htmlFor="reg-pass">Password (min 8 chars)</label>
              <input
                id="reg-pass"
                className="field"
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label htmlFor="reg-confirm">Confirm Password</label>
              <input
                id="reg-confirm"
                className="field"
                type="password"
                required
                minLength={8}
                value={form.confirmPassword}
                onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Creating Account..." : "Register & Continue to Onboarding"}
          </button>
        </form>

        <div className={styles.linksRow}>
          <span>Already registered?</span>
          <Link to={PATHS.LOGIN}>Sign In Instead &rarr;</Link>
        </div>
      </div>
    </div>
  );
};

export default Signup;
