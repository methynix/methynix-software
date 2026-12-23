/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useCallback, useEffect } from "react";

const AuthContext = createContext(null);

// Decode JWT expiry locally so expired sessions never flash the private dashboard shell.
const isTokenFresh = (jwt) => {
  if (!jwt || typeof jwt !== "string") return false;
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const readStoredToken = () => {
  const stored = localStorage.getItem("methynix_token");
  if (!stored) return null;
  if (!isTokenFresh(stored)) {
    localStorage.removeItem("methynix_token");
    return null;
  }
  return stored;
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(readStoredToken);

  const login = useCallback((newToken) => {
    localStorage.setItem("methynix_token", newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("methynix_token");
    setToken(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      setToken(null);
    };
    window.addEventListener("methynix:auth-expired", handleExpired);
    return () => window.removeEventListener("methynix:auth-expired", handleExpired);
  }, []);

  return (
    <AuthContext.Provider value={{ token, isAuthed: Boolean(token), login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) return { token: null, isAuthed: false, login: () => {}, logout: () => {} };
  return ctx;
};
