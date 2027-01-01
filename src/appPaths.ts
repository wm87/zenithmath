const APP_BASE_URL = import.meta.env.BASE_URL;

export function appPath(path: string, baseUrl = APP_BASE_URL): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${path.replace(/^\/+/, '')}`;
}

export function appRoute(pathname: string, baseUrl = APP_BASE_URL): string {
  const base = baseUrl.replace(/\/+$/, '');
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  if (!base) return normalizedPath;
  if (normalizedPath === base) return '/';
  if (normalizedPath.startsWith(`${base}/`)) {
    return normalizedPath.slice(base.length) || '/';
  }
  return normalizedPath;
}
