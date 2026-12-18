/// Checks of the registration form before it is sent. The API checks the same
/// again, its errors are shown at the same fields.

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/// same as splitStreet of the API: "Musterstraße 12a"
export const streetPattern = /^(.*\S)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/;

/// The fields of the form in the order of the form, named like the fields of
/// the API (and its error field).
export const fieldOrder = [
    "priceId",
    "gender",
    "title",
    "firstName",
    "lastName",
    "email",
    "phone",
    "profession",
    "organization",
    "efn",
    "invoiceAddress.recipient",
    "invoiceAddress.street",
    "invoiceAddress.zip",
    "invoiceAddress.city",
    "invoiceAddress.country",
    "remark",
    "catering.preference",
    "catering.note",
    "consents.terms",
    "consents.privacy",
    "consents.healthData",
    "consents.photoVideo",
];

const maxLengths = { "phone": 50, "remark": 2000, "catering.note": 1000 };
const defaultMaxLength = 200;

const requiredMessages = {
    "firstName": "Bitte geben Sie Ihren Vornamen an.",
    "lastName": "Bitte geben Sie Ihren Nachnamen an.",
    "email": "Bitte geben Sie Ihre E-Mail-Adresse an.",
    "priceId": "Bitte wählen Sie einen Preis.",
    "invoiceAddress.street": "Bitte geben Sie Straße und Hausnummer an.",
    "invoiceAddress.zip": "Bitte geben Sie die Postleitzahl an.",
    "invoiceAddress.city": "Bitte geben Sie den Ort an.",
    "catering.preference": "Bitte wählen Sie eine Option für die Verpflegung.",
    "consents.terms": "Bitte nehmen Sie die Teilnahmebedingungen an.",
    "consents.privacy": "Bitte bestätigen Sie die Datenschutzhinweise.",
    "consents.healthData": "Für Angaben zu Allergien und Unverträglichkeiten brauchen wir Ihre Einwilligung.",
};

export function normalizeEfn(value) {
    return (value || "").replace(/[\s-]/g, "");
}

export function isValidLuhn(digits) {
    let sum = 0;
    let doubleDigit = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let digit = Number(digits[i]);
        if (doubleDigit) {
            digit *= 2;
            if (digit > 9) {
                digit -= 9;
            }
        }
        sum += digit;
        doubleDigit = !doubleDigit;
    }
    return sum % 10 == 0;
}

/// Einheitliche Fortbildungsnummer: 15 digits, starts with 80276, Luhn check
/// digit (like isValidEfn in the app).
export function isValidEfn(value) {
    const efn = normalizeEfn(value);
    return /^80276\d{10}$/.test(efn) && isValidLuhn(efn);
}

function text(values, field) {
    const value = values[field];
    return typeof value == "string" ? value.trim() : "";
}

export function hasInvoiceAddress(values) {
    return ["recipient", "street", "zip", "city"].some((part) => text(values, "invoiceAddress." + part) != "");
}

/// The errors of the form as field → message, empty if everything is fine.
/// [values] holds the texts and choices by field name and the consents as
/// booleans, [run] is the run from GET /runs.
export function validateRegistration(values, run) {
    const errors = {};
    const require = (field) => {
        if (errors[field] == null && text(values, field) == "") {
            errors[field] = requiredMessages[field];
        }
    };
    require("firstName");
    require("lastName");
    require("email");
    if (errors.email == null && !emailPattern.test(text(values, "email"))) {
        errors.email = "Bitte geben Sie eine gültige E-Mail-Adresse an.";
    }
    const efn = text(values, "efn");
    if (efn != "" && !isValidEfn(efn)) {
        errors.efn = "Die EFN hat 15 Ziffern, beginnt mit 80276 und endet mit einer Prüfziffer. "
            + "Bitte prüfen Sie Ihre Eingabe.";
    }
    const prices = run.prices || [];
    if (prices.length > 0) {
        // with one price the form shows no choice, buildRegistration sends it
        if (prices.length > 1) {
            require("priceId");
        }
        const priceId = text(values, "priceId");
        if (errors.priceId == null && priceId != "" && !prices.some((price) => price.id == priceId)) {
            errors.priceId = requiredMessages.priceId;
        }
    }
    if (hasInvoiceAddress(values)) {
        require("invoiceAddress.street");
        require("invoiceAddress.zip");
        require("invoiceAddress.city");
        if (errors["invoiceAddress.street"] == null && !streetPattern.test(text(values, "invoiceAddress.street"))) {
            errors["invoiceAddress.street"] = requiredMessages["invoiceAddress.street"];
        }
        const country = text(values, "invoiceAddress.country") || "DE";
        if (errors["invoiceAddress.zip"] == null && country == "DE"
            && !/^\d{5}$/.test(text(values, "invoiceAddress.zip"))) {
            errors["invoiceAddress.zip"] = "Die Postleitzahl hat 5 Ziffern.";
        }
    }
    if (run.catering) {
        require("catering.preference");
        if (text(values, "catering.note") != "" && values["consents.healthData"] !== true) {
            errors["consents.healthData"] = requiredMessages["consents.healthData"];
        }
    }
    if (values["consents.terms"] !== true) {
        errors["consents.terms"] = requiredMessages["consents.terms"];
    }
    if (values["consents.privacy"] !== true) {
        errors["consents.privacy"] = requiredMessages["consents.privacy"];
    }
    for (const field of fieldOrder) {
        const maxLength = maxLengths[field] || defaultMaxLength;
        if (errors[field] == null && text(values, field).length > maxLength) {
            errors[field] = "Der Text ist zu lang (höchstens " + maxLength + " Zeichen).";
        }
    }
    return errors;
}

/// The field of the form an error of the API belongs to, e.g.
/// "consents.terms.textVersion" → "consents.terms", null for errors that
/// belong to no field (e.g. "runId").
export function formField(apiField) {
    let result = null;
    if (apiField != null) {
        const parts = apiField.split(".");
        while (result == null && parts.length > 0) {
            const candidate = parts.join(".");
            result = fieldOrder.includes(candidate) ? candidate : null;
            parts.pop();
        }
        if (result == null && apiField == "invoiceAddress") {
            result = "invoiceAddress.street";
        } else if (result == null && apiField == "catering") {
            result = "catering.preference";
        }
    }
    return result;
}
