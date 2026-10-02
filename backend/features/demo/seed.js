import { insert, update } from "../../../database/index.js";
import { createSampleDocument, createSampleImage } from "../documents/index.js";
import { createMatter } from "../domain/index.js";
import { applyPaymentStatus, applyRefundStatus } from "../payments/index.js";
export async function seedSandbox(sandbox) {
    if (process.env.NODE_ENV === "production" || sandbox === "live")
        throw new Error("Synthetic seed is disabled in production and live accounts");
    const user = (name, role) => insert("user", sandbox, {
        name,
        role,
        roles: [role],
        synthetic: true,
        active: true,
        phoneVerified: true,
        identityStatus: "VERIFIED",
        contact: `${name.toLowerCase().replace(/[^a-z]/g, "")}@example.invalid`,
        verificationLabel: "Demo verification — fictional profile",
    });
    const ops = user("Samira Demo · Operations", "ops");
    const clients = [
        "Anaya",
        "Kiran",
        "Dev",
        "Meera",
        "Nikhil",
        "Tara",
        "Rohan",
        "Zoya",
        "Isha",
        "Aman",
    ].map((n) => user(`${n} Demo`, "client"));
    const areas = [
        ["Property", "Civil"],
        ["Employment", "Business"],
        ["Consumer", "Contract"],
        ["Family", "Civil"],
        ["Criminal", "Civil"],
        ["Business", "Contract"],
        ["Intellectual property", "Business"],
        ["Tax", "Regulatory"],
        ["Civil", "Property"],
        ["General", "Unclassified"],
        ["Property", "Consumer"],
        ["Employment", "Contract"],
        ["Family", "General"],
        ["Criminal", "Business"],
        ["General", "Civil"],
    ];
    const locations = [
        "Bengaluru",
        "Delhi",
        "Mumbai",
        "Pune",
        "Chennai",
        "Hyderabad",
        "Kolkata",
    ];
    const advocates = [
        "Aditi",
        "Arjun",
        "Leela",
        "Kabir",
        "Naina",
        "Rehan",
        "Maya",
        "Varun",
        "Sana",
        "Neel",
        "Tanya",
        "Irfan",
        "Rhea",
        "Arav",
        "Dia",
    ].map((n, i) => user(`${n} Demo`, "advocate"));
    for (const [i, u] of advocates.entries()) {
        const status = i === 12 ? "PENDING" : i === 13 ? "SUSPENDED" : "VERIFIED";
        const p = insert("profile", sandbox, {
            userId: u.id,
            profileRole: "advocate",
            name: u.name,
            categories: areas[i],
            languages: i % 3 === 0 ? ["English", "Hindi"] : ["English"],
            location: locations[i % locations.length],
            coverage: [locations[i % locations.length]],
            modes: i % 4 === 0 ? ["remote", "in-person"] : ["remote"],
            services: ["Advice and review", "All services"],
            fee: 150000 + i * 25000,
            capacity: i === 14 ? 0 : 8,
            paused: i === 11,
            active: true,
            identityStatus: i === 12 ? "PENDING" : "VERIFIED",
            professionalStatus: status,
            barCouncil: "Fictional demonstration council",
            enrolmentNumber: `DEMO-ONLY-${i + 1}`,
            enrolmentYear: 2012 + (i % 10),
            enrolmentEvidence: "Synthetic credential fixture — not a real enrolment",
            practiceEvidence: "Fictional demonstration evidence",
            availabilityUpdatedAt: new Date().toISOString(),
            synthetic: true,
            verificationLabel: "Demo verification — fictional profile",
        }, { ownerId: u.id });
        if (i === 12) {
            insert("identity", sandbox, {
                userId: u.id,
                name: u.name,
                status: "PENDING",
                purpose: "Synthetic advocate onboarding",
                evidenceReference: "DEMO identity reference",
                assignedOpsIds: [ops.id],
                synthetic: true,
            }, { ownerId: u.id });
            insert("professionalReview", sandbox, {
                userId: u.id,
                name: u.name,
                profileId: p.id,
                status: "PENDING",
                assignedOpsIds: [ops.id],
                synthetic: true,
            }, { ownerId: u.id });
        }
        for (let d = 1; d <= 3; d++) {
            const start = new Date(Date.now() + d * 86400000);
            start.setUTCHours(9 + (i % 4), 0, 0, 0);
            insert("availability", sandbox, {
                advocateId: u.id,
                start: start.toISOString(),
                end: new Date(start.getTime() + 3600000).toISOString(),
                status: "AVAILABLE",
                timezone: "UTC",
                meetingDetails: "Fictional consultation. Agree an external meeting link in the matter.",
            }, { ownerId: u.id });
        }
    }
    for (const c of clients)
        insert("profile", sandbox, {
            userId: c.id,
            name: c.name,
            profileRole: "client",
            identityStatus: "VERIFIED",
            synthetic: true,
        }, { ownerId: c.id });
    insert("settings", sandbox, {
        invitationHours: 48,
        weights: {
            issue: 30,
            coverage: 20,
            language: 10,
            mode: 10,
            capacity: 15,
            budget: 5,
        },
        coverage: [],
        verificationPolicy: "Manual identity and source-backed professional review; no universal identity document requirement",
        synthetic: true,
    });
    const examples = [
        [
            "Apartment handover and missing repairs",
            "Property",
            "I want a clear record of the handover issues and options for next steps.",
            "The agreed handover was followed by unresolved water leaks. I have the agreement and photographs.",
            "AWAITING_MATCH",
            0,
        ],
        [
            "Final salary and employment documents",
            "Employment",
            "Receive the outstanding salary and employment records.",
            "My final salary remains unpaid after leaving the company. I have the employment agreement and written correspondence.",
            "REVIEW",
            1,
        ],
        [
            "Refund for a damaged appliance",
            "Consumer",
            "Obtain a refund or suitable replacement.",
            "An appliance arrived damaged and the support team has not resolved the complaint.",
            "ENGAGEMENT_PENDING",
            2,
        ],
        [
            "Family arrangement review",
            "Family",
            "Understand options and record a workable family arrangement.",
            "We need advice on an existing arrangement. There are no professionally verified deadlines in this sample.",
            "ACTIVE",
            3,
        ],
        [
            "Response to a police notice",
            "Criminal",
            "Understand the notice and agree a safe professional response.",
            "I received a notice asking me to attend an inquiry. A professional needs to verify its requirements and dates.",
            "AWAITING_CLIENT",
            4,
        ],
        [
            "Unpaid design services invoice",
            "Business",
            "Recover the unpaid balance or agree a documented settlement.",
            "A client has not paid the final design invoice of INR 80,000 under the service agreement.",
            "ACTIVE",
            5,
        ],
        [
            "Brand name and artwork dispute",
            "Intellectual property",
            "Review the disputed use and preserve the evidence.",
            "Another business is using similar artwork and a similar brand name. Ownership and applicable rights need professional review.",
            "REVIEW",
            6,
        ],
        [
            "Clarification of a tax notice",
            "Tax",
            "Understand and respond appropriately to the authority.",
            "A tax notice requests clarification for a previous reporting period. I want a professional to review it.",
            "REVIEW",
            7,
        ],
        [
            "Existing civil proceeding: next hearing",
            "Civil",
            "Prepare for the next listed event and organize the record.",
            "There is an existing civil proceeding. The sample order records an upcoming date that must be checked by the advocate.",
            "ACTIVE",
            8,
        ],
        [
            "A problem spanning home and work",
            "Unclassified",
            "Find out what information matters and agree a practical next step.",
            "The dispute involves an informal work arrangement and use of a shared room. I do not know the legal category.",
            "RECORDED",
            9,
        ],
        [
            "Tenancy deposit and appliance damage",
            "Property",
            "Resolve the deposit deduction and documented repair dispute.",
            "The landlord deducted disputed repair costs from the deposit. The dispute includes a consumer service issue.",
            "AWAITING_MATCH",
            10,
        ],
        [
            "Consulting contract review",
            "Contract",
            "Understand the draft obligations before signing.",
            "I have received a new consulting agreement and would like a scoped review.",
            "AWAITING_AVAILABILITY",
            5,
        ],
        [
            "Professional licence application",
            "Regulatory",
            "Organize an administrative application and missing material.",
            "An administrative office requested additional evidence. The applicable requirements need professional confirmation.",
            "REVIEW",
            7,
        ],
        [
            "Resolved invoice settlement",
            "Business",
            "Record the agreed resolution of an unpaid invoice.",
            "Both parties signed a sample settlement and the agreed payment was recorded.",
            "CLOSED",
            5,
        ],
        [
            "Consumer complaint with expired request",
            "Consumer",
            "Choose another available advocate and continue the complaint.",
            "An online purchase was not delivered. A previous fictional advocate could not respond within the request window.",
            "AWAITING_MATCH",
            2,
        ],
        [
            "Trademark consultation payment retry",
            "Intellectual property",
            "Complete a consultation and agree how to protect the proposed brand.",
            "A brand consultation has been scoped. The sample checkout failed and can be retried.",
            "REVIEW",
            6,
        ],
        [
            "Property documents partial refund",
            "Property",
            "Complete the remaining document review after narrowing the scope.",
            "The review scope was reduced. A partial refund is recorded separately from payment capture and settlement.",
            "ACTIVE",
            0,
        ],
        [
            "Review completed; matter remains open",
            "Unclassified",
            "Keep the organized record available for later professional work.",
            "The first advice session is complete. The underlying issue remains open and may need further work.",
            "ACTIVE",
            9,
        ],
    ];
    for (const [i, e] of examples.entries()) {
        const [title, category, objective, narrative, status, ai] = e;
        const c = i < 6 ? clients[0] : clients[(i - 5) % clients.length];
        const a = advocates[ai];
        let m = createMatter(c, {
            title,
            narrative,
            objective,
            categories: i === 10
                ? ["Property", "Consumer"]
                : i === 9
                    ? ["Unclassified", "Employment"]
                    : [category],
            location: locations[ai % locations.length],
            language: "English",
            mode: "remote",
            service: "Advice and review",
            urgency: i === 4
                ? "Urgent — requires professional review"
                : "No urgency classification confirmed",
            parties: "Fictional client and fictional counterparty; sample information only",
            existingCase: i === 8,
            existingAdvocate: false,
            consent: true,
            extensions: {
                demonstration: "All facts, people, credentials and documents are fictional.",
            },
        });
        m = update(m.id, {
            status,
            nextAction: status === "CLOSED"
                ? "Review the sample closure and export the record"
                : status === "AWAITING_MATCH"
                    ? "Request an advocate from your suitable shortlist"
                    : status === "ENGAGEMENT_PENDING"
                        ? "Review the proposed scope and fees"
                        : status === "AWAITING_CLIENT"
                            ? "Upload the requested correspondence"
                            : status === "AWAITING_AVAILABILITY"
                                ? "Await available professional coverage"
                                : "Review the next action and coordinate with your advocate",
            nextOwner: ["REVIEW", "ACTIVE"].includes(status) ? a.name : c.name,
            nextDue: new Date(Date.now() + (i === 4 ? -2 : 4) * 86400000).toISOString(),
        });
        const linked = [
            "REVIEW",
            "ACTIVE",
            "CLOSED",
            "AWAITING_CLIENT",
            "ENGAGEMENT_PENDING",
        ].includes(status);
        let engagement, quote;
        if (linked) {
            const invitation = insert("invitation", sandbox, {
                advocateId: a.id,
                advocateName: a.name,
                clientId: c.id,
                status: "ACCEPTED",
                cycle: 1,
                deadline: new Date(Date.now() + 86400000).toISOString(),
                respondedAt: new Date().toISOString(),
                conflictClear: true,
                brief: {
                    title,
                    objective,
                    categories: m.categories,
                    location: m.location,
                    intakeChecks: "Fictional client supplied facts; professional review required",
                },
            }, { matterId: m.id, ownerId: c.id });
            insert("assignment", sandbox, {
                advocateId: a.id,
                clientId: c.id,
                status: "ACTIVE",
                conflictClear: true,
                invitationId: invitation.id,
            }, { matterId: m.id, ownerId: a.id });
            engagement = insert("engagement", sandbox, {
                advocateId: a.id,
                clientId: c.id,
                status: status === "ENGAGEMENT_PENDING" ? "PROPOSED" : "ACCEPTED",
                scope: "Review the supplied sample record and publish an assessment with next actions.",
                exclusions: "No filing, representation, guaranteed result, or statutory deadline calculation.",
                responseDays: 5,
                professionalFee: 200000,
                platformFee: 20000,
                cancellationTerms: "Review completed work and unperformed scope before approving any refund.",
                scopeVersion: 1,
                clientAcceptedVersion: status === "ENGAGEMENT_PENDING" ? null : 1,
                synthetic: true,
            }, { matterId: m.id, ownerId: a.id });
            quote = insert("quote", sandbox, {
                engagementId: engagement.id,
                status: status === "ENGAGEMENT_PENDING" ? "PROPOSED" : "ACCEPTED",
                currency: "INR",
                amount: 220000,
                items: [
                    {
                        label: "Fictional professional review",
                        amount: 200000,
                        payee: a.name,
                        type: "professional",
                    },
                    {
                        label: "Fictional platform coordination",
                        amount: 20000,
                        payee: "AdvDesk",
                        type: "platform",
                    },
                ],
                environment: "simulation",
                synthetic: true,
            }, { matterId: m.id, ownerId: c.id });
            insert("note", sandbox, {
                text: "PRIVATE FICTIONAL NOTE: working hypotheses require verification. This must never appear in client exports.",
                visibility: "PRIVATE",
                authorRole: "advocate",
            }, { matterId: m.id, ownerId: a.id });
            if (status !== "ENGAGEMENT_PENDING") {
                insert("assessment", sandbox, {
                    text: "Fictional demonstration assessment: the supplied material has been organized. Confirm the record and agree the next action with your advocate. This sample is not legal advice.",
                    nextAction: "Check the chronology and reply with any corrections",
                    published: true,
                    status: "PUBLISHED",
                    reviewedBy: a.name,
                    intakeVersion: m.version,
                    assessmentVersion: 1,
                    provenance: "ADVOCATE_REVIEWED",
                    synthetic: true,
                }, { matterId: m.id, ownerId: a.id });
            }
        }
        insert("task", sandbox, {
            title: i === 4
                ? "Provide a copy of the notice"
                : "Check the chronology and provide missing correspondence",
            status: "TODO",
            ownerName: c.name,
            dueDate: new Date(Date.now() + (i === 4 ? -2 : 3) * 86400000).toISOString(),
            dependsOn: [],
            documentRequest: true,
        }, { matterId: m.id, ownerId: c.id });
        insert("update", sandbox, {
            text: "This is a fictional demonstration matter. Review the next action and use sample information only.",
            authorName: linked ? a.name : ops.name,
            authorRole: linked ? "advocate" : "ops",
        }, { matterId: m.id, ownerId: linked ? a.id : ops.id });
        insert("event", sandbox, {
            title: i === 8
                ? "Sample hearing date — verify against original order"
                : "Sample issue recorded",
            date: new Date(Date.now() + (i === 8 ? 12 : -10) * 86400000)
                .toISOString()
                .slice(0, 10),
            type: i === 8 ? "hearing" : "chronology",
            forum: i === 8 ? "Fictional demonstration civil forum" : "",
            reference: i === 8 ? "DEMO-PROCEEDING-001" : "",
            reviewStatus: "UNVERIFIED",
        }, { matterId: m.id, ownerId: c.id });
        await createSampleDocument(sandbox, m.id, c.id, {
            name: i === 8
                ? "sample-order.pdf"
                : category === "Business"
                    ? "sample-invoice.pdf"
                    : i === 4
                        ? "sample-notice.pdf"
                        : i === 0
                            ? "sample-agreement.pdf"
                            : "sample-matter-record.pdf",
            type: i === 8 ? "order" : category === "Business" ? "invoice" : "evidence",
            text: `FICTIONAL ADV DESK DEMONSTRATION\n${title}\nClient: ${c.name}\n${narrative}\nObjective: ${objective}\n${i === 8 ? "Sample listed hearing date: " + new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10) + ". Fictional date; advocate must check against the record." : ""}\n${category === "Business" ? "Sample invoice amount: INR 80,000. Professional review fees are a separate INR 2,200." : ""}\nAll names, facts and references are fictional. Dates require professional review. This sample is not legal advice.`,
        });
        if (i === 0)
            await createSampleImage(sandbox, m.id, c.id);
        if (quote && status !== "ENGAGEMENT_PENDING") {
            const paymentStatus = i === 15
                ? "FAILED"
                : i === 1
                    ? "PENDING"
                    : i === 16
                        ? "PARTIALLY_REFUNDED"
                        : i === 13
                            ? "REFUNDED"
                            : i === 7
                                ? "PENDING"
                                : "CAPTURED";
            const payment = insert("payment", sandbox, {
                quoteId: quote.id,
                engagementId: engagement.id,
                providerOrderId: `ADVDESK_DEMO_${sandbox.slice(0, 8)}_${i}`,
                amount: 220000,
                currency: "INR",
                status: "PENDING",
                refundedAmount: 0,
                environment: "simulation",
                quoteSnapshot: quote,
                synthetic: true,
            }, { matterId: m.id, ownerId: c.id });
            insert("invoice", sandbox, {
                paymentId: payment.id,
                quoteId: quote.id,
                amount: 220000,
                refundedAmount: 0,
                currency: "INR",
                label: "Sample receipt — fictional payment",
                number: `DEMO-${i}`,
                status: "UNPAID",
                environment: "simulation",
            }, { matterId: m.id, ownerId: c.id });
            applyPaymentStatus(payment.id, {
                amount: 220000,
                currency: "INR",
                state: paymentStatus === "FAILED"
                    ? "FAILED"
                    : paymentStatus === "PENDING"
                        ? "PENDING"
                        : "COMPLETED",
            }, "simulation", "synthetic-seed");
            if (["PARTIALLY_REFUNDED", "REFUNDED"].includes(paymentStatus)) {
                const refund = insert("refund", sandbox, {
                    paymentId: payment.id,
                    amount: paymentStatus === "REFUNDED" ? 220000 : 50000,
                    currency: "INR",
                    status: "PENDING",
                    reason: "Fictional scope reduction",
                    environment: "simulation",
                    providerRefundId: `DEMO_REFUND_${i}`,
                    originalMerchantOrderId: payment.providerOrderId,
                    approvedBy: ops.id,
                }, { matterId: m.id, ownerId: c.id });
                applyRefundStatus(refund.id, { amount: refund.amount, currency: "INR", state: "COMPLETED" }, "simulation", "synthetic-seed");
            }
        }
        if (i === 14)
            insert("invitation", sandbox, {
                advocateId: a.id,
                advocateName: a.name,
                clientId: c.id,
                status: "EXPIRED",
                cycle: 1,
                deadline: new Date(Date.now() - 86400000).toISOString(),
                respondedAt: new Date().toISOString(),
            }, { matterId: m.id, ownerId: c.id });
        if (status === "CLOSED") {
            const closure = {
                reason: "Resolved",
                outcome: "Fictional settlement recorded against the original recovery objective",
                unresolved: "No remaining work in this sample scope",
            };
            update(m.id, { closure, closedAt: new Date().toISOString() });
            insert("outcome", sandbox, { ...closure, originalObjective: objective, synthetic: true }, { matterId: m.id, ownerId: c.id });
        }
    }
    return {
        users: [...clients, ...advocates, ops],
        client: clients[0],
        advocate: advocates[0],
        ops,
    };
}
