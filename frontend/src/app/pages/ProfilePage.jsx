import { ArrowRight, ArrowUpRight, LogOut, ShieldCheck } from "lucide-react";
import { human, initials } from "../../shared/format.js";
import { Badge } from "../../shared/ui.jsx";
import { api } from "../../shared/api.js";

export function ProfilePage({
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
}) {
  return (
    route === "/profile" && (
      <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">YOUR ACCOUNT</div>
            <h1>A profile you can build on.</h1>
            <p>
              Phone confirmation, identity checks, and professional approval are
              separate.
            </p>
          </div>
          <button className="button" onClick={logout}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
        <div className="detail-columns">
          <section className="panel">
            <div className="profile-heading">
              <span className="avatar large">
                {initials(session.user.name)}
              </span>
              <div>
                <h2>{session.user.name}</h2>
                <Badge>{human(role)}</Badge>
              </div>
            </div>
            {client && session.user.roles?.includes("advocate") && (
              <button
                className="button space-top"
                onClick={async () => {
                  try {
                    install(
                      await api("/account/workspace", "POST", {
                        role: "advocate",
                      }),
                    );
                    refresh();
                  } catch (e) {
                    setError(e.message);
                  }
                }}
              >
                Open my advocate workspace <ArrowRight size={15} />
              </button>
            )}
            {client && !session.user.roles?.includes("advocate") && (
              <div className="soft-box">
                <div>
                  <h3>Also practice as an advocate?</h3>
                  <p>
                    Apply using this same account. Identity and professional
                    review are required before matching.
                  </p>
                  <button
                    className="button"
                    onClick={() =>
                      setDialog({
                        title: "Apply as an advocate",
                        description:
                          "Your existing client matters stay with this account. Complete the advocate profile and submit it for professional review.",
                        submit: "Start advocate application",
                        action: async () => {
                          install(
                            await api("/account/apply-advocate", "POST", {}),
                          );
                          refresh();
                        },
                      })
                    }
                  >
                    Apply as an advocate <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            )}
            {advocate && (
              <button
                className="button space-top"
                onClick={async () => {
                  try {
                    install(
                      await api("/account/workspace", "POST", {
                        role: "client",
                      }),
                    );
                    navigate("/dashboard");
                  } catch (e) {
                    setError(e.message);
                  }
                }}
              >
                Open my client workspace <ArrowRight size={15} />
              </button>
            )}
            <button
              className="button space-top"
              onClick={() =>
                form(
                  "Notification preferences",
                  [
                    {
                      name: "notificationOptIn",
                      label:
                        "Send minimal matter updates through WhatsApp. Authentication consent is separate; no marketing messages.",
                      type: "checkbox",
                      value: profile.notificationOptIn,
                    },
                  ],
                  "/profile",
                  "PATCH",
                )
              }
            >
              Notification preferences
            </button>
            <h4>Identity verification</h4>
            <p>
              Provide a reference to purpose-specific identity or
              representative-authority evidence for authorized manual review. Do
              not enter full identity numbers.
            </p>
            <Badge tone="neutral">
              {human(profile.identityStatus || "Not requested")}
            </Badge>
            <p>
              We request further evidence only where a documented service policy
              requires it. Phone confirmation alone does not verify identity.
            </p>
            <button
              className="button"
              onClick={() =>
                form(
                  "Submit identity evidence reference",
                  [
                    {
                      name: "purpose",
                      label: "Purpose",
                      type: "select",
                      options: [
                        "identity",
                        "representative_authority",
                        "company_authority",
                      ],
                    },
                    {
                      name: "evidenceReference",
                      label: "Evidence reference",
                      required: true,
                      help: "A restricted source/reference for review. Never paste an Aadhaar number.",
                    },
                    {
                      name: "consent",
                      label:
                        "I consent to authorized manual review for this purpose.",
                      type: "checkbox",
                      required: true,
                    },
                  ],
                  "/identity",
                  "POST",
                  "Your evidence reference is kept separate from matter documents and AI.",
                )
              }
            >
              Submit for identity review <ArrowRight size={15} />
            </button>
            {advocate && (
              <>
                <hr />
                <h3>Professional details & practice preferences</h3>
                <p>
                  Matching eligibility requires identity and applicable
                  professional approval. Supporting documents alone do not
                  verify credentials.
                </p>
                <div className="button-row">
                  <Badge tone="neutral">
                    Identity: {human(profile.identityStatus || "Not requested")}
                  </Badge>
                  <Badge tone="neutral">
                    Professional:{" "}
                    {human(profile.professionalStatus || "Not submitted")}
                  </Badge>
                </div>
                <button
                  className="button full space-top"
                  onClick={() =>
                    form(
                      "Update professional profile",
                      [
                        {
                          name: "name",
                          label: "Professional name",
                          value: profile.name || session.user.name,
                          required: true,
                        },
                        {
                          name: "barCouncil",
                          label: "State Bar Council",
                          value: profile.barCouncil,
                          required: true,
                        },
                        {
                          name: "enrolmentNumber",
                          label: "Enrolment reference",
                          value: profile.enrolmentNumber,
                          required: true,
                        },
                        {
                          name: "enrolmentYear",
                          label: "Enrolment year",
                          value: profile.enrolmentYear,
                          type: "number",
                        },
                        {
                          name: "enrolmentEvidence",
                          label: "Enrolment / practice evidence reference",
                          value: profile.enrolmentEvidence,
                        },
                        {
                          name: "practiceEvidence",
                          label:
                            "Certificate of Practice / AIBE evidence reference, where applicable",
                          value: profile.practiceEvidence,
                        },
                        {
                          name: "coverage",
                          label:
                            "Court / geographic coverage (comma separated)",
                          value: profile.coverage?.join(", "),
                        },
                        {
                          name: "categories",
                          label: "Practice categories (comma separated)",
                          value: profile.categories?.join(", "),
                        },
                        {
                          name: "location",
                          label: "Primary location",
                          value: profile.location,
                        },
                        {
                          name: "languages",
                          label: "Languages (comma separated)",
                          value: profile.languages?.join(", "),
                        },
                        {
                          name: "modes",
                          label: "Service modes (comma separated)",
                          value: profile.modes?.join(", ") || "remote",
                        },
                        {
                          name: "services",
                          label: "Services (comma separated)",
                          value:
                            profile.services?.join(", ") || "Advice and review",
                        },
                        {
                          name: "fee",
                          label: "Indicative fee (₹)",
                          type: "number",
                          value: (profile.fee || 0) / 100,
                        },
                        {
                          name: "capacity",
                          label: "Maximum active matters",
                          type: "number",
                          value: profile.capacity || 5,
                        },
                        {
                          name: "paused",
                          label: "Pause new invitations",
                          type: "checkbox",
                          value: profile.paused,
                        },
                      ],
                      "/profile",
                      "PATCH",
                      undefined,
                      (d) => ({
                        ...d,
                        coverage: d.coverage
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                        categories: d.categories
                          .split(",")
                          .map((s) => s.trim()),
                        languages: d.languages.split(",").map((s) => s.trim()),
                        modes: d.modes.split(",").map((s) => s.trim()),
                        services: d.services.split(",").map((s) => s.trim()),
                        fee: Math.round(Number(d.fee) * 100),
                        capacity: Number(d.capacity),
                        enrolmentYear: d.enrolmentYear
                          ? Number(d.enrolmentYear)
                          : undefined,
                      }),
                    )
                  }
                >
                  Edit credentials & preferences
                </button>
                <button
                  className="button primary full space-top"
                  onClick={() =>
                    act(
                      "/profile/submit",
                      {},
                      "POST",
                      "Professional profile submitted for review",
                    )
                  }
                >
                  Submit professional profile for review
                </button>
              </>
            )}
          </section>
          <aside>
            <section className="panel subtle">
              <ShieldCheck size={25} />
              <h3>Your information has a purpose.</h3>
              <p>
                Evidence is reviewed by authorized reviewers. Identity checks do
                not verify allegations or prove the contents of a matter.
              </p>
              {session.demo && (
                <p>
                  <strong>Demo verification — fictional profile.</strong> No
                  official verification has taken place.
                </p>
              )}
            </section>
            <section className="panel">
              <h3>Need account help?</h3>
              <p>
                Changes to phone identity and account recovery require a
                reviewed process.
              </p>
              <button className="text-button" onClick={support}>
                Contact support <ArrowUpRight size={15} />
              </button>
            </section>
          </aside>
        </div>
      </>
    )
  );
}
