import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { SESSION_ENDED, api, get } from '../services/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // undefined: still checking, null: signed out
  const [user, setUser] = useState(undefined);
  const [unreachable, setUnreachable] = useState(false);

  const check = useCallback(async () => {
    setUnreachable(false);
    try {
      setUser((await get('/auth/me')).user);
    } catch (error) {
      if (error.response?.status === 401) setUser(null);
      else setUnreachable(true);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  useEffect(() => {
    const onEnd = () => {
      setUser((current) => {
        if (current) toast.info('Your session has ended. Sign in again.', { id: 'session' });
        return null;
      });
    };
    window.addEventListener(SESSION_ENDED, onEnd);
    return () => window.removeEventListener(SESSION_ENDED, onEnd);
  }, []);

  const value = useMemo(() => {
    const authenticate = (path) => async (body) => {
      const { data } = await api.post(path, body);
      setUser(data.user);
      return data.user;
    };
    return {
      user,
      unreachable,
      retry: check,
      isAdmin: user?.role === 'admin',
      login: authenticate('/auth/login'),
      register: authenticate('/auth/register'),
      /** Platform admins only: work on another college. */
      async openCollege(collegeId) {
        setUser((await api.put('/colleges/open', { collegeId })).data.user);
      },
      updateUser: setUser,
      async logout() {
        await api.post('/auth/logout');
        setUser(null);
      },
    };
  }, [user, unreachable, check]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
