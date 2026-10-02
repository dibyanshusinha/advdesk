import { Plus } from "lucide-react";
import { Schedule } from "../../features/schedule/Schedule.jsx";

export function SchedulePage({
  advocate,
  form,
  matters,
  navigate,
  route,
  session,
}) {
  return (
    route === "/schedule" && (
      <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">MAKE SPACE FOR THE NEXT STEP</div>
            <h1>Your schedule.</h1>
            <p>Consultations and matter dates, recorded together.</p>
          </div>
          {advocate && (
            <button
              className="button primary"
              onClick={() =>
                form(
                  "Offer a consultation slot",
                  [
                    {
                      name: "start",
                      label: "Start",
                      type: "datetime-local",
                      required: true,
                    },
                    {
                      name: "end",
                      label: "End",
                      type: "datetime-local",
                      required: true,
                    },
                  ],
                  "/availability",
                  "POST",
                  undefined,
                  (d) => ({
                    ...d,
                    start: new Date(d.start).toISOString(),
                    end: new Date(d.end).toISOString(),
                  }),
                )
              }
            >
              <Plus size={16} />
              Add availability
            </button>
          )}
        </div>
        <Schedule session={session} matters={matters} navigate={navigate} />
      </>
    )
  );
}
