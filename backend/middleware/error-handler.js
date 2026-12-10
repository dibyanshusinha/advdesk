/**
 * Final Express error boundary: turn parsing and request failures into bounded responses.
 * Detailed provider payloads and private application data must not reach the browser;
 * the full error is logged locally so failures can be diagnosed.
 */
export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large")
    return res
      .status(413)
      .json({ error: "The request exceeds the supported size." });
  if (error.type === "entity.parse.failed")
    return res
      .status(400)
      .json({ error: "The request must contain valid JSON." });
  console.error("Unhandled request failure:", error);
  res.status(500).json({ error: "The request could not be completed." });
}
