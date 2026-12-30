/**
 * The client's side: the advocates who fit a prepared matter, and the requests sent to
 * them. Anyone with a matter can see the advocates; the requests need an account. An advocate's contact details come from the server only once they are chosen.
 */
import { useEffect, useState } from "react";
import { AccountSettings } from "./AccountSettings.jsx";
import { client } from "./api.js";
import { AdvocateList } from "./AdvocateList.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { MyRequests } from "./MyRequests.jsx";
import { RequestForm } from "./RequestForm.jsx";
import { SignIn } from "./SignIn.jsx";
import { Tabs } from "./Shell.jsx";
import { readHandoff } from "./case-handoff.js";
import { useAction } from "./use-action.js";

const INTERVIEW = import.meta.env.INTERVIEW_PAGE;

export function CasePage({ options }) {
  const [handoff] = useState(() => readHandoff(options));
  // undefined while loading, null when no request has been sent.
  const [mine, setMine] = useState(() => (client.active() ? undefined : null));
  const [signedIn, setSignedIn] = useState(() => client.active());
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
        if (problem.status === 401) {
          client.end();
          setSignedIn(false);
        }
        if ([401, 404].includes(problem.status)) setMine(null);
        else setFailure(problem);
      });
    };
    load();
    // Someone coming back to the tab wants to see new answers.
    addEventListener("focus", load);
    return () => removeEventListener("focus", load);
  }, [signedIn]);

  const end = run(async () => {
    await client.api("/case", { method: "DELETE" });
    setMine(null);
    setTab("advocates");
  });
  const leave = () => {
    client.end();
    setSignedIn(false);
    setMine(null);
  };
  const account = signedIn && <Account leave={leave} />;
  const send = async (advocate) => {
    setMine(
      await client.api("/case/requests", { body: { advocateId: advocate.id } }),
    );
    setSignedIn(true);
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
  if (!signedIn && !asking && location.hash === "#requests")
    return (
      <SignIn
        role="client"
        onSignedIn={() => {
          setMine(undefined);
          setSignedIn(true);
        }}
      />
    );
  if (!mine && !handoff)
    return (
      <>
        <StartWithMatter />
        {account}
      </>
    );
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
        <MyRequests
          mine={mine}
          setMine={setMine}
          end={end}
          busy={busy}
          options={options}
        />
      </div>
    );
  if (asking)
    return (
      <RequestForm
        advocate={asking}
        matter={matter}
        options={options}
        send={() => send(asking)}
        back={() => {
          setSignedIn(client.active());
          setAsking(undefined);
        }}
        onOtherCase={(found) => {
          setSignedIn(true);
          setMine(found);
          setAsking(undefined);
        }}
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
          <MyRequests
            mine={mine}
            setMine={setMine}
            end={end}
            busy={busy}
            options={options}
          />
          {account}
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

const Account = ({ leave }) => (
  <details id="account">
    <summary>Your account</summary>
    <AccountSettings
      session={client}
      kept="your login, your requests, and your name and phone number"
      leave={leave}
    />
  </details>
);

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
