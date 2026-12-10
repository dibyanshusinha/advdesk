/**
 * Load backend environment settings from env/.env.
 * Keep credentials on the server; browser configuration must use public VITE_* values.
 */
import dotenv from "dotenv";

// Process environment wins over the shared local configuration.
dotenv.config({
  path: new URL("../../env/.env", import.meta.url),
  quiet: true,
});
