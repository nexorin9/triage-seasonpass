import { useState, useEffect, useCallback } from 'react';

export interface UserInfo {
  userId: string;
  username: string;
  role: 'nurse' | 'intern' | 'trainee';
  displayRole: string;
  createdAt: number;
}

const STORAGE_KEY = 'triage_user';

const ROLE_LABELS: Record<string, string> = {
  nurse: '护士',
  intern: '进修生',
  trainee: '实习生',
};

export function useAuth() {
  const [user, setUser] = useState<UserInfo | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as UserInfo) : null;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(false);
  }, []);

  const login = useCallback((username: string, role: 'nurse' | 'intern' | 'trainee') => {
    const userInfo: UserInfo = {
      userId: `${role}-${username}-${Date.now()}`,
      username: username.trim(),
      role,
      displayRole: ROLE_LABELS[role] || role,
      createdAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userInfo));
    setUser(userInfo);
    return userInfo;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  const isLoggedIn = user !== null;

  return { user, loading, isLoggedIn, login, logout };
}
