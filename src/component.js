import { WorkshopApi, defaultApiBase } from "./api.js";
import { fieldOrder, formField, validateRegistration } from "./validation.js";
import { buildRegistration, createRegistrationId } from "./registration.js";
import {
    closedRunMessage, formatDateTime, formatLocation, formatPrice, formatSeats, formatUnit, retryText, runState,
} from "./format.js";
import { styles } from "./styles.js";
import { h } from "./dom.js";

/// the list is loaded again after this time while the page is visible
export const refreshInterval = 10 * 60 * 1000;
const hashParameter = "workshop";
const countries = ["DE", "AT", "CH", "LU", "NL", "BE", "FR", "IT", "PL", "CZ", "DK"];

const resultMessages = {
    confirmed: "Ihre Anmeldung ist bestätigt. Sie erhalten eine E-Mail.",
    pending: "Ihre Anmeldung ist eingegangen. Sie erhalten eine E-Mail, sobald sie bestätigt ist.",
    rejected: "Ihre Anmeldung wurde abgelehnt. Bitte wenden Sie sich an den Veranstalter.",
};

const closedMessages = {
    cancelled: "Eine Anmeldung ist nicht möglich, weil die Durchführung abgesagt wurde.",
    bookedOut: "Alle Plätze sind belegt. Eine Anmeldung ist nicht mehr möglich.",
    registrationClosed: "Die Anmeldung ist beendet. Eine Anmeldung ist nicht mehr möglich.",
    unavailable: "Eine Anmeldung ist zurzeit nicht möglich.",
};

let instances = 0;

