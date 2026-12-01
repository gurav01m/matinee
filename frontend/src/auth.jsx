import { createContext, useContext, useEffect, useState } from 'react';
import api from './api.js';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const out = () => setUser(null);
    window.addEventListener('matinee:signed-out', out);
    return () => window.removeEventListener('matinee:signed-out', out);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('matinee_token')) return setReady(true);
    api.get('/auth/me').then((r) => setUser(r.data)).catch(() => {}).finally(() => setReady(true));
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('matinee_token', data.token);
    setUser(data.user);
    return data.user;
  };
  const register = async (body) => {
    const { data } = await api.post('/auth/register', body);
    localStorage.setItem('matinee_token', data.token);
    setUser(data.user);
    return data.user;
  };
  const logout = () => {
    localStorage.removeItem('matinee_token');
    setUser(null);
  };

  return <Ctx.Provider value={{ user, setUser, ready, login, register, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
