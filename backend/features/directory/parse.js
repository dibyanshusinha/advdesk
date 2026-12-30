/** The request body checked against a schema, or undefined once a 400 has been sent. */
export function parse(schema, req, res) {
  const result = schema.safeParse(req.body);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  res
    .status(400)
    .json({ error: issue.message, field: issue.path.at(-1)?.toString() });
}
