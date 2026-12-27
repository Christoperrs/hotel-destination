import React, { createContext, useContext, useEffect, useState } from "react";
import { User, isStaffRole } from "../types";
import { apiFetch, setActivePropertySlug } from "../lib/api";

interface AuthContextValue {
  isAuthenticated: boolean;
  isStaff: boolean;
  user: User | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<User>;
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = async () => {
    try {
      const res = await apiFetch<{ user: User }>("/api/auth/me");
      setUser(res.user);
      if (res.user.propertySlug && res.user.role !== "super_admin") {
        setActivePropertySlug(res.user.propertySlug);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Clean up legacy token keys from localStorage
    try {
      localStorage.removeItem("authToken");
      localStorage.removeItem("user");
    } catch {
      // ignore
    }
    refreshSession();
  }, []);

  const login = async (email: string, password: string) => {
    setError(null);
    try {
      const res = await apiFetch<{ user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUser(res.user);
      if (res.user.propertySlug) {
        setActivePropertySlug(res.user.propertySlug);
      }
      return res.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Login failed";
      setError(msg);
      throw err;
    }
  };

  const register = async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }) => {
    setError(null);
    try {
      const res = await apiFetch<{ user: User }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      });
      setUser(res.user);
      return res.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Registration failed";
      setError(msg);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore logout network errors
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(user),
        isStaff: isStaffRole(user?.role),
        user,
        loading,
        error,
        login,
        register,
        logout,
        refreshSession,
        clearError: () => setError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
