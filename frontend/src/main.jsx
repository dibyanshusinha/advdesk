/**
 * Browser entry point: mount the React app inside its error and workspace boundaries.
 * The workspace store owns application state; components subscribe through its context.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppErrorBoundary } from "./app/AppErrorBoundary.jsx";
import { App } from "./app/App.jsx";
import { LoginGate } from "./components/LoginGate.jsx";
import { WorkspaceProvider } from "./app/workspace-context.jsx";
import { prepare } from "./shared/api.js";
import "../styles/site.css";
import "../styles/app.css";

await prepare();
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppErrorBoundary>
      <LoginGate>
        <WorkspaceProvider>
          <App />
        </WorkspaceProvider>
      </LoginGate>
    </AppErrorBoundary>
  </StrictMode>,
);
