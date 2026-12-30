/** Count requests per key in a sliding window, in memory: the site is one process. */
export function createRateLimit({ limit, windowMs, now = Date.now }) {
  const seen = new Map();
  /** True when this request is allowed. */
  return (key) => {
    const since = now() - windowMs;
    if (seen.size > 10_000)
      for (const [other, times] of seen)
        if (times.at(-1) <= since) seen.delete(other);
    const recent = (seen.get(key) || []).filter((time) => time > since);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now());
    if (recent.length) seen.set(key, recent);
    return allowed;
  };
}
