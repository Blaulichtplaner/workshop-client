import { describe, expect, it } from "vitest";
import { ApiError, WorkshopApi, resolveTermsUrl } from "../src/api.js";
import { closedRunMessage, formatUnit, retryText, runState } from "../src/format.js";

function response(status, body, headers = {}) {
    return new Response(body == null ? null : JSON.stringify(body), { status, headers });
}

function fakeFetch(...responses) {
    const calls = [];
    const fetch = async (url, options) => {
        calls.push({ url, options });
        const next = responses.shift();
        if (next instanceof Error) {
            throw next;
        }
        return next;
    };
    return { fetch, calls };
}

describe("WorkshopApi", () => {
    it("loads the runs with the key in the query and sends the ETag again", async () => {
        const { fetch, calls } = fakeFetch(
            response(200, { runs: [{ id: "run1" }], options: { title: [] } }, { ETag: "\"v1\"" }),
            response(304, null),
        );
        const api = new WorkshopApi({ base: "https://api.example.org/v1/", key: "blp_pk_abc", fetch });
        expect(await api.loadRuns()).toEqual({ runs: [{ id: "run1" }], options: { title: [] }, changed: true });
        expect(calls[0].url).toBe("https://api.example.org/v1/runs?key=blp_pk_abc");
        expect(calls[0].options.headers["If-None-Match"]).toBeUndefined();
        expect(calls[0].options.credentials).toBe("omit");
        expect(await api.loadRuns()).toEqual({ runs: [{ id: "run1" }], options: { title: [] }, changed: false });
        expect(calls[1].options.headers["If-None-Match"]).toBe("\"v1\"");
    });

    it("sends the registration with key and Idempotency-Key", async () => {
        const { fetch, calls } = fakeFetch(response(201, { registrationId: "id1", runId: "run1", status: "pending" }));
        const api = new WorkshopApi({ base: "https://api.example.org/v1", key: "blp_pk_abc", fetch });
        const result = await api.register({ registrationId: "id1", runId: "run1" });
        expect(result.status).toBe("pending");
        expect(calls[0].url).toBe("https://api.example.org/v1/registrations");
        expect(calls[0].options.method).toBe("POST");
        expect(calls[0].options.headers).toMatchObject({
            "Authorization": "Bearer blp_pk_abc", "Idempotency-Key": "id1", "Content-Type": "application/json",
        });
        expect(JSON.parse(calls[0].options.body)).toEqual({ registrationId: "id1", runId: "run1" });
    });

    it("turns errors of the API into ApiError", async () => {
        const { fetch } = fakeFetch(
            response(422, { code: "invalidField", message: "Die EFN ist ungültig.", field: "efn" }),
            response(429, { code: "rateLimited", message: "Zu viele Anfragen." }, { "Retry-After": "125" }),
            new TypeError("Failed to fetch"),
        );
        const api = new WorkshopApi({ key: "blp_pk_abc", fetch });
        await expect(api.register({ registrationId: "id1" })).rejects.toMatchObject({
            status: 422, code: "invalidField", field: "efn", message: "Die EFN ist ungültig.",
        });
        await expect(api.register({ registrationId: "id1" })).rejects.toMatchObject({ status: 429, retryAfter: 125 });
        const error = await api.register({ registrationId: "id1" }).catch((e) => e);
        expect(error).toBeInstanceOf(ApiError);
        expect(error.code).toBe("network");
    });
});

describe("resolveTermsUrl", () => {
    it("loads the terms from the configured base", () => {
        expect(resolveTermsUrl("http://127.0.0.1:5001/p/europe-west1/workshopsApi-v1",
            "https://127.0.0.1:5001/api/workshops/v1/terms/company1/terms1"))
            .toBe("http://127.0.0.1:5001/p/europe-west1/workshopsApi-v1/terms/company1/terms1");
        expect(resolveTermsUrl("https://api.example.org/v1", "https://other.example.org/agb.html"))
            .toBe("https://other.example.org/agb.html");
    });
});

describe("format", () => {
    it("shows units in German time", () => {
        expect(formatUnit({ from: "2030-03-14T08:00:00Z", to: "2030-03-14T16:00:00Z" }))
            .toBe("Do., 14.03.2030, 09:00–17:00 Uhr");
        expect(formatUnit({ from: "2030-03-14T08:00:00Z", to: "2030-03-15T16:00:00Z" }))
            .toBe("Do., 14.03.2030, 09:00 Uhr bis Fr., 15.03.2030, 17:00 Uhr");
    });

    it("derives the status", () => {
        const now = new Date("2030-03-01T10:00:00Z");
        expect(runState({ status: "available" }, now).label).toBe("Plätze frei");
        expect(runState({ status: "few" }, now).label).toBe("Wenige Plätze");
        expect(runState({ status: "bookedOut" }, now)).toMatchObject({ label: "Ausgebucht", open: false });
        expect(runState({ status: "cancelled" }, now)).toMatchObject({ label: "Abgesagt", open: false });
        expect(runState({ status: "registrationClosed" }, now))
            .toMatchObject({ code: "registrationClosed", label: "Anmeldung beendet", open: false });
        // cancelled comes first, like in the API
        expect(runState({ status: "cancelled", registrationDeadline: "2030-02-28T22:59:59Z" }, now).code)
            .toBe("cancelled");
    });

    it("closes the registration after the deadline of a list that was loaded before", () => {
        const now = new Date("2030-03-01T10:00:00Z");
        expect(runState({ status: "available", registrationDeadline: "2030-02-28T22:59:59Z" }, now))
            .toMatchObject({ code: "registrationClosed", label: "Anmeldung beendet", open: false });
        expect(runState({ status: "bookedOut", registrationDeadline: "2030-02-28T22:59:59Z" }, now).code)
            .toBe("registrationClosed");
        expect(runState({ status: "available", registrationDeadline: "2030-03-01T22:59:59Z" }, now).open).toBe(true);
    });

    it("offers no registration for unknown status values", () => {
        expect(runState({ status: "waitingList" })).toMatchObject({ code: "unavailable", open: false });
        expect(runState({})).toMatchObject({ code: "unavailable", open: false });
    });

    it("has neutral messages for runs that were closed meanwhile", () => {
        expect(closedRunMessage("registrationClosed")).toBe("Die Anmeldung ist nicht mehr möglich.");
        expect(closedRunMessage("bookedOut")).toMatch(/Alle Plätze sind belegt/);
        expect(closedRunMessage("invalidField")).toBe(null);
    });

    it("rounds Retry-After up to minutes", () => {
        expect(retryText(30)).toBe("Bitte versuchen Sie es in 1 Minute erneut.");
        expect(retryText(125)).toBe("Bitte versuchen Sie es in 3 Minuten erneut.");
    });
});
