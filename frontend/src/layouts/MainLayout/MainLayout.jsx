
import { useState } from "react";
import { Outlet } from "react-router-dom";
import Header from "../../components/common/Header/Header.jsx";
import Footer from "../../components/common/Footer/Footer.jsx";
import MobileBar from "../../components/common/MobileBar/MobileBar.jsx";
import Login from "../../pages/auth/Login/Login.jsx";
import AdminLogin from "../../pages/auth/AdminLogin/AdminLogin.jsx";
import Signup from "../../pages/auth/Signup/Signup.jsx";
import modalStyles from "../../pages/auth/Login/LoginModal.module.css";

const MainLayout = ({ settings }) => {
  const [authView, setAuthView] = useState(null);

  const closeModal = () => setAuthView(null);

  const renderAuthView = () => {
    const props = {
      onClose: closeModal,
      onSwitch: setAuthView,
    };

    if (authView === "member") return <Login {...props} />;
    if (authView === "admin") return <AdminLogin {...props} />;
    if (authView === "signup") return <Signup {...props} />;

    return null;
  };

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <Header settings={settings} onAccountClick={() => setAuthView("member")} />

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>

      <Footer settings={settings} />

      <MobileBar onAccountClick={() => setAuthView("member")} />

      {authView && (
        <div
          className={modalStyles.overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className={modalStyles.modal}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              className={modalStyles.closeButton}
              onClick={closeModal}
              aria-label="Close authentication"
            >
              &times;
            </button>

            {renderAuthView()}
          </div>
        </div>
      )}
    </div>
  );
};

export default MainLayout;
