import { ZodError } from "zod";
import { HttpError } from "../../database/index.js";

export function errorHandler(error, _req, res, _next) {
  if (error instanceof ZodError)
    return res.status(400).json({
      error: {
        message: error.issues
          .map((issue) => `${issue.path.join(".") || "Input"}: ${issue.message}`)
          .join("; "),
      },
    });
  if (error?.code === "LIMIT_FILE_SIZE")
    return res
      .status(413)
      .json({ error: { message: "Choose a file smaller than 15 MB." } });
  if (error instanceof HttpError)
    return res.status(error.status).json({ error: { message: error.message } });
  if (error?.code?.includes?.("SQLITE_CONSTRAINT"))
    return res.status(409).json({
      error: {
        message: "Another action changed this record. Refresh and try again.",
      },
    });
  console.error(
    "Request failed:",
    error?.name || "Error",
    error?.code || "INTERNAL_ERROR",
  );
  return res.status(500).json({
    error: { message: "This action could not be completed. Please try again." },
  });
}
