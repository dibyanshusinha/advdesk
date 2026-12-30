import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AdminPage } from "./AdminPage.jsx";
import { Shell } from "./Shell.jsx";
import "../../styles/site.css";
import "./directory.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Shell title="Admin" wide>
      {(options) => <AdminPage options={options} />}
    </Shell>
  </StrictMode>,
);
