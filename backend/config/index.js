import "dotenv/config";
export function validateConfig(env = process.env) {
    const production = env.NODE_ENV === "production";
    if (production) {
        if (env.APP_MODE !== "live")
            throw new Error("Production requires APP_MODE=live; demo bypasses are prohibited.");
        if (!env.PUBLIC_URL?.startsWith("https://"))
            throw new Error("Production requires HTTPS PUBLIC_URL.");
        if (!env.OTP_PEPPER || env.OTP_PEPPER.length < 32)
            throw new Error("Production requires independent OTP_PEPPER of at least 32 characters.");
        if (env.DEMO_ENABLED === "true" || env.ADVDESK_PHONEPE_ENV === "simulation")
            throw new Error("Synthetic adapters are prohibited in production.");
        if (env.ADVDESK_WHATSAPP_ACCOUNT_SCOPE_CONFIRMED !== "true" ||
            !env.ADVDESK_WHATSAPP_TOKEN ||
            !env.ADVDESK_WHATSAPP_PHONE_NUMBER_ID ||
            !env.ADVDESK_WHATSAPP_OTP_TEMPLATE)
            throw new Error("Production requires confirmed AdvDesk WhatsApp sender and authentication template.");
    }
    if (env.ADVDESK_PHONEPE_ENV === "live" &&
        (env.ADVDESK_LIVE_COLLECTION_ENABLED !== "true" ||
            env.ADVDESK_PHONEPE_ACCOUNT_SCOPE_CONFIRMED !== "true"))
        throw new Error("Live payment configuration requires explicit activation and confirmed account scope.");
    return {
        production,
        demo: !production && env.APP_MODE !== "live" && env.DEMO_ENABLED !== "false",
        port: Number(env.PORT || 3001),
    };
}
export const config = validateConfig();
