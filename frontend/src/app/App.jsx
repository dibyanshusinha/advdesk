import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  RotateCcw,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { Logo, Modal } from "../shared/ui.jsx";
import { Public } from "../features/public/Public.jsx";
import { ClientInvitation, MfaPrompt } from "../features/auth/AuthPages.jsx";
import { Intake } from "../features/intake/Intake.jsx";
import { Operations } from "../features/operations/Operations.jsx";
import { api, setCsrfToken } from "../shared/api.js";
import { human, initials } from "../shared/format.js";
import { DashboardPage } from "./pages/DashboardPage.jsx";
import { MatterPage } from "./pages/MatterPage.jsx";
import { UpdatesPage } from "./pages/UpdatesPage.jsx";
import { SchedulePage } from "./pages/SchedulePage.jsx";
import { ProfilePage } from "./pages/ProfilePage.jsx";
function App() {
  const [session, setSession] = useState(null),
    [boot, setBoot] = useState(true),
    [route, setRoute] = useState(location.pathname + location.search),
    [dashboard, setDashboard] = useState({
      matters: [],
      invitations: [],
      notifications: [],
    }),
    [detail, setDetail] = useState(null),
    [tab, setTab] = useState("Overview"),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("All matters"),
    [dialog, setDialog] = useState(null),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mobile, setMobile] = useState(false),
    [profile, setProfile] = useState({}),
    [reviews, setReviews] = useState({}),
    [settings, setSettings] = useState({}),
    [version, setVersion] = useState(0);
  const notify = (message) => {
    setToast(message);
    setTimeout(() => setToast(""), 6000);
  };
  const navigate = (path) => {
    history.pushState(null, "", path);
    setRoute(path);
    setDetail(null);
    setTab("Overview");
    setMobile(false);
    setError("");
    window.scrollTo(0, 0);
  };
  const install = (s) => {
    setDashboard({
      matters: [],
      invitations: [],
      notifications: [],
    });
    setDetail(null);
    setProfile({});
    setReviews({});
    setSettings({});
    setCsrfToken(s.csrf);
    setSession(s);
  };
  useEffect(() => {
    api("/session")
      .then((s) => {
        if (s.user) {
          install(s);
          if (["/", "/signin"].includes(location.pathname))
            navigate("/dashboard");
        }
      })
      .catch(() => {})
      .finally(() => setBoot(false));
    const pop = () => setRoute(location.pathname + location.search);
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!session || session.mfaRequired) return;
    let current = true;
    setError("");
    api("/dashboard")
      .then((r) => current && setDashboard(r))
      .catch((e) => current && setError(e.message));
    if (route.startsWith("/matters/"))
      api(route)
        .then((r) => current && setDetail(r))
        .catch((e) => current && setError(e.message));
    if (route === "/profile")
      api("/profile")
        .then((r) => current && setProfile(r.profile || r))
        .catch((e) => current && setError(e.message));
    if (route === "/operations") {
      api("/ops/reviews")
        .then((r) => current && setReviews(r))
        .catch((e) => current && setError(e.message));
      api("/ops/settings")
        .then((r) => current && setSettings(r.settings || r))
        .catch(() => {});
    }
    return () => {
      current = false;
    };
  }, [session, route, version]);
  useEffect(() => {
    if (!session || session.mfaRequired) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !dialog && !busy)
        setVersion((v) => v + 1);
    }, 30000);
    const reconnect = () => {
      if (!dialog && !busy) setVersion((v) => v + 1);
    };
    window.addEventListener("online", reconnect);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", reconnect);
    };
  }, [session, dialog, busy]);
  useEffect(() => {
    if (
      !session ||
      session.user.role !== "client" ||
      !route.startsWith("/matters/") ||
      tab !== "Team & scope"
    )
      return;
    let current = true;
    api(`${route}/matches`)
      .then((r) => {
        if (current)
          setDetail((d) =>
            d
              ? {
                  ...d,
                  matches: r.candidates,
                  matchMessage: r.message,
                }
              : d,
          );
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [session, route, tab, version]);
  const refresh = () => setVersion((v) => v + 1);
  const perform = async (fn, message = "Saved") => {
    setBusy(true);
    setError("");
    try {
      const r = await fn();
      notify(message);
      refresh();
      return r;
    } catch (e) {
      setError(e.message);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  const act = (path, data, method = "POST", message = "Saved") =>
    perform(() => api(path, method, data), message).catch(() => {});
  const form = (title, fields, path, method = "POST", description, transform) =>
    setDialog({
      title,
      fields,
      description,
      action: async (data) => {
        await api(path, method, transform ? transform(data) : data);
        refresh();
        notify("Saved successfully");
      },
    });
  const startDemo = async () => {
    setBusy(true);
    setError("");
    try {
      install(await api("/demo/start", "POST", {}));
      navigate("/dashboard");
      notify("Your private demo is ready. Use sample information only.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const switchRole = async (id) => {
    try {
      install(
        await api("/demo/switch", "POST", {
          userId: id,
        }),
      );
      navigate(route.startsWith("/client-invitations/") ? route : "/dashboard");
    } catch (e) {
      setError(e.message);
    }
  };
  const support = () =>
    form(
      "How can we help?",
      [
        {
          name: "subject",
          label: "Subject",
          required: true,
        },
        {
          name: "text",
          label: "Tell us what you need",
          type: "textarea",
          required: true,
        },
      ],
      "/support",
      "POST",
      "Your request will be saved for the operations team. Please avoid identity numbers.",
    );
  const logout = async () => {
    await api("/auth/logout", "POST", {});
    setSession(null);
    setCsrfToken("");
    navigate("/");
  };
  const login = (role = "client", next = "/new") =>
    navigate(`/signin?role=${role}&next=${encodeURIComponent(next)}`);
  const m = detail?.matter;
  const workflow = Array.isArray(detail?.workflow)
    ? detail.workflow.at(-1)
    : detail?.workflow;
  const role = session?.user.role;
  const client = role === "client",
    advocate = role === "advocate",
    ops = role === "ops";
  const matters = dashboard.matters || [];
  const matchedMatters = matters.filter(
    (x) =>
      (x.title + " " + (x.categories || []).join(" "))
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All matters" ||
        (filter === "Closed" ? x.status === "CLOSED" : x.status !== "CLOSED")),
  );
  if (boot)
    return (
      <div className="loading-screen">
        <Logo />
        <span className="spinner" />
        Opening your workspace…
      </div>
    );
  if (!session)
    return (
      <>
        <Public
          route={
            route.startsWith("/client-invitations/")
              ? `/signin?role=client&next=${encodeURIComponent(route)}`
              : route
          }
          navigate={navigate}
          login={login}
          startDemo={startDemo}
          busy={busy}
          onSession={(s) => {
            install(s);
            navigate(
              (route.startsWith("/client-invitations/")
                ? route
                : new URLSearchParams(route.split("?")[1]).get("next")) ||
                "/dashboard",
            );
          }}
          error={error}
        />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  if (session.mfaRequired)
    return <MfaPrompt onSession={install} logout={logout} />;
  const matterFormFields = [
    ...(!client
      ? [
          {
            name: "correctionReason",
            label: "Reason for correcting the intake",
            required: true,
          },
        ]
      : []),
    {
      name: "title",
      label: "Matter title",
      value: m?.title,
      required: true,
    },
    {
      name: "narrative",
      label: "Your account of what happened",
      type: "textarea",
      value: m?.narrative,
      required: true,
    },
    {
      name: "objective",
      label: "What would you like to achieve?",
      type: "textarea",
      value: m?.objective,
      required: true,
    },
    {
      name: "categories",
      label: "Categories (comma separated; anything is accepted)",
      value: (m?.categories || []).join(", "),
    },
    {
      name: "location",
      label: "Relevant location / jurisdiction",
      value: m?.location,
    },
    {
      name: "language",
      label: "Preferred language",
      value: m?.language,
    },
    {
      name: "urgency",
      label: "Immediate concerns",
      value: m?.urgency,
    },
  ];
  const newTask = () =>
    form(
      "Create a task",
      [
        {
          name: "title",
          label: "What needs to happen?",
          required: true,
        },
        {
          name: "ownerId",
          label: "Who is responsible?",
          type: "select",
          options: [
            {
              value: m.clientId,
              label: "Client",
            },
            {
              value: session.user.id,
              label: "Me",
            },
            ...(detail?.assignments || [])
              .filter((a) => a.status === "ACTIVE")
              .map((a) => ({
                value: a.advocateId,
                label: "Assigned advocate",
              })),
          ],
        },
        {
          name: "dueDate",
          label: "Due date",
          type: "date",
          required: true,
        },
        {
          name: "dependsOn",
          label: "Dependencies",
          type: "select",
          options: [
            {
              value: "",
              label: "No dependency",
            },
            ...(detail?.tasks || []).map((t) => ({
              value: t.id,
              label: t.title,
            })),
          ],
        },
      ],
      `${route}/tasks`,
      "POST",
      "Advocates determine professional deadlines. Dates here are coordination records.",
      (d) => ({
        ...d,
        dependsOn: d.dependsOn ? [d.dependsOn] : [],
      }),
    );
  const scopeForm = () =>
    form(
      "Propose a review engagement",
      [
        {
          name: "scope",
          label: "Scope of professional work",
          type: "textarea",
          required: true,
        },
        {
          name: "exclusions",
          label: "What is excluded?",
          type: "textarea",
          required: true,
        },
        {
          name: "responseDays",
          label: "Agreed response window (days)",
          type: "number",
          value: 3,
          required: true,
        },
        {
          name: "professionalFee",
          label: "Professional fee (₹)",
          type: "number",
          value: 2500,
          required: true,
        },
        {
          name: "platformFee",
          label: "Platform service fee (₹)",
          type: "number",
          value: 250,
          required: true,
        },
        {
          name: "cancellationTerms",
          label: "Cancellation and refund terms",
          type: "textarea",
          required: true,
        },
      ],
      `${route}/engagements`,
      "POST",
      "The client must accept this exact scope and fee before an engagement is established.",
      (d) => ({
        ...d,
        responseDays: Number(d.responseDays),
        professionalFee: Math.round(Number(d.professionalFee) * 100),
        platformFee: Math.round(Number(d.platformFee) * 100),
      }),
    );
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <button className="logo-button" onClick={() => navigate("/dashboard")}>
          <Logo />
        </button>
        <div className="workspace-label">
          {ops
            ? "OPERATIONS"
            : advocate
              ? "ADVOCATE WORKSPACE"
              : "YOUR WORKSPACE"}
        </div>
        <nav>
          {[
            [LayoutDashboard, "Overview", "/dashboard"],
            [FolderOpen, client ? "My matters" : "Matters", "/matters"],
            [CalendarDays, "Schedule", "/schedule"],
            [Bell, "Updates", "/updates"],
            ...(ops ? [[ShieldCheck, "Operations", "/operations"]] : []),
          ].map(([Icon, label, path]) => (
            <button
              key={path}
              className={
                "nav-link " +
                (route === path ||
                (path === "/matters" && route.startsWith("/matters/"))
                  ? "active"
                  : "")
              }
              onClick={() => navigate(path)}
            >
              <Icon size={19} />
              {label}
              {label === "Updates" && dashboard.notifications?.length > 0 && (
                <span className="nav-count">
                  {dashboard.notifications.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="care-card">
            <div className="care-icon">
              <HeartHandshake size={22} />
            </div>
            <h4>A little clarity helps.</h4>
            <p>We’re here when you need a hand with your workspace.</p>
            <button onClick={support}>
              Contact support <ArrowUpRight size={15} />
            </button>
          </div>
          <button className="nav-link" onClick={() => navigate("/profile")}>
            <Settings size={19} />
            Profile & settings
          </button>
          <button className="account" onClick={() => navigate("/profile")}>
            <span className="avatar">{initials(session.user.name)}</span>
            <span>
              <strong>{session.user.name}</strong>
              <small>{human(role)} account</small>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Menu size={22} />
          </button>
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />
            <span>
              {route.startsWith("/matters/")
                ? "Matter detail"
                : route.split("?")[0] === "/new"
                  ? "New matter"
                  : human(route.slice(1)) || "Overview"}
            </span>
          </div>
          <div className="topbar-actions">
            <span className="private">
              <ShieldCheck size={14} />
              Private workspace
            </span>
            <button
              className="icon-button"
              aria-label="Notifications"
              onClick={() => navigate("/updates")}
            >
              <Bell size={19} />
              {dashboard.notifications?.length > 0 && <i />}
            </button>
            <span className="avatar small">{initials(session.user.name)}</span>
          </div>
        </header>
        {session.demo && (
          <div className="demo-bar">
            <span>
              <span className="demo-dot" />
              <strong>Interactive demo</strong>
              <span className="demo-copy">
                {" "}
                · Fictional people, sample matters. Your own private sandbox.
              </span>
            </span>
            <div>
              <label className="sr-only" htmlFor="persona">
                Demo perspective
              </label>
              <select
                id="persona"
                value={session.user.id}
                onChange={(e) => switchRole(e.target.value)}
              >
                {["client", "advocate", "ops"].map((r) => (
                  <optgroup key={r} label={human(r) + " perspective"}>
                    {(session.personas || [])
                      .filter((p) => p.role === r)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {human(r)}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                aria-label="Reset demo"
                title="Reset this demo"
                onClick={() =>
                  setDialog({
                    title: "Start this demo again?",
                    description:
                      "This resets only your private sandbox, including matters you created. Other visitors and live records are unaffected.",
                    submit: "Reset my demo",
                    action: async () => {
                      install(await api("/demo/reset", "POST", {}));
                      navigate("/dashboard");
                    },
                  })
                }
              >
                <RotateCcw size={14} />
              </button>
              <button
                onClick={() =>
                  setDialog({
                    title: "Explore the whole journey",
                    content: (
                      <div className="walkthrough">
                        <p>
                          Use the perspective selector above to move between
                          fictional people. Changes remain in the same private
                          sandbox.
                        </p>
                        {[
                          "New issue: create a matter → shortlist → choose an advocate → switch to that advocate → accept → propose scope → switch to the client → accept and try payment.",
                          "Existing case: open a matter → Documents → upload a sample order → Timeline → record an event → Tasks → create a next action.",
                          "Rematch: select an advocate → switch to that advocate and decline → return to the client → see the refreshed shortlist.",
                          "Payment recovery: accept a scope → create checkout → simulate failure → retry → captured → request partial refund → Operations approves and confirms.",
                        ].map((s, i) => (
                          <p key={i}>
                            <strong>0{i + 1}</strong> {s}
                          </p>
                        ))}
                      </div>
                    ),
                  })
                }
              >
                Demo guide <ArrowUpRight size={13} />
              </button>
            </div>
          </div>
        )}
        <main>
          {error && (
            <div className="alert error" role="alert">
              {String(error)}
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}
          <DashboardPage
            {...{
              advocate,
              client,
              dashboard,
              filter,
              form,
              matchedMatters,
              matters,
              navigate,
              ops,
              refresh,
              route,
              search,
              session,
              setDialog,
              setFilter,
              setSearch,
            }}
          />
          {route.startsWith("/client-invitations/") && (
            <ClientInvitation
              route={route}
              session={session}
              navigate={navigate}
            />
          )}
          {route.split("?")[0] === "/new" && (
            <Intake
              api={api}
              role={role}
              onCreated={(id, claimPath) => {
                refresh();
                navigate("/matters/" + id);
                if (claimPath)
                  setDialog({
                    title: "Client invitation prepared",
                    description:
                      "No message has been sent. Share this private link with the intended client through an authorized channel. The client must authenticate and consent.",
                    content: (
                      <div>
                        <p className="prose">{location.origin + claimPath}</p>
                        <button
                          className="button"
                          onClick={() => {
                            navigate(claimPath);
                            setDialog(null);
                          }}
                        >
                          Open invitation link <ArrowUpRight size={15} />
                        </button>
                      </div>
                    ),
                  });
              }}
              onCancel={() => navigate("/dashboard")}
            />
          )}
          <MatterPage
            {...{
              act,
              advocate,
              busy,
              client,
              detail,
              form,
              m,
              matterFormFields,
              navigate,
              newTask,
              notify,
              ops,
              refresh,
              role,
              route,
              scopeForm,
              session,
              setDetail,
              setDialog,
              setError,
              setTab,
              tab,
              workflow,
            }}
          />
          <UpdatesPage
            {...{
              dashboard,
              navigate,
              route,
              setDialog,
            }}
          />
          <SchedulePage
            {...{
              advocate,
              form,
              matters,
              navigate,
              route,
              session,
            }}
          />
          <ProfilePage
            {...{
              act,
              advocate,
              client,
              form,
              install,
              logout,
              navigate,
              profile,
              refresh,
              role,
              route,
              session,
              setDialog,
              setError,
              support,
            }}
          />
          {route === "/operations" && ops && (
            <Operations
              reviews={reviews}
              settings={settings}
              dashboard={dashboard}
              form={form}
              act={act}
              session={session}
              refresh={refresh}
            />
          )}
        </main>
        <footer className="app-footer">
          <div className="footer-brand">
            <Logo />
            <span className="footer-tagline">Clarity for every next step.</span>
          </div>
          <button onClick={support}>
            Help & support <ArrowUpRight size={13} />
          </button>
        </footer>
      </div>
      {dialog && <Modal dialog={dialog} close={() => setDialog(null)} />}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
export default App;
