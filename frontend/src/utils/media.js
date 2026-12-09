export function getMediaUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const apiBase =
    import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1';
  const backendOrigin = apiBase.replace(/\/api\/v1\/?$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${backendOrigin}${normalizedPath}`;
}