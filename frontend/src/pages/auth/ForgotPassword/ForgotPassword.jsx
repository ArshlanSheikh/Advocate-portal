import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { authService } from "../../../services/authService.js";
import styles from "../AuthPages.module.css";

const OTP_LENGTH = 6;

const ForgotPassword = ({ embedded = false, onSwitch }) => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1); // 1: identity, 2: otp verify, 3: new password
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [devOtp, setDevOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resetAuthorizationToken, setResetAuthorizationToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [infoNotice, setInfoNotice] = useState("");

  const otpRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const requestResetOtp = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    const digits = mobile.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      setError("Please enter a valid 10 to 15 digit mobile number.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const data = await authService.requestPasswordResetOtp({
        email: email.trim(),
        mobile: mobile.trim(),
      });
      setDevOtp(data?.devOtp || "");
      setCooldown(data?.cooldownSeconds ?? 30);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setInfoNotice(
        "If an eligible account matching those details exists, a 6-digit OTP has been sent to your registered mobile number."
      );
      setStep(2);
    } catch (err) {
      setError(err.message || "Unable to send password reset OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleIdentitySubmit = async (e) => {
    e.preventDefault();
    await requestResetOtp();
  };

  const handleOtpDigitChange = (index, rawValue) => {
    const clean = rawValue.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, OTP_LENGTH).split("");
      const next = Array(OTP_LENGTH).fill("");
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(chars.length - 1, OTP_LENGTH - 1)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanOtp = otpDigits.join("");
    if (cleanOtp.length !== OTP_LENGTH) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const data = await authService.verifyPasswordResetOtp({
        email: email.trim(),
        mobile: mobile.trim(),
        otp: cleanOtp,
      });
      setResetAuthorizationToken(data.resetAuthorizationToken);
      setDevOtp("");
      setInfoNotice("");
      setStep(3);
    } catch (err) {
      setError(err.message || "Invalid or expired OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await authService.resetPasswordWithOtp({
        email: email.trim(),
        mobile: mobile.trim(),
        resetAuthorizationToken,
        newPassword,
      });

      const msg = "Password updated successfully. Please login with your new password.";
      if (onSwitch) {
        onSwitch("login", msg);
      } else {
        navigate(PATHS.LOGIN, { state: { resetSuccessMessage: msg }, replace: true });
      }
    } catch (err) {
      setError(err.message || "Unable to reset password.");
    } finally {
      setSubmitting(false);
    }
  };

  const formContent = (
    <>
      {!embedded && (
        <div className={styles.cardHeader}>
          <h1>Reset Password</h1>
        </div>
      )}

      {error && (
        <div className={styles.errorBox} role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {step === 1 && (
        <form className={styles.form} onSubmit={handleIdentitySubmit} noValidate>
          <div className={styles.fieldGroup}>
            <label htmlFor="fp-email">Registered Email</label>
            <input
              id="fp-email"
              className="field"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="fp-mobile">Registered Mobile Number</label>
            <input
              id="fp-mobile"
              className="field"
              type="tel"
              required
              inputMode="tel"
              placeholder="10-digit mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Requesting OTP..." : "Send OTP"}
          </button>
        </form>
      )}

      {step === 2 && (
        <form className={styles.form} onSubmit={handleVerifyOtp} noValidate>
          {infoNotice && <div className={styles.infoBox}>{infoNotice}</div>}

          {devOtp && (
            <div className={styles.devOtpNotice}>
              <span>Development OTP:</span>
              <span className={styles.devOtpCode}>{devOtp}</span>
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="fp-otp-0">Enter 6-Digit OTP</label>
            <div className={styles.otpDigitBoxes}>
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  id={`fp-otp-${idx}`}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={idx === 0 ? OTP_LENGTH : 1}
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  aria-label={`Reset OTP digit ${idx + 1}`}
                  className={styles.otpDigitBox}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                />
              ))}
            </div>
          </div>

          <div className={styles.resendRow}>
            <button
              type="button"
              className={styles.textActionBtn}
              disabled={cooldown > 0 || submitting}
              onClick={requestResetOtp}
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
            <button
              type="button"
              className={styles.textActionBtn}
              onClick={() => {
                setError("");
                setStep(1);
              }}
            >
              Change Email / Mobile
            </button>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Verifying..." : "Verify OTP"}
          </button>
        </form>
      )}

      {step === 3 && (
        <form className={styles.form} onSubmit={handleResetPassword} noValidate>
          <div className={styles.fieldGroup}>
            <label htmlFor="fp-new-pwd">New Password</label>
            <div className={styles.passwordWrap}>
              <input
                id="fp-new-pwd"
                className="field"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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

          <div className={styles.fieldGroup}>
            <label htmlFor="fp-confirm-pwd">Confirm New Password</label>
            <input
              id="fp-confirm-pwd"
              className="field"
              type={showPassword ? "text" : "password"}
              required
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Updating Password..." : "Reset Password"}
          </button>
        </form>
      )}

      {!embedded && (
        <div className={styles.linksRow}>
          <Link to={PATHS.LOGIN}>&larr; Back to Login</Link>
          <Link to={PATHS.SIGNUP}>Signup</Link>
        </div>
      )}
    </>
  );

  if (embedded) return formContent;

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>{formContent}</div>
    </div>
  );
};

export default ForgotPassword;
