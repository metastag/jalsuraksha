import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('jalsuraksha_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(false);

  const requestOtp = async (phone) => {
    setLoading(true);
    try {
      return await apiFetch('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (phone, otp) => {
    setLoading(true);
    try {
      const data = await apiFetch('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, otp }),
      });
      localStorage.setItem('jalsuraksha_token', data.token);
      localStorage.setItem('jalsuraksha_user', JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const verifyFirebaseToken = async (idToken) => {
    setLoading(true);
    try {
      const data = await apiFetch('/auth/firebase-verify', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      localStorage.setItem('jalsuraksha_token', data.token);
      localStorage.setItem('jalsuraksha_user', JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('jalsuraksha_token');
    localStorage.removeItem('jalsuraksha_user');
    setUser(null);
  };

  // Refresh account standing (warnings / ban) from the server. Used for contributors.
  const refreshUser = async () => {
    try {
      const data = await apiFetch('/auth/me');
      localStorage.setItem('jalsuraksha_user', JSON.stringify(data.user));
      setUser(data.user);
      return data.user;
    } catch (err) {
      return null;
    }
  };

  // On startup, refresh a saved session so warning_count / is_banned are current.
  useEffect(() => {
    if (localStorage.getItem('jalsuraksha_token')) {
      refreshUser();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isOfficer = Boolean(user && (user.role === 'authority' || user.role === 'admin'));

  return (
    <AuthContext.Provider
      value={{ user, loading, isOfficer, requestOtp, verifyOtp, verifyFirebaseToken, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
