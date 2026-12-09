import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { AuthUser, SystemUser } from '../types';
import { AttendanceStorage } from '../lib/storage';

interface AuthContextType {
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message: string; user?: AuthUser }>;
  logout: () => void;
  refreshUser: () => void;
  hasPermission: (permissionId: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    return AttendanceStorage.getActiveAuthUser();
  });

  const refreshUser = useCallback(() => {
    const user = AttendanceStorage.getActiveAuthUser();
    setCurrentUser(user);
  }, []);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'rfid_app_current_user_v1' || e.key === 'rfid_app_system_users_v1') {
        refreshUser();
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [refreshUser]);

  const login = async (username: string, password: string) => {
    const res = await AttendanceStorage.authenticateUser(username, password);
    if (res.success && res.user) {
      AttendanceStorage.recordUserLogin(res.user.id);
      const userObj: AuthUser = {
        id: res.user.id,
        username: res.user.username,
        role: res.user.role,
        name: res.user.name,
        permissions: res.user.permissions,
        allowedFeatures: res.user.allowedFeatures
      };
      setCurrentUser(userObj);
      return { success: true, message: res.message, user: userObj };
    }
    return { success: false, message: res.message || 'Login gagal.' };
  };

  const logout = () => {
    AttendanceStorage.logoutCurrentUser();
    setCurrentUser(null);
  };

  const hasPermission = (permissionId: string): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    const perms = currentUser.permissions || currentUser.allowedFeatures || [];
    return perms.includes(permissionId);
  };

  const value: AuthContextType = {
    currentUser,
    isAuthenticated: Boolean(currentUser),
    isAdmin: currentUser?.role === 'admin',
    login,
    logout,
    refreshUser,
    hasPermission
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
