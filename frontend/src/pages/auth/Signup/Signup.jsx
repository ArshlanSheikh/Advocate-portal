import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ROLES, USER_PORTAL_ROLES, ROLE_LABELS } from "../../../constants/roles.js";
import { authService } from "../../../services/authService.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "../AuthPages.module.css";

const OTP_LENGTH = 6;

const Signup = ({ embedded = false, onClose, onSwitch }) => {
  const { register } = useAuth();

  const [form, setForm] = useState({
    fullName: "",
    requestedRole: ROLES.ADVOCATE,
    email: "",
    mobile: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [otpRequested, setOtpRequested] = useState(false);
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [devOtp, setDevOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState("");

  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedUser, setSubmittedUser] = useState(null);

  const otpInputRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleMobileChange = (value) => {
    setForm((prev) => ({ ...prev, mobile: value }));
    // Any edit to mobile invalidates prior OTP state and verification
    if (verificationToken || otpRequested || devOtp) {
      setVerificationToken("");
      setOtpRequested(false);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setDevOtp("");
      setCooldown(0);
    }
    setError("");
  };

  const handleSendOtp = async () => {
    const cleanMobile = form.mobile.trim();
    const digits = cleanMobile.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setError("Please enter a valid 10 to 15 digit mobile number before requesting OTP.");
      return;
    }

    const cleanEmail = form.email.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSendingOtp(true);
    setError("");
    try {
      const data = await authService.requestRegistrationOtp({
        mobile: cleanMobile,
        ...(cleanEmail ? { email: cleanEmail } : {}),
      });
      setOtpRequested(true);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setDevOtp(data?.devOtp || "");
      setCooldown(data?.cooldownSeconds ?? 30);
    } catch (err) {
      setError(err.message || "Unable to send mobile verification OTP.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleOtpDigitChange = (index, rawValue) => {
    const clean = rawValue.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    // Handle pasting full 6-digit OTP
    if (clean.length > 1) {
      const chars = clean.slice(0, OTP_LENGTH).split("");
      const next = Array(OTP_LENGTH).fill("");
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length - 1, OTP_LENGTH - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    const otpCode = otpDigits.join("");
    if (otpCode.length !== OTP_LENGTH) {
      setError("Please enter the complete 6-digit OTP sent to your mobile.");
      return;
    }

    setVerifyingOtp(true);
    setError("");
    try {
      const data = await authService.verifyRegistrationOtp({
        mobile: form.mobile.trim(),
        otp: otpCode,
      });
      setVerificationToken(data.verificationToken);
      setOtpRequested(false);
      setDevOtp("");
      setCooldown(0);
    } catch (err) {
      setError(err.message || "Invalid or expired OTP.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!verificationToken) {
      setError("Please verify your mobile number via OTP before registering.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const resData = await register({
        fullName: form.fullName.trim(),
        requestedRole: form.requestedRole,
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        password: form.password,
        verificationToken,
      });
      setSubmittedUser(resData?.user || null);
    } catch (err) {
      setError(err.message || "Unable to complete registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedUser) {
    const confirmationView = (
      <div className={styles.form}>
        <div className={styles.successBox} role="status">
          <strong>Registration Application Submitted</strong>
          <p style={{ margin: "6px 0 0", fontWeight: 400 }}>
            Your registration application has been submitted with{" "}
            <strong>Pending Approval</strong> status and is awaiting Bar Association
            administration review. You will be able to log in once approved.
          </p>
        </div>

        <div className={styles.summaryCard}>
          <div className={styles.summaryRow}>
            <span>Full Name</span>
            <strong>{submittedUser.fullName}</strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Requested Designation</span>
            <strong>{ROLE_LABELS[submittedUser.requestedRole] || submittedUser.requestedRole}</strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Email</span>
            <strong>{submittedUser.email}</strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Mobile Number</span>
            <strong>{submittedUser.mobile}</strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Application Status</span>
            <strong>{submittedUser.applicationStatus || "PENDING"}</strong>
          </div>
        </div>

        <div className={styles.btnRow}>
          {onSwitch ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onSwitch("login")}
            >
              Go to Login
            </button>
          ) : (
            <Link to={PATHS.LOGIN} className="btn btn-primary">
              Go to Login
            </Link>
          )}
          {onClose && (
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    );

    if (embedded) return confirmationView;
    return (
      <div className={styles.authPage}>
        <div className={`${styles.authCard} ${styles.authCardWide}`}>
          {confirmationView}
        </div>
      </div>
    );
  }

  const formContent = (
    <>
      {!embedded && (
        <div className={styles.cardHeader}>
          <h1>Signup</h1>
        </div>
      )}

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {error && (
          <div className={styles.errorBox} role="alert">
            {error}
          </div>
        )}

        {/* 1. Full Name */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-name">Full Name</label>
          <input
            id="reg-name"
            className="field"
            type="text"
            required
            placeholder="Enter your full name"
            value={form.fullName}
            onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
          />
        </div>

        {/* 2. Designation */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-role">Designation</label>
          <select
            id="reg-role"
            className="field"
            value={form.requestedRole}
            onChange={(e) => setForm((p) => ({ ...p, requestedRole: e.target.value }))}
          >
            {USER_PORTAL_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] || r}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Email */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-email">Email</label>
          <input
            id="reg-email"
            className="field"
            type="email"
            required
            autoComplete="email"
            placeholder="name@example.com"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
          />
        </div>

        {/* 4. Mobile Number */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-mobile">Mobile Number</label>
          <div className={styles.mobileActionRow}>
            <input
              id="reg-mobile"
              className="field"
              type="tel"
              required
              inputMode="tel"
              placeholder="10-digit mobile number"
              value={form.mobile}
              onChange={(e) => handleMobileChange(e.target.value)}
            />
            {!verificationToken && (
              <button
                type="button"
                className={`btn btn-outline ${styles.otpSendBtn}`}
                disabled={sendingOtp || cooldown > 0}
                onClick={handleSendOtp}
              >
                {sendingOtp
                  ? "Sending..."
                  : otpRequested && cooldown > 0
                    ? `Resend (${cooldown}s)`
                    : otpRequested
                      ? "Resend OTP"
                      : "Send OTP"}
              </button>
            )}
          </div>
        </div>

        {/* 5. OTP Verification (hidden initially; verified badge shown after verification) */}
        {verificationToken && (
          <div className={styles.verifiedBadge} role="status">
            <span aria-hidden="true">&#10003;</span>
            <span>Mobile Number Verified</span>
          </div>
        )}

        {!verificationToken && otpRequested && (
          <div className={styles.otpPanel}>
            <label
              htmlFor="reg-otp-0"
              style={{ fontSize: 12.5, fontWeight: 700, color: "var(--navy2)" }}
            >
              OTP Verification
            </label>

            {devOtp && (
              <div className={styles.devOtpNotice}>
                <span>Development OTP:</span>
                <span className={styles.devOtpCode}>{devOtp}</span>
              </div>
            )}

            <div className={styles.otpDigitBoxes}>
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  id={`reg-otp-${idx}`}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={idx === 0 ? OTP_LENGTH : 1}
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  aria-label={`OTP digit ${idx + 1}`}
                  className={styles.otpDigitBox}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                />
              ))}
            </div>

            <div className={styles.resendRow}>
              <button
                type="button"
                className={styles.textActionBtn}
                disabled={cooldown > 0 || sendingOtp}
                onClick={handleSendOtp}
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={verifyingOtp || otpDigits.join("").length !== OTP_LENGTH}
                onClick={handleVerifyOtp}
              >
                {verifyingOtp ? "Verifying..." : "Verify OTP"}
              </button>
            </div>
          </div>
        )}

        {/* 6. Password */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-pwd">Password</label>
          <div className={styles.passwordWrap}>
            <input
              id="reg-pwd"
              className="field"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              placeholder="Minimum 8 characters"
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

        {/* 7. Confirm Password */}
        <div className={styles.fieldGroup}>
          <label htmlFor="reg-confirm">Confirm Password</label>
          <div className={styles.passwordWrap}>
            <input
              id="reg-confirm"
              className="field"
              type={showConfirmPassword ? "text" : "password"}
              required
              placeholder="Re-enter password"
              value={form.confirmPassword}
              onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
            />
            <button
              type="button"
              className={styles.togglePwdBtn}
              onClick={() => setShowConfirmPassword((v) => !v)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            >
              {showConfirmPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {/* 8. Register button */}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting || !verificationToken}
        >
          {submitting ? "Submitting Application..." : "Register"}
        </button>

        {!verificationToken && (
          <div className={styles.fieldHint}>
            Verify your mobile number via OTP to enable registration.
          </div>
        )}
      </form>

      <div className={styles.linksRow}>
        <span>Already have an account?</span>
        {onSwitch ? (
          <button type="button" onClick={() => onSwitch("login")}>
            Login &rarr;
          </button>
        ) : (
          <Link to={PATHS.LOGIN}>Login &rarr;</Link>
        )}
      </div>
    </>
  );

  if (embedded) return formContent;

  return (
    <div className={styles.authPage}>
      <div className={`${styles.authCard} ${styles.authCardWide}`}>
        {formContent}
      </div>
    </div>
  );
};

export default Signup;
