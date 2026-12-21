// Test data in the Firestore emulator via its REST API. All documents of the
// test have ids starting with "e2e-wsclient" and are removed afterwards, the
// other data of the emulator stays untouched.

export const projectId = process.env.BLP_PROJECT_ID || "blaulichtplaner";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const functionsHost = process.env.FUNCTIONS_EMULATOR_HOST || "127.0.0.1:5001";
const documents = `projects/${projectId}/databases/(default)/documents`;
const baseUrl = `http://${firestoreHost}/v1/${documents}`;

export const apiBase = `http://${functionsHost}/${projectId}/europe-west1/workshopsApi-v1`;
export const key = "blp_pk_e2eWsclientKey0000000001";
export const origin = "http://localhost:4173";
export const companyPath = "companies/e2e-wsclient-company";
export const termsPath = companyPath + "/workshopTerms/e2e-wsclient-terms";
export const runIds = {
    open: "e2e-wsclient-open", onePrice: "e2e-wsclient-one-price", bookedOut: "e2e-wsclient-booked",
    cancelled: "e2e-wsclient-cancelled", registrationClosed: "e2e-wsclient-registration-closed",
};

export class Ref {
    constructor(path) {
        this.path = path;
    }
}

function encode(value) {
    let result;
    if (value === null || value === undefined) {
        result = { nullValue: null };
    } else if (value instanceof Ref) {
        result = { referenceValue: `${documents}/${value.path}` };
    } else if (value instanceof Date) {
        result = { timestampValue: value.toISOString() };
    } else if (Array.isArray(value)) {
        result = { arrayValue: { values: value.map(encode) } };
    } else if (typeof value == "object") {
        result = { mapValue: { fields: encodeFields(value) } };
    } else if (typeof value == "boolean") {
        result = { booleanValue: value };
    } else if (typeof value == "number") {
        result = Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
    } else {
        result = { stringValue: String(value) };
    }
    return result;
}

function encodeFields(object) {
    return Object.fromEntries(Object.entries(object).map(([name, value]) => [name, encode(value)]));
}

function decode(value) {
    const [type, content] = Object.entries(value)[0];
    let result;
    if (type == "mapValue") {
        result = decodeFields(content.fields || {});
    } else if (type == "arrayValue") {
        result = (content.values || []).map(decode);
    } else if (type == "integerValue") {
        result = Number(content);
    } else {
        result = content;
    }
    return result;
}

function decodeFields(fields) {
    return Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, decode(value)]));
}

async function request(method, path, body) {
    const response = await fetch(`${baseUrl}/${path}`, {
        method,
        headers: { "Authorization": "Bearer owner", "Content-Type": "application/json" },
        body: body != null ? JSON.stringify(body) : undefined,
    });
    if (!response.ok && response.status != 404) {
        throw new Error(`Firestore emulator: ${method} ${path} → ${response.status} ${await response.text()}`);
    }
    return response.status == 404 ? null : response.json();
}

export async function setDocument(path, data) {
    await request("PATCH", path, { fields: encodeFields(data) });
}

export async function deleteDocument(path) {
    await request("DELETE", path);
}

/// The documents of a collection as [{ id, path, data }].
export async function listDocuments(path) {
    const result = await request("GET", path + "?pageSize=300");
    return ((result && result.documents) || []).map((document) => {
        const relativePath = document.name.substring(documents.length + 1);
        return { id: relativePath.split("/").pop(), path: relativePath, data: decodeFields(document.fields || {}) };
    });
}

export async function checkEmulator() {
    const response = await fetch(`${apiBase}/runs`).catch(() => null);
    if (response == null) {
        throw new Error(`Die Function workshopsApi-v1 läuft nicht im Emulator (${apiBase}). `
            + "Bitte den Emulator im App-Repo starten, z. B. mit launch_dev_emulator.sh.");
    }
}

const day = 24 * 60 * 60 * 1000;

