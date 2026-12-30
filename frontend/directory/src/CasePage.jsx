/**
 * The client's side: the advocates who fit a prepared matter, and the requests sent to
 * them. An advocate's contact details come from the server only once they are chosen.
 */
import { useEffect, useState } from "react";
import { client } from "./api.js";
import { AdvocateList } from "./AdvocateList.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { MyRequests } from "./MyRequests.jsx";
import { RequestForm } from "./RequestForm.jsx";
import { Tabs } from "./Shell.jsx";
import { readHandoff } from "./case-handoff.js";
import { useAction } from "./use-action.js";

const INTERVIEW = import.meta.env.INTERVIEW_PAGE;

export function CasePage({ options }) {
  const [handoff] = useState(() => readHandoff(options));
  // undefined while loading, null when no request has been sent.
  const [mine, setMine] = useState(() => (client.active() ? undefined : null));
  const [tab, setTab] = useState(() =>
    handoff && location.hash !== "#requests" ? "advocates" : "requests",
  );
  const [asking, setAsking] = useState();
  const [failure, setFailure] = useState();
  const { busy, error, run } = useAction();

  useEffect(() => {
    const load = () => {
      if (!client.active()) return;
      client.api("/case").then(setMine, (problem) => {
        if (problem.status === 404) {
          client.end();
          setMine(null);
        } else setFailure(problem);
      });
    };
    load();
    // Someone coming back to the tab wants to see new answers.
    addEventListener("focus", load);
    return () => removeEventListener("focus", load);
  }, []);

  const end = run(async () => {
    await client.api("/case", { method: "DELETE" });
    client.end();
    setMine(null);
    setTab("advocates");
  });
  const send = async (advocate) => {
    setMine(
      await client.api("/case/requests", { body: { advocateId: advocate.id } }),
    );
    setAsking(undefined);
    setTab("requests");
    scrollTo(0, 0);
  };
  const ask = (advocate) =>
    mine ? run(() => send(advocate))() : setAsking(advocate);

  if (mine === undefined)
    return failure ? (
      <ErrorText error={failure} />
    ) : (
      <p role="status">Loading…</p>
    );
  if (!mine && !handoff) return <StartWithMatter />;
  const matter = handoff || mine;
  if (
    mine &&
    handoff?.practice &&
    (mine.practice !== handoff.practice ||
      (handoff.place && mine.place !== handoff.place))
  )
    return (
      <div className="card" id="other-case">
        <h1>You have another case open</h1>
        <p>
          You sent requests for {mine.practice.toLowerCase()} in {mine.place}.
          End that case to look for an advocate for this one. Ending it deletes
          its requests and your details.
        </p>
        <button className="primary" disabled={busy} onClick={end}>
          End it and go on with this matter
        </button>
        <ErrorText error={error} />
        <MyRequests mine={mine} setMine={setMine} end={end} busy={busy} />
      </div>
    );
  if (asking)
    return (
      <RequestForm
        advocate={asking}
        matter={matter}
        options={options}
        send={() => send(asking)}
        back={() => setAsking(undefined)}
      />
    );
  return (
    <>
      <p>
        <a href={`${INTERVIEW}#matter`}>← Back to your matter</a>
      </p>
      {mine && (
        <Tabs
          tabs={{
            advocates: "Advocates",
            requests: `My requests (${mine.requests.length})`,
          }}
          tab={tab}
          setTab={setTab}
        />
      )}
      <ErrorText error={error} />
      {mine && (
        <div hidden={tab !== "requests"}>
          <MyRequests mine={mine} setMine={setMine} end={end} busy={busy} />
        </div>
      )}
      <div hidden={!!mine && tab !== "advocates"}>
        <AdvocateList
          options={options}
          matter={mine || matter}
          fixed={!!mine}
          requests={mine?.requests || []}
          ask={ask}
          busy={busy}
        />
      </div>
    </>
  );
}

const StartWithMatter = () => (
  <div className="card">
    <h1>Start with your case</h1>
    <p>
      Tell AdvDesk what happened first. Once your matter is ready, you can see
      the advocates who fit it and send them a request.
    </p>
    <a className="button primary" href={INTERVIEW}>
      Tell AdvDesk about your case
    </a>
  </div>
);
