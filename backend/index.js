import { createApp } from "./app/create-app.js";
import { config } from "./config/index.js";
import { startMaintenance } from "./jobs/maintenance.js";

const app = createApp();
app.listen(config.port, process.env.HOST || "127.0.0.1", () => {
  console.log(
    `AdvDesk API ready on port ${config.port}. Synthetic demo: ${config.demo ? "enabled" : "disabled"}.`,
  );
});
startMaintenance();
