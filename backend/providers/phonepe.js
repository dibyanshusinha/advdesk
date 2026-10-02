import { createHash, timingSafeEqual } from "node:crypto";
export class ProviderError extends Error {
    code;
    ambiguous;
    constructor(code, ambiguous = false) {
        super(code);
        this.code = code;
        this.ambiguous = ambiguous;
    }
}
const key = (name) => process.env[`ADVDESK_PHONEPE_${name}`] || "";
const required = [
    "CLIENT_ID",
    "CLIENT_SECRET",
    "CLIENT_VERSION",
    "WEBHOOK_USERNAME",
    "WEBHOOK_PASSWORD",
];
export function phonePeHealth() {
    const environment = key("ENV");
    const missing = required
        .filter((name) => !key(name))
        .map((name) => `ADVDESK_PHONEPE_${name}`);
    if (!["sandbox", "live"].includes(environment))
        missing.push("ADVDESK_PHONEPE_ENV");
    if (key("ACCOUNT_SCOPE_CONFIRMED") !== "true")
        missing.push("ADVDESK_PHONEPE_ACCOUNT_SCOPE_CONFIRMED");
    const enabled = key("NETWORK_ENABLED") === "true";
    const liveCollection = process.env.ADVDESK_LIVE_COLLECTION_ENABLED === "true";
    return {
        provider: "PhonePe Standard Checkout V2",
        environment: environment || "unconfigured",
        ready: !missing.length && enabled && (environment !== "live" || liveCollection),
        networkEnabled: enabled,
        missing,
        liveCollection,
        liveRefunds: process.env.ADVDESK_LIVE_REFUNDS_ENABLED === "true",
        callbackAuthentication: "SHA256_USERNAME_PASSWORD",
        collectionModel: process.env.ADVDESK_COLLECTION_MODEL || "unconfigured",
        collectionModelApproved: process.env.ADVDESK_COLLECTION_MODEL_APPROVED === "true",
    };
}
function config(environment, movement) {
    const health = phonePeHealth();
    if (health.missing.length ||
        !health.networkEnabled ||
        health.environment !== environment)
        throw new ProviderError("PHONEPE_NOT_CONFIGURED");
    if (process.env.NODE_ENV === "production" && environment !== "live")
        throw new ProviderError("TEST_PROVIDER_DISABLED_IN_PRODUCTION");
    if (environment === "live" &&
        movement === "collect" &&
        !health.liveCollection)
        throw new ProviderError("LIVE_COLLECTION_DISABLED");
    if (environment === "live" && movement === "refund" && !health.liveRefunds)
        throw new ProviderError("LIVE_REFUNDS_DISABLED");
    return {
        base: environment === "live"
            ? "https://api.phonepe.com/apis/pg"
            : "https://api-preprod.phonepe.com/apis/pg-sandbox",
        tokenUrl: environment === "live"
            ? "https://api.phonepe.com/apis/identity-manager/v1/oauth/token"
            : "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
    };
}
let cachedToken;
async function requestJson(url, options, movement = false) {
    let response;
    try {
        response = await fetch(url, {
            ...options,
            redirect: "error",
            signal: AbortSignal.timeout(15_000),
        });
    }
    catch {
        throw new ProviderError("PHONEPE_CONNECTION_UNCERTAIN", movement);
    }
    if (!response.ok)
        throw new ProviderError(`PHONEPE_HTTP_${response.status}`, movement);
    try {
        return await response.json();
    }
    catch {
        throw new ProviderError("PHONEPE_INVALID_RESPONSE", movement);
    }
}
async function token(environment) {
    const c = config(environment, "read");
    const credentialKey = createHash("sha256")
        .update(`${environment}:${key("CLIENT_ID")}:${key("CLIENT_SECRET")}:${key("CLIENT_VERSION")}`)
        .digest("hex");
    if (cachedToken?.credentialKey === credentialKey &&
        cachedToken.expires > Date.now() + 60_000)
        return cachedToken.token;
    const response = await requestJson(c.tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: key("CLIENT_ID"),
            client_secret: key("CLIENT_SECRET"),
            client_version: key("CLIENT_VERSION"),
            grant_type: "client_credentials",
        }).toString(),
    });
    if (typeof response.access_token !== "string" ||
        !Number.isFinite(response.expires_at) ||
        response.expires_at * 1000 <= Date.now())
        throw new ProviderError("PHONEPE_INVALID_TOKEN_RESPONSE");
    cachedToken = {
        credentialKey,
        token: response.access_token,
        expires: response.expires_at * 1000,
    };
    return cachedToken.token;
}
async function api(environment, path, body, movement = "read") {
    const c = config(environment, movement);
    return requestJson(c.base + path, {
        method: body ? "POST" : "GET",
        headers: {
            "Content-Type": "application/json",
            Authorization: `O-Bearer ${await token(environment)}`,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    }, movement !== "read");
}
const safeId = (id) => {
    if (!/^ADVDESK_[A-Za-z0-9_-]{1,54}$/.test(id))
        throw new ProviderError("INVALID_ADVDESK_PROVIDER_ID");
    return encodeURIComponent(id);
};
export function validatePaise(value, minimum = 100) {
    if (typeof value !== "number" ||
        !Number.isSafeInteger(value) ||
        value < minimum ||
        value > 100_000_000)
        throw new ProviderError("INVALID_AMOUNT_PAISE");
    return value;
}
export async function createPhonePeCheckout(environment, merchantOrderId, amount, redirectUrl) {
    safeId(merchantOrderId);
    validatePaise(amount);
    const url = new URL(redirectUrl);
    if (url.protocol !== "https:" &&
        !(environment === "sandbox" &&
            ["localhost", "127.0.0.1"].includes(url.hostname)))
        throw new ProviderError("INVALID_REDIRECT_URL");
    const result = await api(environment, "/checkout/v2/pay", {
        merchantOrderId,
        amount,
        expireAfter: 1200,
        paymentFlow: { type: "PG_CHECKOUT", merchantUrls: { redirectUrl } },
    }, "collect");
    if (typeof result.orderId !== "string" ||
        typeof result.redirectUrl !== "string" ||
        result.state !== "PENDING")
        throw new ProviderError("PHONEPE_INVALID_CHECKOUT_RESPONSE", true);
    const checkoutUrl = new URL(result.redirectUrl);
    if (checkoutUrl.protocol !== "https:" ||
        !checkoutUrl.hostname.endsWith(".phonepe.com"))
        throw new ProviderError("PHONEPE_INVALID_CHECKOUT_URL", true);
    return {
        providerTransactionOrderId: result.orderId,
        checkoutUrl: result.redirectUrl,
        expireAt: result.expireAt,
    };
}
export async function getPhonePeOrder(environment, merchantOrderId) {
    return api(environment, `/checkout/v2/order/${safeId(merchantOrderId)}/status?details=true`);
}
export async function createPhonePeRefund(environment, merchantRefundId, originalMerchantOrderId, amount) {
    safeId(merchantRefundId);
    safeId(originalMerchantOrderId);
    validatePaise(amount);
    return api(environment, "/payments/v2/refund", { merchantRefundId, originalMerchantOrderId, amount }, "refund");
}
export async function getPhonePeRefund(environment, merchantRefundId) {
    return api(environment, `/payments/v2/refund/${safeId(merchantRefundId)}/status`);
}
/** PhonePe V2 dashboard authentication type SHA. This is NOT legacy X-VERIFY. */
export function verifyPhonePeCallback(authorization, username = key("WEBHOOK_USERNAME"), password = key("WEBHOOK_PASSWORD")) {
    if (!username ||
        !password ||
        typeof authorization !== "string" ||
        !/^[a-f0-9]{64}$/.test(authorization))
        return false;
    const expected = createHash("sha256")
        .update(`${username}:${password}`, "utf8")
        .digest();
    return timingSafeEqual(Buffer.from(authorization, "hex"), expected);
}
