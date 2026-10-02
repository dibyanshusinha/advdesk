import { ProviderError, phonePeHealth } from "./phonepe.js";
const key = (name) => process.env[`ADVDESK_WHATSAPP_${name}`] || "";
export function whatsappHealth() {
    const missing = [
        "TOKEN",
        "PHONE_NUMBER_ID",
        "OTP_TEMPLATE",
        "LANGUAGE",
        "API_VERSION",
    ]
        .filter((name) => !key(name))
        .map((name) => `ADVDESK_WHATSAPP_${name}`);
    if (key("ACCOUNT_SCOPE_CONFIRMED") !== "true")
        missing.push("ADVDESK_WHATSAPP_ACCOUNT_SCOPE_CONFIRMED");
    const enabled = key("SEND_ENABLED") === "true";
    return {
        provider: "Meta WhatsApp Cloud API",
        ready: !missing.length && enabled,
        sendEnabled: enabled,
        missing,
        configured: !missing.length,
    };
}
export function providerHealth() {
    return { whatsapp: whatsappHealth(), phonepe: phonePeHealth() };
}
export function notificationsConfigured() {
    return (whatsappHealth().ready &&
        key("NOTIFICATIONS_ENABLED") === "true" &&
        /^advdesk_[a-z0-9_]+$/.test(key("SERVICE_TEMPLATE")));
}
export function otpTemplatePayload(phone, code, template, language) {
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || !/^\d{6}$/.test(code))
        throw new ProviderError("INVALID_OTP_MESSAGE");
    if (!/^advdesk_[a-z0-9_]+$/.test(template))
        throw new ProviderError("ADVDESK_AUTHENTICATION_TEMPLATE_REQUIRED");
    return {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone.slice(1),
        type: "template",
        template: {
            name: template,
            language: { code: language },
            components: [
                { type: "body", parameters: [{ type: "text", text: code }] },
                {
                    type: "button",
                    sub_type: "url",
                    index: "0",
                    parameters: [{ type: "text", text: code }],
                },
            ],
        },
    };
}
export async function sendWhatsAppOtp(phone, code) {
    if (!whatsappHealth().ready)
        throw new ProviderError("WHATSAPP_NOT_CONFIGURED");
    if (!/^v\d+\.0$/.test(key("API_VERSION")) ||
        !/^\d+$/.test(key("PHONE_NUMBER_ID")))
        throw new ProviderError("WHATSAPP_INVALID_CONFIGURATION");
    const body = otpTemplatePayload(phone, code, key("OTP_TEMPLATE"), key("LANGUAGE"));
    let response;
    try {
        response = await fetch(`https://graph.facebook.com/${key("API_VERSION")}/${key("PHONE_NUMBER_ID")}/messages`, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
            headers: {
                Authorization: `Bearer ${key("TOKEN")}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
    }
    catch {
        throw new ProviderError("WHATSAPP_SEND_FAILED");
    }
    if (!response.ok)
        throw new ProviderError("WHATSAPP_SEND_FAILED");
    let result;
    try {
        result = await response.json();
    }
    catch {
        throw new ProviderError("WHATSAPP_SEND_FAILED");
    }
    if (typeof result.messages?.[0]?.id !== "string")
        throw new ProviderError("WHATSAPP_SEND_FAILED");
    // Accepted by Meta is delivery-pending; neither delivery nor authentication is implied.
    return { messageId: result.messages[0].id, channel: "whatsapp" };
}
/** Approved service template has static minimal text and a URL button to the authenticated dashboard. */
export async function sendWhatsAppNotification(phone) {
    if (!notificationsConfigured())
        throw new ProviderError("WHATSAPP_SERVICE_TEMPLATE_NOT_CONFIGURED");
    if (!/^\+[1-9]\d{7,14}$/.test(phone) ||
        !/^v\d+\.0$/.test(key("API_VERSION")) ||
        !/^\d+$/.test(key("PHONE_NUMBER_ID")))
        throw new ProviderError("WHATSAPP_INVALID_CONFIGURATION");
    const body = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone.slice(1),
        type: "template",
        template: {
            name: key("SERVICE_TEMPLATE"),
            language: { code: key("LANGUAGE") },
            components: [
                {
                    type: "button",
                    sub_type: "url",
                    index: "0",
                    parameters: [{ type: "text", text: "app" }],
                },
            ],
        },
    };
    let response;
    try {
        response = await fetch(`https://graph.facebook.com/${key("API_VERSION")}/${key("PHONE_NUMBER_ID")}/messages`, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
            headers: {
                Authorization: `Bearer ${key("TOKEN")}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });
    }
    catch {
        throw new ProviderError("WHATSAPP_NOTIFICATION_SEND_UNCERTAIN", true);
    }
    if (!response.ok)
        throw new ProviderError("WHATSAPP_NOTIFICATION_SEND_FAILED");
    let result;
    try {
        result = await response.json();
    }
    catch {
        throw new ProviderError("WHATSAPP_NOTIFICATION_SEND_UNCERTAIN", true);
    }
    if (typeof result.messages?.[0]?.id !== "string")
        throw new ProviderError("WHATSAPP_NOTIFICATION_SEND_UNCERTAIN", true);
    return { messageId: result.messages[0].id };
}
