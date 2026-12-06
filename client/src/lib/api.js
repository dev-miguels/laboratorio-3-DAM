let csrfTokenCache = null;

export async function ensureCsrfToken(forceRefresh = false) {
  if (csrfTokenCache && !forceRefresh) {
    return csrfTokenCache;
  }
  const res = await fetch("/api/auth/csrf", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("No se pudo obtener el token CSRF");
  }
  const data = await res.json();
  csrfTokenCache = data.csrfToken;
  return csrfTokenCache;
}

export function clearCsrfToken() {
  csrfTokenCache = null;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method);

  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (isMutation) {
    const token = await ensureCsrfToken();
    headers.set("x-csrf-token", token);
  }

  const res = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Error HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  if (data.csrfToken) {
    csrfTokenCache = data.csrfToken;
  }

  return data;
}