import { hasInvoiceAddress, normalizeEfn } from "./validation.js";

/// Version of the consent texts of this client for health data, sent as
/// textVersion. Increase it when the text changes.
export const healthDataTextVersion = "blp-workshops-client-1";
export const photoVideoTextVersion = "blp-workshops-client-1";

function text(values, field) {
    const value = values[field];
    return typeof value == "string" && value.trim() != "" ? value.trim() : undefined;
}

/// The body of POST /registrations. Empty fields are left out.
/// [consentTimes] holds the time each consent was given, [now] is used
/// for consents without time.
export function buildRegistration({ values, run, registrationId, source, privacyUrl, consentTimes = {}, now = new Date() }) {
    const consent = (name, accepted, textVersion) => ({
        accepted: accepted === true,
        timestamp: (consentTimes[name] || now).toISOString(),
        textVersion: textVersion,
    });
    const prices = run.prices || [];
    const efn = text(values, "efn");
    const body = {
        registrationId: registrationId,
        runId: run.id,
        source: text({ source }, "source"),
        priceId: text(values, "priceId") || (prices.length == 1 ? prices[0].id : undefined),
        gender: text(values, "gender"),
        title: text(values, "title"),
        firstName: text(values, "firstName"),
        lastName: text(values, "lastName"),
        email: text(values, "email"),
        phone: text(values, "phone"),
        profession: text(values, "profession"),
        organization: text(values, "organization"),
        efn: efn != null ? normalizeEfn(efn) : undefined,
        remark: text(values, "remark"),
    };
    if (hasInvoiceAddress(values)) {
        body.invoiceAddress = {
            recipient: text(values, "invoiceAddress.recipient"),
            street: text(values, "invoiceAddress.street"),
            zip: text(values, "invoiceAddress.zip"),
            city: text(values, "invoiceAddress.city"),
            country: text(values, "invoiceAddress.country") || "DE",
        };
    }
    const cateringNote = run.catering ? text(values, "catering.note") : undefined;
    if (run.catering) {
        body.catering = { preference: text(values, "catering.preference"), note: cateringNote };
    }
    body.consents = {
        privacy: consent("privacy", values["consents.privacy"], privacyUrl || undefined),
        terms: consent("terms", values["consents.terms"], run.terms != null ? run.terms.version : undefined),
    };
    if (cateringNote != null) {
        body.consents.healthData = consent("healthData", values["consents.healthData"], healthDataTextVersion);
    }
    if (run.photoVideoConsent) {
        body.consents.photoVideo = consent("photoVideo", values["consents.photoVideo"], photoVideoTextVersion);
    }
    const honeypot = text(values, "honeypot");
    if (honeypot != null) {
        body.honeypot = honeypot;
    }
    return body;
}

/// A UUID for the registration, also on websites without HTTPS where
/// crypto.randomUUID is missing.
export function createRegistrationId(cryptoObject = globalThis.crypto) {
    let result;
    if (typeof cryptoObject.randomUUID == "function") {
        result = cryptoObject.randomUUID();
    } else {
        const bytes = cryptoObject.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
        result = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
    }
    return result;
}
