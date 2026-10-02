import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FolderOpen,
  ShieldCheck,
} from "lucide-react";
import { date } from "../../shared/format.js";
import { Logo } from "../../shared/ui.jsx";

export function Login({ onSession, route, startDemo }) {
  const [recovery, setRecovery] = useState(false);
  const params = new URLSearchParams(route.split("?")[1]);
  const [stage, setStage] = useState("phone"),
    [phone, setPhone] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState(""),
    [consent, setConsent] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const request = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api("/auth/otp/request", "POST", {
        phone,
        name,
        role: params.get("role") || "client",
        consent,
      });
      setChallenge(r.challengeId);
      setStage("code");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    setError("");
    try {
      onSession(
        await api("/auth/otp/verify", "POST", { challengeId: challenge, code }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  if (recovery) return <Recovery close={() => setRecovery(false)} />;
  return (
    <div className="login-layout">
      <div className="login-story">
        <div className="eyebrow">YOUR PRIVATE WORKSPACE</div>
        <h1>
          Let’s take it
          <br />
          <em>one step at a time.</em>
        </h1>
        <p>
          Your matters stay with you. Sign in securely using a code delivered
          through WhatsApp.
        </p>
        <div className="login-benefit">
          <ShieldCheck size={21} />
          <span>Authenticated access before sensitive intake is saved.</span>
        </div>
        <div className="login-benefit">
          <FolderOpen size={21} />
          <span>One account, a continuous record for every matter.</span>
        </div>
      </div>
      <form
        className="login-card"
        onSubmit={(e) => {
          e.preventDefault();
          stage === "phone" ? request() : verify();
        }}
      >
        <div className="eyebrow">
          {params.get("role") === "advocate"
            ? "ADVOCATE ONBOARDING"
            : "WELCOME TO ADVDESK"}
        </div>
        <h2>
          {stage === "phone" ? "Sign in with WhatsApp" : "Check your WhatsApp"}
        </h2>
        <p>
          {stage === "phone"
            ? "New here? We’ll create your account after you confirm your number."
            : `Enter the code sent to ${phone}.`}
        </p>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        {stage === "phone" ? (
          <>
            <label>
              Your name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="Full name"
              />
            </label>
            <label>
              WhatsApp number
              <input
                required
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </label>
            <label className="checkbox">
              <input
                required
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I consent to receiving an authentication code through WhatsApp.
                This does not opt me into marketing.
              </span>
            </label>
          </>
        ) : (
          <label>
            Verification code
            <input
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="6-digit code"
            />
          </label>
        )}
        <button className="button primary full" disabled={busy}>
          {busy
            ? "Please wait…"
            : stage === "phone"
              ? "Send WhatsApp code"
              : "Confirm and continue"}
          <ArrowRight size={16} />
        </button>
        {stage === "code" && (
          <div className="button-row">
            <button
              type="button"
              className="text-button"
              onClick={() => setStage("phone")}
            >
              Change number
            </button>
            <button
              type="button"
              className="text-button"
              onClick={request}
              disabled={busy}
            >
              Resend code
            </button>
          </div>
        )}
        <hr />
        <p className="small-text">
          Want to explore first? Try a private sandbox with fictional people and
          sample matters. No WhatsApp code needed.
        </p>
        <button type="button" className="button full" onClick={startDemo}>
          Explore demo <ArrowUpRight size={16} />
        </button>
        <p className="small-text muted">
          If WhatsApp delivery is unavailable, your account is not
          authenticated. Account recovery requires an authorized support review.
        </p>
        <button
          type="button"
          className="text-button"
          onClick={() => setRecovery(true)}
        >
          Can’t use WhatsApp? Request account help <ArrowUpRight size={14} />
        </button>
      </form>
    </div>
  );
}

export function ClientInvitation({ route, session, navigate }) {
  const [info, setInfo] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (session.user.role === "client")
      api(route)
        .then(setInfo)
        .catch((e) => setError(e.message));
  }, [route, session]);
  return (
    <section className="panel">
      <div className="eyebrow">EXISTING MATTER INVITATION</div>
      <h1>Connect your matter.</h1>
      {session.user.role !== "client" ? (
        <p>
          Open your client perspective to review this invitation. In the demo,
          select the intended fictional client above.
        </p>
      ) : (
        <>
          {error && (
            <div role="alert" className="alert error">
              {error}
            </div>
          )}
          {info && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const r = await api(route + "/accept", "POST", {
                    consent: true,
                  });
                  navigate("/matters/" + r.matter.id);
                } catch (e) {
                  setError(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h2>{info.invitation.brief?.title}</h2>
              <p>
                Prepared by {info.invitation.advocateName}. Invitation expires{" "}
                {date(info.invitation.expiresAt)}.
              </p>
              <p>{info.notice}</p>
              <label className="checkbox">
                <input type="checkbox" required />
                <span>
                  This is my matter. I consent to linking it to my authenticated
                  account and sharing it with this advocate.
                </span>
              </label>
              <button className="button primary" disabled={busy}>
                {busy ? "Connecting…" : "Accept invitation"}
                <ArrowRight size={16} />
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

export function MfaPrompt({ onSession, logout }) {
  const [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="verification-screen">
      <Logo />
      <form
        className="login-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            onSession(await api("/auth/mfa", "POST", { code }));
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="eyebrow">OPERATIONS ACCOUNT SECURITY</div>
        <h2>Confirm your authenticator code.</h2>
        <p>
          Additional verification is required to open your privileged workspace.
        </p>
        <label>
          Authenticator code
          <input
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        <button className="button primary full" disabled={busy}>
          {busy ? "Verifying…" : "Verify and continue"}
          <ShieldCheck size={16} />
        </button>
        <button
          type="button"
          className="text-button space-top"
          onClick={logout}
        >
          Sign out
        </button>
      </form>
    </div>
  );
}

export function Recovery({ close }) {
  const [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="recovery-screen">
      <form
        className="login-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const fd = new FormData(e.currentTarget);
          try {
            setResult(
              await api("/auth/recovery", "POST", {
                name: fd.get("name"),
                phone: fd.get("phone"),
                reason: fd.get("reason"),
                consent: fd.has("consent"),
              }),
            );
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <button type="button" className="back-link" onClick={close}>
          <ArrowLeft size={15} />
          Back to sign in
        </button>
        <div className="eyebrow">ACCOUNT SUPPORT</div>
        <h2>A path back to your workspace.</h2>
        {result ? (
          <div role="status">
            <div className="soft-box">
              <CheckCircle2 size={20} />
              <p>{result.message}</p>
            </div>
            <p>
              Your support reference: <strong>{result.reference}</strong>
            </p>
            <p>
              Support review does not authenticate you or grant access to
              account records. Keep this reference for follow-up.
            </p>
          </div>
        ) : (
          <>
            <p>
              Tell us if WhatsApp is unavailable or you need help recovering
              access. Do not include passwords, verification codes, or identity
              numbers.
            </p>
            <label>
              Your name
              <input required name="name" autoComplete="name" />
            </label>
            <label>
              Account phone number
              <input
                required
                name="phone"
                type="tel"
                placeholder="+919876543210"
                autoComplete="tel"
                pattern="\+[1-9][0-9]{7,14}"
              />
            </label>
            <label>
              What do you need help with?
              <textarea required minLength={10} name="reason" rows={4} />
            </label>
            <label className="checkbox">
              <input required type="checkbox" name="consent" />
              <span>
                I consent to a support review of this account access request.
              </span>
            </label>
            {error && (
              <div className="alert error" role="alert">
                {error}
              </div>
            )}
            <button className="button primary full" disabled={busy}>
              {busy ? "Saving your request…" : "Request account help"}
              <ArrowRight size={16} />
            </button>
          </>
        )}
      </form>
    </div>
  );
}