/// The id of the run in the URL (#workshop=<runId>), null for the list.
function selectedRunId() {
    const hash = window.location.hash.replace(/^#/, "");
    return hash != "" ? new URLSearchParams(hash).get(hashParameter) : null;
}

function countryName(code) {
    let result = code;
    try {
        result = new Intl.DisplayNames(["de"], { type: "region" }).of(code) || code;
    } catch (e) {
        // older browsers show the code
    }
    return result;
}

function formValues(form) {
    const values = {};
    for (const element of form.elements) {
        if (!element.name) {
            continue;
        } else if (element.type == "checkbox") {
            values[element.name] = element.checked;
        } else if (element.type == "radio") {
            if (element.checked) {
                values[element.name] = element.value;
            } else if (!(element.name in values)) {
                values[element.name] = "";
            }
        } else {
            values[element.name] = element.value;
        }
    }
    return values;
}

/// <blp-workshops key="blp_pk_…" privacy-url="…">: list of the runs, details
/// and registration form of a company.
export class BlpWorkshops extends HTMLElement {
    static get observedAttributes() {
        return ["key", "api", "template", "privacy-url", "hide-list-prices"];
    }

    constructor() {
        super();
        this.idPrefix = "blp-workshops-" + (++instances) + "-";
        this.attachShadow({ mode: "open" });
        this.container = h("div", { class: "root", part: "root" });
        this.shadowRoot.append(h("style", {}, styles), this.container);
        this.api = null;
        this.runs = null;
        this.options = {};
        this.loadError = null;
        this.loading = false;
        this.lastLoad = 0;
        this.detail = null;
        this.lastRunId = null;
        this.termsCache = new Map();
        this.connected = false;
        this.onHashChange = () => this.render({ focus: true });
        this.onVisibilityChange = () => {
            if (document.visibilityState == "visible" && Date.now() - this.lastLoad >= refreshInterval) {
                this.load();
            }
        };
    }

    connectedCallback() {
        this.connected = true;
        window.addEventListener("hashchange", this.onHashChange);
        document.addEventListener("visibilitychange", this.onVisibilityChange);
        this.timer = setInterval(() => {
            if (document.visibilityState == "visible") {
                this.load();
            }
        }, refreshInterval);
        this.load();
    }

    disconnectedCallback() {
        this.connected = false;
        window.removeEventListener("hashchange", this.onHashChange);
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        clearInterval(this.timer);
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (this.connected && oldValue !== newValue) {
            if (name == "key" || name == "api") {
                this.api = null;
                this.runs = null;
                this.detail = null;
                this.load();
            } else {
                this.detail = null;
                this.render();
            }
        }
    }

    config() {
        const key = (this.getAttribute("key") || "").trim();
        const privacyUrl = (this.getAttribute("privacy-url") || "").trim();
        let error = null;
        if (key == "") {
            error = "Das Attribut key mit dem Webseiten-Schlüssel fehlt.";
        } else if (privacyUrl == "") {
            error = "Das Attribut privacy-url mit der Adresse der Datenschutzerklärung fehlt.";
        }
        return {
            key: key,
            privacyUrl: privacyUrl,
            api: (this.getAttribute("api") || "").trim() || defaultApiBase,
            source: (this.getAttribute("source") || "").trim() || null,
            templates: (this.getAttribute("template") || "").split(",").map((code) => code.trim()).filter((code) => code),
            hideListPrices: this.hasAttribute("hide-list-prices"),
            error: error,
        };
    }

    /// Loads the runs, with ETag only changes are rendered.
    async load() {
        const config = this.config();
        if (config.error != null) {
            console.error("<blp-workshops>: " + config.error);
            this.render();
            return;
        }
        if (this.api == null) {
            this.api = new WorkshopApi({ base: config.api, key: config.key });
        }
        if (this.loading) {
            return;
        }
        const api = this.api;
        this.loading = true;
        if (this.runs == null) {
            this.render();
        }
        try {
            const result = await api.loadRuns();
            if (api === this.api) {
                const first = this.runs == null;
                this.runs = result.runs;
                this.options = result.options || {};
                this.loadError = null;
                this.lastLoad = Date.now();
                if (result.changed || first) {
                    this.render();
                }
            }
        } catch (e) {
            if (api === this.api) {
                console.error("<blp-workshops>: " + e.message);
                this.loadError = e;
                if (this.runs == null) {
                    this.render();
                }
            }
        } finally {
            this.loading = false;
        }
    }

    visibleRuns() {
        const templates = this.config().templates;
        const start = (run) => (run.units && run.units.length > 0 ? run.units[0].from : "") || "";
        return (this.runs || [])
            .filter((run) => templates.length == 0 || templates.includes(run.templateCode))
            .sort((a, b) => start(a).localeCompare(start(b)));
    }

    render({ focus = false } = {}) {
        const config = this.config();
        let view;
        if (config.error != null) {
            view = h("p", { class: "message error", role: "alert" }, config.error);
        } else if (this.runs == null && this.loadError == null) {
            view = h("p", { class: "message", role: "status" }, "Termine werden geladen …");
        } else if (this.runs == null) {
            view = this.renderLoadError();
        } else {
            const runId = selectedRunId();
            view = runId != null ? this.renderDetail(runId) : this.renderList();
        }
        if (this.container.firstChild !== view || this.container.childNodes.length != 1) {
            this.container.replaceChildren(view);
            if (focus) {
                this.focusView();
            }
        }
    }

    focusView() {
        const target = this.detail != null
            ? this.detail.element.querySelector("h2")
            : (this.lastRunId != null
                ? this.container.querySelector("a[data-run=\"" + CSS.escape(this.lastRunId) + "\"]") : null);
        if (target != null) {
            target.focus({ preventScroll: true });
            if (this.detail != null) {
                this.scrollIntoView({ block: "start" });
            }
        }
    }

    renderLoadError() {
        const error = this.loadError;
        const operatorError = error.status == 401 || error.status == 403;
        return h("div", { class: "message error", role: "alert" },
            h("p", {}, "Die Termine konnten nicht geladen werden."
                + (operatorError ? " " + error.message : (error.code == "network" ? " " + error.message : ""))),
            h("button", {
                type: "button", class: "secondary", onclick: () => {
                    this.loadError = null;
                    this.load();
                },
            }, "Erneut versuchen"));
    }

    renderList() {
        this.detail = null;
        const runs = this.visibleRuns();
        return runs.length == 0
            ? h("p", { class: "message", part: "empty" }, "Zurzeit sind keine Termine geplant.")
            : h("ul", { class: "runs", part: "list" }, runs.map((run) => h("li", {}, this.renderCard(run))));
    }

    fact(label, value) {
        return value == null || value === "" ? null : h("div", {}, h("dt", {}, label), h("dd", {}, value));
    }

    prices(run) {
        const prices = run.prices || [];
        let result = null;
        if (prices.length == 1) {
            result = formatPrice(prices[0].amountInCent, prices[0].currency);
        } else if (prices.length > 1) {
            result = h("ul", {}, prices.map((price) =>
                h("li", {}, formatPrice(price.amountInCent, price.currency) + " (" + price.label + ")")));
        }
        return result;
    }

    units(run) {
        const units = run.units || [];
        return units.length == 0 ? "Termine folgen" : h("ul", {}, units.map((unit) => h("li", {}, formatUnit(unit))));
    }

    renderCard(run) {
        const state = runState(run);
        const showPrices = !this.config().hideListPrices;
        return h("article", { class: "card", part: "card" },
            h("h3", {}, h("a", { "href": "#" + hashParameter + "=" + encodeURIComponent(run.id), "data-run": run.id },
                run.title)),
            h("span", { class: "badge " + state.code, part: "badge" }, state.label),
            h("dl", { class: "facts" },
                this.fact((run.units || []).length > 1 ? "Termine" : "Termin", this.units(run)),
                this.fact("Ort", formatLocation(run)),
                showPrices ? this.fact((run.prices || []).length > 1 ? "Preise" : "Preis", this.prices(run)) : null,
                state.open ? this.fact("Plätze", formatSeats(run.seats)) : null,
                state.code == "cancelled" ? this.fact("Grund", run.cancellationReason) : null));
    }

    backLink() {
        return h("a", {
            href: "#", class: "back", onclick: (event) => {
                event.preventDefault();
                this.closeDetail();
            },
        }, "← Alle Termine");
    }

    closeDetail() {
        this.lastRunId = this.detail != null ? this.detail.runId : null;
        // without the fragment, the back button of the browser opens the run again
        history.pushState(history.state, "", window.location.pathname + window.location.search);
        this.render({ focus: true });
    }

    renderDetail(runId) {
        const run = this.visibleRuns().find((candidate) => candidate.id == runId);
        let result;
        if (run == null) {
            this.detail = null;
            result = h("div", { part: "detail" }, this.backLink(),
                h("p", { class: "message warning", role: "status" },
                    "Diesen Termin gibt es nicht mehr. Bitte wählen Sie einen anderen Termin."));
        } else if (this.detail != null && this.detail.runId == runId) {
            // a refresh of the list keeps what was entered in the form
            const wasOpen = runState(this.detail.run).open;
            this.detail.run = run;
            this.detail.info.replaceChildren(...this.renderInfo(run));
            if (wasOpen != runState(run).open && this.detail.result == null) {
                this.renderFormArea();
            }
            result = this.detail.element;
        } else {
            const info = h("div", { class: "section", part: "info" });
            const formArea = h("div", { class: "section", part: "registration" });
            this.detail = {
                runId: runId,
                run: run,
                registrationId: createRegistrationId(),
                consentTimes: {},
                submitting: false,
                result: null,
                info: info,
                formArea: formArea,
                element: h("div", { part: "detail" }, this.backLink(), info, formArea),
            };
            info.replaceChildren(...this.renderInfo(run));
            this.renderFormArea();
            result = this.detail.element;
        }
        return result;
    }

    renderInfo(run) {
        const state = runState(run);
        return [
            h("div", { class: "detail-header" },
                h("h2", { tabindex: "-1" }, run.title),
                h("span", { class: "badge " + state.code, part: "badge" }, state.label)),
            state.code == "cancelled"
                ? h("p", { class: "message warning" }, "Diese Durchführung wurde abgesagt."
                    + (run.cancellationReason ? " Grund: " + run.cancellationReason : ""))
                : null,
            run.note ? h("p", { class: "pre-line" }, run.note) : null,
            h("dl", { class: "facts" },
                this.fact("Ort", formatLocation(run)),
                this.fact((run.prices || []).length > 1 ? "Preise" : "Preis", this.prices(run)),
                state.open ? this.fact("Plätze", formatSeats(run.seats)) : null,
                run.registrationDeadline && state.open
                    ? this.fact("Anmeldeschluss", formatDateTime(run.registrationDeadline)) : null),
            h("h3", {}, (run.units || []).length > 1 ? "Termine" : "Termin"),
            (run.units || []).length == 0
                ? h("p", {}, "Die Termine werden noch bekannt gegeben.")
                : h("ul", { class: "units" }, run.units.map((unit) => h("li", {}, formatUnit(unit),
                    unit.online ? " · Online" : (unit.room ? " · Raum: " + unit.room : "")))),
        ].filter((element) => element != null);
    }

    renderFormArea() {
        const detail = this.detail;
        const run = detail.run;
        const state = runState(run);
        let content;
        if (detail.result != null) {
            content = [
                h("h3", {}, "Anmeldung"),
                h("p", { class: "message success", role: "status", tabindex: "-1" },
                    resultMessages[detail.result.status] || resultMessages.pending),
                h("button", {
                    type: "button", class: "secondary", onclick: () => {
                        detail.result = null;
                        detail.registrationId = createRegistrationId();
                        detail.consentTimes = {};
                        this.renderFormArea();
                        const first = detail.formArea.querySelector("input, select");
                        if (first != null) {
                            first.focus();
                        }
                    },
                }, "Weitere Person anmelden"),
            ];
        } else if (!state.open) {
            content = [h("h3", {}, "Anmeldung"), h("p", { class: "message" }, closedMessages[state.code])];
        } else if (run.terms == null) {
            content = [h("h3", {}, "Anmeldung"), h("p", { class: "message" },
                "Die Anmeldung ist zurzeit nicht möglich. Bitte wenden Sie sich an den Veranstalter.")];
        } else {
            content = [h("h3", {}, "Anmeldung"), this.renderForm(run)];
        }
        detail.formArea.replaceChildren(...content);
    }

    fieldId(field, suffix = "") {
        return this.idPrefix + field.replace(/\./g, "-") + suffix;
    }

    describedBy(field, hint) {
        return [hint ? this.fieldId(field, "-hint") : null, this.fieldId(field, "-error")].filter((id) => id).join(" ");
    }

    label(field, text, required) {
        return h("label", { for: this.fieldId(field) }, text,
            required ? h("span", { class: "required-mark", "aria-hidden": "true" }, " *") : null);
    }

    hint(field, text) {
        return text ? h("p", { class: "hint", id: this.fieldId(field, "-hint") }, text) : null;
    }

    error(field, extraClass = "") {
        return h("p", { class: "field-error " + extraClass, id: this.fieldId(field, "-error") });
    }

    /// A text field, [type] text, email, tel or textarea.
    textField(field, text, { type = "text", required = false, hint = null, autocomplete = null, wide = false,
        maxlength = 200, inputmode = null, value = null } = {}) {
        const attributes = {
            id: this.fieldId(field), name: field, autocomplete: autocomplete, maxlength: maxlength,
            inputmode: inputmode, "aria-required": required ? "true" : null,
            "aria-describedby": this.describedBy(field, hint), value: value,
        };
        const control = type == "textarea" ? h("textarea", { ...attributes, value: null, rows: 3 }, value || "")
            : h("input", { ...attributes, type: type });
        return h("div", { class: "field" + (wide ? " wide" : "") },
            this.label(field, text, required), control, this.hint(field, hint), this.error(field));
    }

    selectField(field, text, options, { emptyLabel = "keine Angabe", autocomplete = null, value = "", hint = null } = {}) {
        return h("div", { class: "field" },
            this.label(field, text, false),
            h("select", {
                id: this.fieldId(field), name: field, autocomplete: autocomplete,
                "aria-describedby": this.describedBy(field, hint),
            },
            emptyLabel != null ? h("option", { value: "" }, emptyLabel) : null,
            options.map((option) => h("option", { value: option.value, selected: option.value == value }, option.label))),
            this.hint(field, hint), this.error(field));
    }

    radioGroup(field, legend, options, { required = false, hint = null, checked = null } = {}) {
        return h("fieldset", {
            "class": "field wide", "id": this.fieldId(field), "role": "radiogroup",
            "aria-describedby": this.describedBy(field, hint),
            "aria-required": required ? "true" : null, "tabindex": "-1",
        },
        h("legend", {}, legend,
            required ? h("span", { class: "required-mark", "aria-hidden": "true" }, " *") : null),
        options.map((option, index) => {
            const id = this.fieldId(field, "-" + index);
            return h("div", { class: "choice" },
                h("input", { type: "radio", id: id, name: field, value: option.value, checked: option.value == checked }),
                h("label", { for: id }, option.label));
        }),
        this.hint(field, hint), this.error(field));
    }

    checkbox(field, text, { required = false, hint = null, extra = null } = {}) {
        return h("div", { class: "field wide" },
            h("div", { class: "choice" },
                h("input", {
                    "type": "checkbox", "id": this.fieldId(field), "name": field,
                    "aria-required": required ? "true" : null, "aria-describedby": this.describedBy(field, hint),
                    "onchange": (event) => {
                        const name = field.split(".")[1];
                        if (event.target.checked) {
                            this.detail.consentTimes[name] = new Date();
                        } else {
                            delete this.detail.consentTimes[name];
                        }
                    },
                }),
                h("label", { for: this.fieldId(field) }, text,
                    required ? h("span", { class: "required-mark", "aria-hidden": "true" }, " *") : null)),
            extra != null ? h("div", { class: "choice-error" }, extra) : null,
            hint ? h("div", { class: "choice-error" }, this.hint(field, hint)) : null,
            this.error(field, "choice-error"));
    }

    renderForm(run) {
        const config = this.config();
        const options = this.options || {};
        const prices = run.prices || [];
        let priceElement = null;
        if (prices.length > 1) {
            priceElement = this.radioGroup("priceId", "Preis",
                prices.map((price) => ({
                    value: price.id, label: price.label + ": " + formatPrice(price.amountInCent, price.currency),
                })),
                {
                    required: true,
                    hint: "Wenn Sie einen ermäßigten Preis wählen, prüft die Kursleitung vor der Bestätigung, "
                        + "ob Sie ihn in Anspruch nehmen können.",
                });
        } else if (prices.length == 1) {
            priceElement = h("p", { class: "wide" }, h("strong", {}, "Preis: "),
                formatPrice(prices[0].amountInCent, prices[0].currency) + " (" + prices[0].label + ")");
        }
        const formError = h("div", { "class": "form-error", "role": "alert", "id": this.fieldId("form", "-error") });
        const button = h("button", { type: "submit", class: "primary", part: "submit" }, "Verbindlich anmelden");
        const form = h("form", { "novalidate": true, "aria-describedby": this.fieldId("form", "-note") },
            h("p", { class: "hint", id: this.fieldId("form", "-note") }, "Pflichtfelder sind mit * markiert."),
            priceElement != null ? h("div", { class: "grid" }, priceElement) : null,
            h("fieldset", {},
                h("legend", {}, "Ihre Angaben"),
                h("div", { class: "grid" },
                    this.selectField("gender", "Geschlecht", options.gender || [], { autocomplete: "sex" }),
                    this.selectField("title", "Titel", options.title || [],
                        { emptyLabel: "kein Titel", autocomplete: "honorific-prefix" }),
                    this.textField("firstName", "Vorname", { required: true, autocomplete: "given-name" }),
                    this.textField("lastName", "Nachname", { required: true, autocomplete: "family-name" }),
                    this.textField("email", "E-Mail", { type: "email", required: true, autocomplete: "email" }),
                    this.textField("phone", "Telefon", { type: "tel", autocomplete: "tel", maxlength: 50 }),
                    this.textField("profession", "Beruf", { autocomplete: "organization-title" }),
                    this.textField("organization", "Firma/Organisation", { autocomplete: "organization" }),
                    this.textField("efn", "EFN (Einheitliche Fortbildungsnummer)", {
                        inputmode: "numeric", maxlength: 20, autocomplete: "off",
                        hint: "Für Ärztinnen und Ärzte, damit die Fortbildungspunkte gemeldet werden können.",
                    }))),
            h("fieldset", {},
                h("legend", {}, "Rechnungsadresse"),
                h("p", { class: "hint" }, "Freiwillig. Wenn Sie eine Adresse angeben, sind Straße, PLZ und Ort nötig."),
                h("div", { class: "grid" },
                    this.textField("invoiceAddress.recipient", "Empfänger (z. B. Arbeitgeber)",
                        { autocomplete: "off", wide: true }),
                    this.textField("invoiceAddress.street", "Straße und Hausnummer",
                        { autocomplete: "street-address", wide: true }),
                    this.textField("invoiceAddress.zip", "PLZ", { autocomplete: "postal-code", maxlength: 10 }),
                    this.textField("invoiceAddress.city", "Ort", { autocomplete: "address-level2" }),
                    this.selectField("invoiceAddress.country", "Land",
                        countries.map((code) => ({ value: code, label: countryName(code) })),
                        { emptyLabel: null, autocomplete: "country", value: "DE" }))),
            run.catering ? h("fieldset", {},
                h("legend", {}, "Verpflegung"),
                h("div", { class: "grid" },
                    this.radioGroup("catering.preference", "Was möchten Sie essen?", options.cateringPreference || [],
                        { required: true }),
                    this.textField("catering.note", "Allergien und Unverträglichkeiten", {
                        type: "textarea", wide: true, maxlength: 1000,
                        hint: "Freiwillig. Diese Angaben sind Gesundheitsdaten und werden nach der letzten Einheit "
                            + "gelöscht.",
                    }))) : null,
            h("fieldset", {},
                h("legend", {}, "Bemerkung"),
                h("div", { class: "grid" },
                    this.textField("remark", "Bemerkung an den Veranstalter", {
                        type: "textarea", wide: true, maxlength: 2000,
                    }))),
            h("fieldset", {},
                h("legend", {}, "Einwilligungen"),
                h("div", { class: "grid" },
                    this.checkbox("consents.terms", "Ich habe die Teilnahmebedingungen gelesen und nehme sie an.", {
                        required: true,
                        extra: h("button", { type: "button", class: "link", onclick: (event) => this.openTerms(run, event.target) },
                            "Teilnahmebedingungen anzeigen"),
                    }),
                    this.checkbox("consents.privacy", "Ich habe die Datenschutzerklärung gelesen und bin einverstanden, "
                        + "dass meine Angaben für die Anmeldung verarbeitet werden.", {
                        required: true,
                        extra: h("a", { href: config.privacyUrl, target: "_blank", rel: "noopener noreferrer" },
                            "Datenschutzerklärung", h("span", { class: "visually-hidden" }, " (öffnet in einem neuen Fenster)")),
                    }),
                    run.catering ? this.checkbox("consents.healthData", "Ich willige ein, dass meine Angaben zu Allergien "
                        + "und Unverträglichkeiten für die Verpflegung verarbeitet werden. Sie werden nach der letzten "
                        + "Einheit gelöscht.", {
                        hint: "Erforderlich, wenn Sie Allergien oder Unverträglichkeiten angeben.",
                    }) : null,
                    run.photoVideoConsent ? this.checkbox("consents.photoVideo", "Ich bin einverstanden, dass während des "
                        + "Kurses Fotos und Videos aufgenommen werden, auf denen ich zu sehen bin.", {
                        hint: "Freiwillig. Sie können die Einwilligung jederzeit widerrufen.",
                    }) : null)),
            h("div", { "class": "honeypot", "aria-hidden": "true" },
                h("label", { for: this.fieldId("honeypot") }, "Bitte lassen Sie dieses Feld leer."),
                h("input", { type: "text", id: this.fieldId("honeypot"), name: "honeypot", tabindex: "-1", autocomplete: "off" })),
            formError,
            h("div", { class: "actions" }, button));
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            this.submit(form, button, formError);
        });
        return form;
    }

    /// Shows [errors] (field → message) at the fields, removes old ones.
    showErrors(form, errors) {
        for (const field of fieldOrder) {
            const errorElement = form.querySelector("#" + CSS.escape(this.fieldId(field, "-error")));
            if (errorElement == null) {
                continue;
            }
            const message = errors[field] || "";
            errorElement.textContent = message;
            const controls = form.querySelectorAll("[name=\"" + field + "\"]");
            for (const control of controls) {
                if (message != "") {
                    control.setAttribute("aria-invalid", "true");
                } else {
                    control.removeAttribute("aria-invalid");
                }
            }
        }
    }

    focusFirstError(form, errors) {
        const field = fieldOrder.find((name) => errors[name] != null
            && form.querySelector("[name=\"" + name + "\"]") != null);
        const control = field != null ? form.querySelector("[name=\"" + field + "\"]") : null;
        if (control != null) {
            control.focus();
        }
    }

    async submit(form, button, formError) {
        const detail = this.detail;
        if (detail == null || detail.submitting) {
            return;
        }
        const run = detail.run;
        const values = formValues(form);
        const errors = validateRegistration(values, run);
        this.showErrors(form, errors);
        if (Object.keys(errors).length > 0) {
            formError.replaceChildren(h("p", { class: "message error" }, "Bitte prüfen Sie die markierten Angaben."));
            this.focusFirstError(form, errors);
            return;
        }
        formError.replaceChildren();
        detail.submitting = true;
        button.disabled = true;
        button.textContent = "Anmeldung wird gesendet …";
        form.setAttribute("aria-busy", "true");
        const config = this.config();
        try {
            const body = buildRegistration({
                values: values, run: run, registrationId: detail.registrationId,
                source: config.source, privacyUrl: config.privacyUrl, consentTimes: detail.consentTimes,
            });
            detail.result = await this.api.register(body);
            if (this.detail === detail) {
                this.renderFormArea();
                const message = detail.formArea.querySelector(".message");
                if (message != null) {
                    message.focus();
                }
                // free seats have changed
                this.load();
            }
        } catch (e) {
            this.showSubmitError(form, formError, e);
        } finally {
            detail.submitting = false;
            button.disabled = false;
            button.textContent = "Verbindlich anmelden";
            form.removeAttribute("aria-busy");
        }
    }

    showSubmitError(form, formError, error) {
        let message = error.message;
        const errors = {};
        if (error.status == 429) {
            message = "Es wurden zu viele Anfragen gesendet. " + retryText(error.retryAfter);
        } else if (error.code == "termsOutdated") {
            const terms = form.querySelector("[name=\"consents.terms\"]");
            terms.checked = false;
            delete this.detail.consentTimes.terms;
            errors["consents.terms"] = "Die Teilnahmebedingungen haben sich geändert. "
                + "Bitte lesen Sie sie erneut und nehmen Sie sie an.";
            message = "Bitte prüfen Sie die markierten Angaben.";
            this.load();
        } else if (closedRunMessage(error.code) != null) {
            // the list shows the new status, the form is replaced
            message = closedRunMessage(error.code);
            this.load();
        } else {
            const field = formField(error.field);
            if (field != null && form.querySelector("[name=\"" + field + "\"]") != null) {
                errors[field] = error.message;
                message = "Bitte prüfen Sie die markierten Angaben.";
            } else if (error.status >= 500) {
                message = "Bei der Anmeldung ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.";
            }
        }
        this.showErrors(form, errors);
        formError.replaceChildren(h("p", { class: "message error" }, message));
        this.focusFirstError(form, errors);
    }

    /// Shows the terms of [run] in a dialog, they are loaded on first use.
    async openTerms(run, opener) {
        const titleId = this.fieldId("terms", "-title");
        const body = h("div", { class: "dialog-body" },
            h("h2", { id: titleId }, "Teilnahmebedingungen"),
            h("p", { role: "status" }, "Die Teilnahmebedingungen werden geladen …"));
        const dialog = h("dialog", { "aria-labelledby": titleId, "part": "dialog" },
            body,
            h("div", { class: "dialog-actions" },
                h("button", { type: "button", class: "secondary", onclick: () => dialog.close() }, "Schließen"),
                h("button", {
                    type: "button", class: "primary", onclick: () => {
                        const checkbox = this.shadowRoot.getElementById(this.fieldId("consents.terms"));
                        if (checkbox != null && !checkbox.checked) {
                            checkbox.checked = true;
                            checkbox.dispatchEvent(new Event("change"));
                        }
                        dialog.close();
                    },
                }, "Annehmen")));
        dialog.addEventListener("close", () => {
            dialog.remove();
            if (opener != null && opener.isConnected) {
                opener.focus();
            }
        });
        this.shadowRoot.append(dialog);
        dialog.showModal();
        const cacheKey = run.terms.url + "|" + run.terms.version;
        try {
            if (!this.termsCache.has(cacheKey)) {
                this.termsCache.set(cacheKey, this.api.loadTerms(run.terms.url));
            }
            const terms = await this.termsCache.get(cacheKey);
            body.replaceChildren(
                h("h2", { id: titleId }, terms.title || "Teilnahmebedingungen"),
                h("div", { class: "pre-line" }, terms.text || ""));
        } catch (e) {
            this.termsCache.delete(cacheKey);
            body.replaceChildren(
                h("h2", { id: titleId }, "Teilnahmebedingungen"),
                h("p", { class: "message error", role: "alert" },
                    "Die Teilnahmebedingungen konnten nicht geladen werden. " + e.message));
        }
    }
}
