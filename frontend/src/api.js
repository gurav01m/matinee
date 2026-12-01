import axios from 'axios';

const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('matinee_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem('matinee_token')) {
      localStorage.removeItem('matinee_token');
      if (!location.pathname.startsWith('/login')) location.assign(`/login?next=${encodeURIComponent(location.pathname)}`);
    }
    return Promise.reject(err);
  }
);

export const errMsg = (e) => e?.response?.data?.message || 'Something went wrong. Try again';
export default api;
