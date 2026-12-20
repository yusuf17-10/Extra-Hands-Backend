export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token');
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Could not reach the server');
  }

  const data = await response.json().catch(() => ({}));
  const publicAuth = path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');
  if (response.status === 401 && !publicAuth) {
    localStorage.removeItem('token');
    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
  }
  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}
