/**
 * Enforce the private HTTP boundary before requests reach application routes.
 * Host and origin checks protect this private preview; they are not user authentication.
 * In a codespace, GitHub signs the owner in before forwarding a request to a private
 * port. Its proxy may present the request as localhost or as the forwarded address.
 */
export function localAccess(port, forwardedHost) {
  const local = `127.0.0.1:${port}`;
  const hosts = new Set([local]);
  const origins = new Set([`http://${local}`]);
  if (forwardedHost) {
    const proxied = `localhost:${port}`;
    hosts.add(proxied).add(forwardedHost);
    origins
      .add(`http://${proxied}`)
      .add(`https://${proxied}`)
      .add(`https://${forwardedHost}`);
  }
  return (req, res, next) => {
    if (
      !hosts.has(req.headers.host) ||
      (req.headers.origin && !origins.has(req.headers.origin))
    )
      return res.sendStatus(403);
    next();
  };
}
