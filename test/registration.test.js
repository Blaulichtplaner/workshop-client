import { describe, expect, it } from "vitest";
import { buildRegistration, createRegistrationId, healthDataTextVersion } from "../src/registration.js";

const run = {
    id: "run1",
    prices: [
        { id: "default", label: "Regulärer Preis", amountInCent: 25000, currency: "EUR" },
        { id: "partner", label: "Partner", amountInCent: 18000, currency: "EUR" },
    ],
    terms: { url: "https://example.org/terms/c/t", version: "terms-v2" },
    catering: false,
    photoVideoConsent: false,
};
const now = new Date("2030-03-01T10:00:00Z");
const registrationId = "0b7c9a52-5a3e-4f0e-9a51-2a1d8f7c6e31";

function build(values, extra = {}) {
    const body = buildRegistration({
        values: {
            firstName: " Erika ", lastName: "Mustermann", email: "erika@example.org", priceId: "partner",
            "consents.terms": true, "consents.privacy": true, ...values,
        },
        run: run, registrationId: registrationId, source: "kurse.example.org",
        privacyUrl: "https://kurse.example.org/datenschutz", now: now, ...extra,
    });
    // like fetch: undefined values are not sent
    return JSON.parse(JSON.stringify(body));
}

describe("buildRegistration", () => {
    it("builds the request of the API", () => {
        expect(build({ phone: "", gender: "female", title: "Dr.", efn: "80276 1234 5678 96" })).toEqual({
            registrationId: registrationId,
            runId: "run1",
            source: "kurse.example.org",
            priceId: "partner",
            gender: "female",
            title: "Dr.",
            firstName: "Erika",
            lastName: "Mustermann",
            email: "erika@example.org",
            efn: "802761234567896",
            consents: {
                privacy: { accepted: true, timestamp: "2030-03-01T10:00:00.000Z", textVersion: "https://kurse.example.org/datenschutz" },
                terms: { accepted: true, timestamp: "2030-03-01T10:00:00.000Z", textVersion: "terms-v2" },
            },
        });
    });

    it("uses the time each consent was given", () => {
        const body = build({}, { consentTimes: { terms: new Date("2030-03-01T09:58:00Z") } });
        expect(body.consents.terms.timestamp).toBe("2030-03-01T09:58:00.000Z");
        expect(body.consents.privacy.timestamp).toBe("2030-03-01T10:00:00.000Z");
    });

    it("chooses the only price", () => {
        const body = build({ priceId: "" }, { run: { ...run, prices: [run.prices[0]] } });
        expect(body.priceId).toBe("default");
        expect(build({ priceId: "" }, { run: { ...run, prices: [] } }).priceId).toBeUndefined();
    });

    it("sends the invoice address only if it is filled in", () => {
        expect(build({ "invoiceAddress.country": "DE" }).invoiceAddress).toBeUndefined();
        expect(build({
            "invoiceAddress.recipient": "Rettungsdienst GmbH", "invoiceAddress.street": "Hauptstraße 5",
            "invoiceAddress.zip": "12345", "invoiceAddress.city": "Musterstadt", "invoiceAddress.country": "",
        }).invoiceAddress).toEqual({
            recipient: "Rettungsdienst GmbH", street: "Hauptstraße 5", zip: "12345", city: "Musterstadt", country: "DE",
        });
    });

    it("sends catering and the health data consent only with catering", () => {
        const values = { "catering.preference": "vegan", "catering.note": "Nüsse", "consents.healthData": true };
        expect(build(values).catering).toBeUndefined();
        const body = build(values, { run: { ...run, catering: true } });
        expect(body.catering).toEqual({ preference: "vegan", note: "Nüsse" });
        expect(body.consents.healthData).toEqual({
            accepted: true, timestamp: "2030-03-01T10:00:00.000Z", textVersion: healthDataTextVersion,
        });
        const withoutNote = build({ "catering.preference": "none" }, { run: { ...run, catering: true } });
        expect(withoutNote.catering).toEqual({ preference: "none" });
        expect(withoutNote.consents.healthData).toBeUndefined();
    });

    it("sends the photo and video consent if the run asks for it", () => {
        expect(build({}).consents.photoVideo).toBeUndefined();
        expect(build({}, { run: { ...run, photoVideoConsent: true } }).consents.photoVideo.accepted).toBe(false);
        expect(build({ "consents.photoVideo": true }, { run: { ...run, photoVideoConsent: true } })
            .consents.photoVideo.accepted).toBe(true);
    });

    it("sends the honeypot only if a bot filled it in", () => {
        expect(build({ honeypot: "" }).honeypot).toBeUndefined();
        expect(build({ honeypot: "spam" }).honeypot).toBe("spam");
    });
});

describe("createRegistrationId", () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

    it("creates UUIDs, also without crypto.randomUUID", () => {
        expect(createRegistrationId()).toMatch(uuid);
        const fallback = { getRandomValues: (bytes) => globalThis.crypto.getRandomValues(bytes) };
        expect(createRegistrationId(fallback)).toMatch(uuid);
        expect(createRegistrationId(fallback)).not.toBe(createRegistrationId(fallback));
    });
});
