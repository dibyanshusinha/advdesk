import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";

export function MetricsPanel() {
  const [metrics, setMetrics] = useState(null);
  useEffect(() => {
    api("/ops/metrics")
      .then(setMetrics)
      .catch(() => {});
  }, []);
  if (!metrics) return null;
  return (
    <section className="panel">
      <h2>Activity from your assigned matters</h2>
      <p>
        {metrics.synthetic ? "Synthetic demo activity." : ""} Timings appear
        only when the corresponding actions were recorded.
      </p>
      <div className="settings-grid">
        {Object.entries(metrics)
          .filter(([key]) => !["scope", "synthetic"].includes(key))
          .map(([key, value]) => (
            <div key={key}>
              <small>{key.replace(/([A-Z])/g, " $1")}</small>
              <strong>
                {value === null ? "No recorded sample" : String(value)}
              </strong>
            </div>
          ))}
      </div>
    </section>
  );
}
