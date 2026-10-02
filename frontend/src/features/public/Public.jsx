import { Logo } from "../../shared/ui.jsx";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Login } from "../auth/AuthPages.jsx";
import {
  categories,
  categoryName,
  categoryValues,
} from "../../shared/format.js";

export function Public({
  route,
  navigate,
  login,
  startDemo,
  busy,
  onSession,
  error,
}) {
  const isSignIn = route.startsWith("/signin"),
    isAdvocate = route === "/advocates",
    problem = route.startsWith("/problems/")
      ? decodeURIComponent(route.split("/")[2])
      : null;
  return (
    <div className="public">
      <header className="public-header">
        <button className="logo-button" onClick={() => navigate("/")}>
          <Logo />
        </button>
        <nav>
          <a href="/#how-it-works">How it works</a>
          <a href="/#what-we-help-with">What we help with</a>
          <button
            className={isAdvocate ? "selected" : ""}
            onClick={() => navigate("/advocates")}
          >
            For advocates
          </button>
        </nav>
        <div>
          <button
            className="text-button"
            onClick={() => login("client", "/dashboard")}
          >
            Sign in
          </button>
          <button
            className="button primary"
            onClick={() =>
              login(
                isAdvocate ? "advocate" : "client",
                isAdvocate ? "/profile" : "/new",
              )
            }
          >
            {isAdvocate ? "Join AdvDesk" : "Get started"}
            <ArrowUpRight size={15} />
          </button>
        </div>
      </header>
      {error && <div className="public-error alert error">{error}</div>}
      {isSignIn ? (
        <Login onSession={onSession} route={route} startDemo={startDemo} />
      ) : (
        <>
          <section className="hero">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="tiny-dot" /> A CLEARER WAY FORWARD
              </div>
              <h1>
                {isAdvocate ? (
                  <>
                    More clarity.
                    <br />
                    Better prepared
                    <br />
                    <em>professional work.</em>
                  </>
                ) : problem ? (
                  <>
                    A next step for
                    <br />
                    <em>{categoryName(problem).toLowerCase()}.</em>
                  </>
                ) : (
                  <>
                    Legal matters.
                    <br />
                    Human support.
                    <br />
                    <em>A clear next step.</em>
                  </>
                )}
              </h1>
              <p>
                {isAdvocate
                  ? "Receive relevant matters, define your scope, and keep your clients informed. A considered workspace for independent advocates."
                  : "Whatever brought you here, you don’t have to organize it alone. Bring your facts, documents, and professional support together in one private workspace."}
              </p>
              <div className="hero-buttons">
                <button
                  className="button primary large-button"
                  onClick={() =>
                    login(
                      isAdvocate ? "advocate" : "client",
                      isAdvocate
                        ? "/profile"
                        : `/new${problem ? "?category=" + problem : ""}`,
                    )
                  }
                >
                  {isAdvocate
                    ? "Create your advocate profile"
                    : "Tell us what happened"}
                  <ArrowRight size={18} />
                </button>
                <button
                  className="button large-button"
                  disabled={busy}
                  onClick={startDemo}
                >
                  {busy ? "Preparing your demo…" : "Explore demo"}
                  <ArrowUpRight size={17} />
                </button>
              </div>
              <div className="hero-note">
                <ShieldCheck size={16} />
                {isAdvocate
                  ? "Source-backed professional review before matching"
                  : "Your information is private. Start at your own pace."}
              </div>
            </div>
            <div
              className="hero-art"
              aria-label="Illustration of an organized matter workspace"
            >
              <div className="art-grid" />
              <div className="paper-back" />
              <div className="paper">
                <div className="paper-top">
                  <span className="mini-brand">YOUR MATTER, IN ORDER</span>
                  <span className="avatar small">
                    <Check size={14} />
                  </span>
                </div>
                <h2>
                  From uncertainty
                  <br />
                  to a next step.
                </h2>
                <p>A place for the things that matter.</p>
                <div className="paper-line">
                  <span className="paper-icon">
                    <FileText size={19} />
                  </span>
                  <div>
                    <strong>The whole picture</strong>
                    <small>Your facts and documents, together</small>
                  </div>
                  <Check size={16} />
                </div>
                <div className="paper-line">
                  <span className="paper-icon">
                    <Users size={19} />
                  </span>
                  <div>
                    <strong>The right conversation</strong>
                    <small>An independent professional perspective</small>
                  </div>
                  <Check size={16} />
                </div>
                <div className="paper-line">
                  <span className="paper-icon">
                    <ArrowUpRight size={19} />
                  </span>
                  <div>
                    <strong>A clear next step</strong>
                    <small>Know what happens and who helps</small>
                  </div>
                  <Check size={16} />
                </div>
                <div className="paper-footer">
                  <span className="tiny-dot" /> A little more clarity. Every
                  step.
                </div>
              </div>
              <div className="floating-note">
                <span>
                  <CheckCircle2 size={20} />
                </span>
                <div>
                  <strong>One continuous record.</strong>
                  <small>Even when your matter evolves.</small>
                </div>
              </div>
              <div className="art-caption">
                ILLUSTRATIVE WORKSPACE · NO LEGAL OUTCOME PROMISED
              </div>
            </div>
          </section>
          <section className="intro-strip">
            <span>A NEW PROBLEM</span>
            <span>AN EXISTING CASE</span>
            <span>A QUESTION YOU CAN’T CLASSIFY</span>
            <span>ONE WORKSPACE</span>
          </section>
          <section className="public-section" id="how-it-works">
            <div className="section-heading">
              <div>
                <div className="eyebrow">
                  LESS UNCERTAINTY. MORE UNDERSTANDING.
                </div>
                <h2>
                  {isAdvocate
                    ? "Your practice, with a clearer process."
                    : "A little structure can change a lot."}
                </h2>
              </div>
              <p>
                From the first account to the next action,
                <br />
                your matter stays connected.
              </p>
            </div>
            <div className="steps">
              {(isAdvocate
                ? [
                    [
                      "Build your profile",
                      "Tell us about your practice, service preferences, credentials, and capacity.",
                    ],
                    [
                      "Review prepared matters",
                      "Receive client-selected invitations and check conflicts before agreeing a scope.",
                    ],
                    [
                      "Keep work moving",
                      "Publish assessments, organize documents, and keep the next action visible.",
                    ],
                  ]
                : [
                    [
                      "Tell your story",
                      "Describe what happened in your own words. You don’t need to know the legal category.",
                    ],
                    [
                      "Agree the right support",
                      "Review available advocates and explicitly choose whom to approach. Agree scope and fees together.",
                    ],
                    [
                      "Know what comes next",
                      "Keep documents, professional reviews, tasks, and updates in one shared record.",
                    ],
                  ]
              ).map(([title, text], i) => (
                <div className="step" key={title}>
                  <span>0{i + 1}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </section>
          <section
            className="public-section categories-section"
            id="what-we-help-with"
          >
            <div className="eyebrow">START WHERE YOU ARE</div>
            <h2>Your matter doesn’t need to fit a box.</h2>
            <p>
              New problems, ongoing cases, overlapping issues — there’s a place
              to start.
            </p>
            <div className="category-grid">
              {categories.map((c, i) => (
                <button
                  onClick={() => navigate("/problems/" + categoryValues[i])}
                  key={c}
                >
                  {c}
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </div>
            <div className="entry-links">
              <button onClick={() => login("client", "/new?existing=advocate")}>
                I already have a lawyer <ArrowRight size={16} />
              </button>
              <button onClick={() => login("client", "/new?existing=case")}>
                I have an existing case <ArrowRight size={16} />
              </button>
            </div>
            <p className="coverage-note">
              Universal intake and matter organization. Professional
              availability depends on your needs and the advocates available.
              Legal pathways and deadlines require professional review.
            </p>
          </section>
          <section className="public-cta">
            <div>
              <div className="eyebrow">MAKE YOUR NEXT STEP A CLEARER ONE</div>
              <h2>Let’s start with what happened.</h2>
              <p>
                Explore a private demo with fictional matters and all three
                perspectives.
              </p>
            </div>
            <button
              className="button light large-button"
              onClick={startDemo}
              disabled={busy}
            >
              Explore the working demo <ArrowUpRight size={19} />
            </button>
          </section>
        </>
      )}
      <footer className="public-footer">
        <div className="footer-brand">
          <Logo />
          <span className="footer-tagline">Clarity for every next step.</span>
        </div>
        <span className="footer-disclaimer">
          Professional advice is provided by independent advocates.
        </span>
      </footer>
    </div>
  );
}
