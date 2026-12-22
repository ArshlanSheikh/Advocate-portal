import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth.js";
import Login from "../../../pages/auth/Login/Login.jsx";
import Signup from "../../../pages/auth/Signup/Signup.jsx";
import ForgotPassword from "../../../pages/auth/ForgotPassword/ForgotPassword.jsx";
import styles from "./AuthModal.module.css";

const AuthModal = ({ mode = "login" }) => {
  const { openAuthModal, closeAuthModal } = useAuth();
  const location = useLocation();
  const resetSuccessMessage = location.state?.resetSuccessMessage || "";

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") closeAuthModal();
    };
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [closeAuthModal]);

  const isForgot = mode === "forgot";
  const isSignup = mode === "signup";

  const handleSwitch = (view, noticeMessage = "") => {
    openAuthModal(
      view,
      noticeMessage ? { resetSuccessMessage: noticeMessage } : {}
    );
  };

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Member Authentication"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className={`${styles.dialog} ${isSignup ? styles.dialogWide : ""}`}>
        <div className={styles.topBar}>
          <div className={styles.brand}>
            <span className={styles.crest} aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3v18M5 7h14M7 21h10M5 7l-2.5 6h5L5 7zM19 7l-2.5 6h5L19 7z" />
              </svg>
            </span>
            <strong>District Bar Association</strong>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
          >
            &times;
          </button>
        </div>

        {!isForgot ? (
          <div className={styles.tabs} role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`${styles.tabBtn} ${mode === "login" ? styles.tabBtnActive : ""}`}
              onClick={() => handleSwitch("login")}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={`${styles.tabBtn} ${mode === "signup" ? styles.tabBtnActive : ""}`}
              onClick={() => handleSwitch("signup")}
            >
              Signup
            </button>
          </div>
        ) : (
          <div className={styles.forgotBar}>
            <span>Account Recovery</span>
            <button
              type="button"
              className={styles.backToLoginBtn}
              onClick={() => handleSwitch("login")}
            >
              &larr; Back to Login
            </button>
          </div>
        )}

        <div className={styles.body}>
          {mode === "login" && (
            <Login
              embedded
              initialSuccess={resetSuccessMessage}
              onSwitch={handleSwitch}
            />
          )}
          {mode === "signup" && (
            <Signup
              embedded
              onClose={closeAuthModal}
              onSwitch={handleSwitch}
            />
          )}
          {mode === "forgot" && (
            <ForgotPassword
              embedded
              onSwitch={handleSwitch}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