function runData(extra) {
    const from = new Date(Date.now() + 30 * day);
    from.setUTCHours(8, 0, 0, 0);
    const to = new Date(from.valueOf() + 8 * 60 * 60 * 1000);
    return {
        companyRef: new Ref(companyPath),
        locationRef: new Ref("locations/e2e-wsclient-location"),
        templateRef: new Ref(companyPath + "/workshopTemplates/e2e-wsclient-template"),
        termsRef: new Ref(termsPath),
        label: "E2E Notfalltraining",
        status: "planned",
        websitePublished: true,
        maxParticipants: 10,
        acceptRegistrationsAutomatically: true,
        cateringEnabled: true,
        photoVideoConsentEnabled: true,
        note: "Bitte bequeme Kleidung mitbringen.",
        registrationDeadline: new Date(from.valueOf() - 7 * day),
        from: from,
        to: to,
        prices: [
            { id: "default", companyRef: null, label: "Regulärer Preis", grossPriceInCent: 25000, public: true },
            { id: "partner", companyRef: new Ref("companies/e2e-wsclient-partner"), label: "Partnerpreis",
                grossPriceInCent: 18000, public: true },
        ],
        statistics: { confirmed: 0 },
        ...extra,
    };
}

async function createRun(id, extra) {
    const data = runData(extra);
    await setDocument("workshopRuns/" + id, data);
    await setDocument(`workshopRuns/${id}/units/u1`, { from: data.from, to: data.to, online: false, room: "Schulungsraum 1" });
}

export const termsText = "§ 1 Die Teilnahme setzt eine Anmeldung voraus.";

export async function seed() {
    await cleanUp();
    await setDocument(companyPath, { name: "E2E Rettungsdienst" });
    await setDocument("workshopApiKeys/" + key, {
        companyRef: new Ref(companyPath),
        label: "E2E workshop-client",
        allowedOrigins: [origin],
        expires: new Date(Date.now() + 365 * day),
        revoked: null,
    });
    await setDocument("locations/e2e-wsclient-location", {
        locationLabel: "Rettungswache Nord", street: "Hauptstraße", no: "5", postalCode: "12345", city: "Musterstadt",
    });
    await setDocument(companyPath + "/workshopTemplates/e2e-wsclient-template", { label: "Notfalltraining", code: "e2e-kurs" });
    await setTerms(termsText);
    await createRun(runIds.open, {});
    await createRun(runIds.onePrice, {
        label: "E2E Ein Preis", cateringEnabled: false, photoVideoConsentEnabled: false, note: null,
        prices: [{ id: "default", companyRef: null, label: "Regulärer Preis", grossPriceInCent: 12000, public: true }],
    });
    await createRun(runIds.registrationClosed, { label: "E2E Anmeldung beendet", registrationClosed: true });
    await createRun(runIds.bookedOut, { label: "E2E Ausgebucht", maxParticipants: 2, statistics: { confirmed: 2 } });
    await createRun(runIds.cancelled, { label: "E2E Abgesagt", status: "cancelled", cancellationReason: "Zu wenige Anmeldungen" });
}

export async function setTerms(text) {
    await setDocument(termsPath, { title: "Teilnahmebedingungen E2E", text: text });
}

/// Changes fields of a run, e.g. "Ausschreibung beenden" in the app.
export async function updateRun(runId, data) {
    const mask = Object.keys(data).map((name) => "updateMask.fieldPaths=" + encodeURIComponent(name)).join("&");
    await request("PATCH", `workshopRuns/${runId}?${mask}`, { fields: encodeFields(data) });
}

export async function registrations(runId) {
    return listDocuments(`workshopRuns/${runId}/registrations`);
}

export async function cleanUp() {
    for (const runId of Object.values(runIds)) {
        for (const document of await registrations(runId)) {
            await deleteDocument(document.path);
        }
        await deleteDocument(`workshopRuns/${runId}/units/u1`);
        await deleteDocument(`workshopRuns/${runId}`);
    }
    for (const document of await listDocuments(`workshopApiKeys/${key}/apiLogs`)) {
        await deleteDocument(document.path);
    }
    // counters of the rate limit of registrations per IP address (5 in 10 minutes)
    for (const document of await listDocuments("workshopApiRateLimits")) {
        if (document.id.startsWith("registration_")) {
            await deleteDocument(document.path);
        }
    }
    await deleteDocument("workshopApiKeys/" + key);
    await deleteDocument(termsPath);
    await deleteDocument(companyPath + "/workshopTemplates/e2e-wsclient-template");
    await deleteDocument("locations/e2e-wsclient-location");
    await deleteDocument(companyPath);
}
