let csrfToken = "";

export function setCsrfToken(token) {
  csrfToken = token || "";
}

export function getCsrfToken() {
  return csrfToken;
}

export async function api(path, method = "GET", data) {
  const isFormData = data instanceof FormData;
  const response = await fetch("/api" + path, {
    method,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(method !== "GET" ? { "X-CSRF-Token": csrfToken } : {}),
    },
    ...(data !== undefined
      ? { body: isFormData ? data : JSON.stringify(data) }
      : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      result.error?.message ||
        result.message ||
        result.error ||
        `Request failed (${response.status})`,
    );
  }
  return result;
}
