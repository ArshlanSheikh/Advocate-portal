import { createContext, useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PATHS } from "../constants/paths.js";
import { authService } from "../services/authService.js";
import { registerAuthFailureHandler, setAccessToken } from "../services/api.js";

export const AuthContext = createContext(null);

export const AUTH_POPUP_PATHS = [PATHS.LOGIN, PATHS.SIGNUP, PATHS.FORGOT_PASSWORD];

const VIEW_TO_PATH = {
  login: PATHS.LOGIN,
  signup: PATHS.SIGNUP,
  forgot: PATHS.FORGOT_PASSWORD,
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const openAuthModal = useCallback(
    (view = "login", options = {}) => {
      const targetPath = VIEW_TO_PATH[view] || PATHS.LOGIN;
      const onAuthPopupRoute = AUTH_POPUP_PATHS.includes(location.pathname);

      let backgroundLocation = null;
      if (onAuthPopupRoute) {
        backgroundLocation = location.state?.backgroundLocation || null;
      } else if (location.pathname !== PATHS.ADMIN_LOGIN) {
        backgroundLocation = {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        };
      }

      navigate(targetPath, {
        replace: Boolean(options.replace),
        state: {
          backgroundLocation,
          ...(location.state?.from ? { from: location.state.from } : {}),
          ...(options.resetSuccessMessage
            ? { resetSuccessMessage: options.resetSuccessMessage }
            : {}),
        },
      });
    },
    [location.pathname, location.search, location.hash, location.state, navigate]
  );

  const closeAuthModal = useCallback(() => {
    const bg = location.state?.backgroundLocation;
    if (
      bg &&
      bg.pathname &&
      !AUTH_POPUP_PATHS.includes(bg.pathname) &&
      bg.pathname !== PATHS.ADMIN_LOGIN
    ) {
      navigate(`${bg.pathname}${bg.search || ""}${bg.hash || ""}`);
    } else {
      navigate(PATHS.HOME);
    }
  }, [location.state, navigate]);

  useEffect(() => {
    registerAuthFailureHandler(() => {
      clearSession();
    });

    let active = true;
    (async () => {
      try {
        const data = await authService.refresh();
        if (active && data?.user) {
          setUser(data.user);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setInitializing(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    setUser(data.user);
    return data.user;
  };

  const adminLogin = async (credentials) => {
    const data = await authService.adminLogin(credentials);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await authService.register(payload);
    return data;
  };

  const logout = async () => {
    await authService.logout();
    clearSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: Boolean(user),
        openAuthModal,
        closeAuthModal,
        login,
        adminLogin,
        register,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
