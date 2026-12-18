import { describe, expect, it } from "vitest";
import { formField, isValidEfn, isValidLuhn, validateRegistration } from "../src/validation.js";

// 15 digits, starts with 80276, valid Luhn check digit
const validEfn = "802761234567896";

const run = {
    id: "run1",
    prices: [{ id: "default", label: "Regulärer Preis", amountInCent: 25000, currency: "EUR" }],
    terms: { url: "https://example.org/terms/c/t", version: "abc" },
    catering: false,
    photoVideoConsent: false,
};

function values(extra = {}) {
    return {
        firstName: "Erika",
        lastName: "Mustermann",
        email: "erika@example.org",
        priceId: "default",
        "consents.terms": true,
        "consents.privacy": true,
        ...extra,
    };
}

describe("isValidEfn", () => {
    it("accepts a valid EFN, also with spaces", () => {
        expect(isValidLuhn(validEfn)).toBe(true);
        expect(isValidEfn(validEfn)).toBe(true);
        expect(isValidEfn("80276 1234 5678 96")).toBe(true);
    });

    it("rejects a wrong check digit, length or prefix", () => {
        expect(isValidEfn("802761234567890")).toBe(false);
        expect(isValidEfn("80276123456789")).toBe(false);
        expect(isValidEfn("8027612345678960")).toBe(false);
        // valid Luhn, wrong prefix (the specification said 276)
        expect(isValidLuhn("276123456789012")).toBe(true);
        expect(isValidEfn("276123456789012")).toBe(false);
        expect(isValidEfn("80276abcdefghij")).toBe(false);
    });
});

describe("validateRegistration", () => {
    it("accepts the required fields", () => {
        expect(validateRegistration(values(), run)).toEqual({});
    });

    it("requires name, e-mail and consents", () => {
        const twoPrices = { ...run, prices: [...run.prices, { id: "reduced", label: "Ermäßigt", amountInCent: 15000, currency: "EUR" }] };
        const errors = validateRegistration({ firstName: " ", email: "" }, twoPrices);
        expect(Object.keys(errors).sort()).toEqual(
            ["consents.privacy", "consents.terms", "email", "firstName", "lastName", "priceId"]);
    });

    it("checks the e-mail address", () => {
        expect(validateRegistration(values({ email: "erika@example" }), run).email)
            .toBe("Bitte geben Sie eine gültige E-Mail-Adresse an.");
    });

    it("checks the EFN only if it is filled in", () => {
        expect(validateRegistration(values({ efn: "" }), run)).toEqual({});
        expect(validateRegistration(values({ efn: validEfn }), run)).toEqual({});
        expect(validateRegistration(values({ efn: "802761234567890" }), run).efn).toMatch(/15 Ziffern/);
    });

    it("requires one of the prices of the run", () => {
        expect(validateRegistration(values({ priceId: "other" }), run).priceId).toBe("Bitte wählen Sie einen Preis.");
        expect(validateRegistration(values({ priceId: "" }), { ...run, prices: [] })).toEqual({});
        // one price: the form has no choice, the price is sent by buildRegistration
        expect(validateRegistration(values({ priceId: "" }), { ...run, prices: [run.prices[0]] })).toEqual({});
    });

    it("requires street, zip and city once the invoice address is used", () => {
        expect(validateRegistration(values({ "invoiceAddress.recipient": "Rettungsdienst GmbH" }), run)).toEqual({
            "invoiceAddress.street": "Bitte geben Sie Straße und Hausnummer an.",
            "invoiceAddress.zip": "Bitte geben Sie die Postleitzahl an.",
            "invoiceAddress.city": "Bitte geben Sie den Ort an.",
        });
        expect(validateRegistration(values({
            "invoiceAddress.street": "Hauptstraße", "invoiceAddress.zip": "1234", "invoiceAddress.city": "Musterstadt",
        }), run)).toEqual({
            "invoiceAddress.street": "Bitte geben Sie Straße und Hausnummer an.",
            "invoiceAddress.zip": "Die Postleitzahl hat 5 Ziffern.",
        });
        expect(validateRegistration(values({
            "invoiceAddress.street": "Hauptstraße 5a", "invoiceAddress.zip": "1010", "invoiceAddress.city": "Wien",
            "invoiceAddress.country": "AT",
        }), run)).toEqual({});
    });

    it("requires the catering choice and the health data consent with a note", () => {
        const cateringRun = { ...run, catering: true };
        expect(validateRegistration(values(), cateringRun)).toEqual({
            "catering.preference": "Bitte wählen Sie eine Option für die Verpflegung.",
        });
        expect(Object.keys(validateRegistration(values({
            "catering.preference": "vegan", "catering.note": "Laktoseintoleranz",
        }), cateringRun))).toEqual(["consents.healthData"]);
        expect(validateRegistration(values({
            "catering.preference": "vegan", "catering.note": "Laktoseintoleranz", "consents.healthData": true,
        }), cateringRun)).toEqual({});
        // without catering the note is not sent, so no consent is needed
        expect(validateRegistration(values({ "catering.note": "Laktoseintoleranz" }), run)).toEqual({});
    });

    it("leaves the photo and video consent voluntary", () => {
        expect(validateRegistration(values({ "consents.photoVideo": false }), { ...run, photoVideoConsent: true }))
            .toEqual({});
    });

    it("limits the length of texts", () => {
        expect(validateRegistration(values({ phone: "1".repeat(51) }), run).phone).toMatch(/höchstens 50 Zeichen/);
        expect(validateRegistration(values({ remark: "x".repeat(2000) }), run)).toEqual({});
    });
});

describe("formField", () => {
    it("maps fields of API errors to fields of the form", () => {
        expect(formField("email")).toBe("email");
        expect(formField("consents.terms.textVersion")).toBe("consents.terms");
        expect(formField("invoiceAddress.street")).toBe("invoiceAddress.street");
        expect(formField("invoiceAddress")).toBe("invoiceAddress.street");
        expect(formField("runId")).toBe(null);
        expect(formField(null)).toBe(null);
    });
});
