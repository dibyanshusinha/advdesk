/**
 * Enforce the local-only HTTP boundary before requests reach application routes.
 * Host and origin checks protect this private preview; they are not user authentication.
 */
export function localAccess(port) {
  const host = `127.0.0.1:${port}`;
  return (req, res, next) => {
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== `http://${host}`)
    )
      return res.sendStatus(403);
    next();
  };
}
