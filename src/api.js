/// Calls of the workshop API (see openapi.yaml in the app repo).

export const defaultApiBase = "https://api.blaulichtplaner.app/api/workshops/v1";

export class ApiError extends Error {
    constructor(status, code, message, { field = null, retryAfter = null } = {}) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.field = field;
        this.retryAfter = retryAfter;
    }
}

const networkMessage = "Die Verbindung ist fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung "
    + "und versuchen Sie es erneut.";

/// The URL of the terms below [base]. The API builds the URL from the host of
/// the request, which is wrong for the direct function URL and the emulator.
export function resolveTermsUrl(base, url) {
    const match = typeof url == "string" ? url.match(/\/terms\/[^/?#]+\/[^/?#]+$/) : null;
    return match != null ? trimBase(base) + match[0] : url;
}

function trimBase(base) {
    return (base || defaultApiBase).replace(/\/+$/, "");
}

async function errorFrom(response) {
    let body = null;
    try {
        body = await response.json();
    } catch (e) {
        // no JSON, e.g. an error page of a proxy
    }
    const retryAfter = response.headers.get("Retry-After");
    return new ApiError(response.status, (body && body.code) || "httpError",
        (body && body.message) || "Die Anfrage ist fehlgeschlagen (" + response.status + ").",
        { field: (body && body.field) || null, retryAfter: retryAfter != null ? Number(retryAfter) : null });
}

export class WorkshopApi {
    constructor({ base = defaultApiBase, key, fetch = null } = {}) {
        this.base = trimBase(base);
        this.key = key;
        this.fetchFunction = fetch || ((...args) => globalThis.fetch(...args));
        this.etag = null;
        this.data = null;
    }

    async request(url, options) {
        let response;
        try {
            response = await this.fetchFunction(url, { credentials: "omit", ...options });
        } catch (e) {
            throw new ApiError(0, "network", networkMessage);
        }
        return response;
    }

    /// The runs and options, { runs, options, changed }. With an ETag the
    /// API answers 304 if nothing changed, then the last data is returned.
    async loadRuns() {
        const headers = { "Accept": "application/json" };
        if (this.etag != null && this.data != null) {
            headers["If-None-Match"] = this.etag;
        }
        // the key in the query: no preflight and the CDN may cache the list
        const response = await this.request(this.base + "/runs?key=" + encodeURIComponent(this.key), { headers });
        let changed = true;
        if (response.status == 304 && this.data != null) {
            changed = false;
        } else if (response.ok) {
            const body = await response.json();
            this.data = { runs: Array.isArray(body.runs) ? body.runs : [], options: body.options || {} };
            this.etag = response.headers.get("ETag");
        } else {
            throw await errorFrom(response);
        }
        return { ...this.data, changed };
    }

    /// The terms { title, text, version } from terms.url of a run.
    async loadTerms(url) {
        const response = await this.request(resolveTermsUrl(this.base, url), { headers: { "Accept": "application/json" } });
        if (!response.ok) {
            throw await errorFrom(response);
        }
        return await response.json();
    }

    /// Sends the registration, the answer is { registrationId, runId, status }.
    /// A repeated call with the same registrationId returns the same answer.
    async register(body) {
        const response = await this.request(this.base + "/registrations", {
            method: "POST",
            headers: {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": "Bearer " + this.key,
                "Idempotency-Key": body.registrationId,
            },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            throw await errorFrom(response);
        }
        return await response.json();
    }
}
