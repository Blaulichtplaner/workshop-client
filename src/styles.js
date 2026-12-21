/// Styles of <blp-workshops>. Websites adapt them with the custom properties
/// --blp-*, set on the element or a parent, e.g.
///   blp-workshops { --blp-color-primary: #b00020; --blp-radius: 0; }
export const styles = `
:host {
    --_font-family: var(--blp-font-family, inherit);
    --_font-size: var(--blp-font-size, 1rem);
    --_heading-font-family: var(--blp-heading-font-family, var(--_font-family));
    --_text: var(--blp-color-text, #1f2328);
    --_muted: var(--blp-color-muted, #57606a);
    --_background: var(--blp-color-background, transparent);
    --_surface: var(--blp-color-surface, #ffffff);
    --_border: var(--blp-color-border, #c9cfd6);
    --_primary: var(--blp-color-primary, #0b5cad);
    --_primary-text: var(--blp-color-primary-text, #ffffff);
    --_focus: var(--blp-color-focus, var(--_primary));
    --_error: var(--blp-color-error, #b3261e);
    --_success: var(--blp-color-success, #1a7f37);
    --_success-background: var(--blp-color-success-background, #e8f5ec);
    --_warning: var(--blp-color-warning, #8a5300);
    --_warning-background: var(--blp-color-warning-background, #fff4e0);
    --_neutral-background: var(--blp-color-neutral-background, #eef1f4);
    --_booked-out: var(--blp-color-booked-out, var(--_muted));
    --_booked-out-background: var(--blp-color-booked-out-background, var(--_neutral-background));
    --_radius: var(--blp-radius, 0.5rem);
    --_space: var(--blp-spacing, 1rem);
    --_max-width: var(--blp-max-width, 60rem);

    display: block;
    container-type: inline-size;
    color: var(--_text);
    background: var(--_background);
    font-family: var(--_font-family);
    font-size: var(--_font-size);
    line-height: 1.5;
}
:host([hidden]) { display: none; }
*, *::before, *::after { box-sizing: border-box; }

.root { max-width: var(--_max-width); margin: 0 auto; }
h2, h3, h4 { font-family: var(--_heading-font-family); line-height: 1.25; margin: 0 0 calc(var(--_space) * 0.5); }
h2 { font-size: 1.5em; }
h3 { font-size: 1.2em; }
h4 { font-size: 1.05em; }
p { margin: 0 0 calc(var(--_space) * 0.75); }
a { color: var(--_primary); }
:focus-visible { outline: 3px solid var(--_focus); outline-offset: 2px; }
.muted { color: var(--_muted); }
.pre-line { white-space: pre-line; }
.visually-hidden {
    position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

.message {
    padding: calc(var(--_space) * 0.75) var(--_space);
    border-radius: var(--_radius);
    background: var(--_neutral-background);
    margin: 0 0 var(--_space);
}
.message.error { background: #fdecea; color: var(--_error); border-left: 4px solid var(--_error); }
.message.success { background: var(--_success-background); color: var(--_success); border-left: 4px solid var(--_success); }
.message.warning { background: var(--_warning-background); color: var(--_warning); border-left: 4px solid var(--_warning); }
.message > :last-child { margin-bottom: 0; }

.runs { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--_space); }
@container (min-width: 40rem) { .runs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (min-width: 64rem) { .runs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }

.card {
    position: relative;
    display: flex; flex-direction: column; gap: calc(var(--_space) * 0.5);
    height: 100%;
    padding: var(--_space);
    background: var(--_surface);
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
}
.card:hover { border-color: var(--_primary); }
.card:focus-within { outline: 3px solid var(--_focus); outline-offset: 2px; }
.card h3 { margin: 0; }
.card h3 a { color: inherit; text-decoration: none; }
.card h3 a:focus-visible { outline: none; }
/* the whole card opens the run */
.card h3 a::after { content: ""; position: absolute; inset: 0; border-radius: var(--_radius); }
.card ul { margin: 0; padding: 0; list-style: none; }
.facts { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: calc(var(--_space) * 0.25) calc(var(--_space) * 0.75); }
.facts div { display: contents; }
.facts dt { color: var(--_muted); }
.facts dd { margin: 0; }
.facts ul { margin: 0; padding: 0; list-style: none; }

.badge {
    display: inline-block; align-self: flex-start;
    padding: 0.1em 0.6em;
    border-radius: 999px;
    font-size: 0.875em; font-weight: 600;
    background: var(--_neutral-background); color: var(--_text);
}
.badge.available { background: var(--_success-background); color: var(--_success); }
.badge.few { background: var(--_warning-background); color: var(--_warning); }
.badge.bookedOut { background: var(--_booked-out-background); color: var(--_booked-out); }
.badge.registrationClosed, .badge.unavailable { background: var(--_neutral-background); color: var(--_muted); }
.badge.cancelled { background: #fdecea; color: var(--_error); }

.back { display: inline-block; margin-bottom: var(--_space); }
.detail-header { display: flex; flex-wrap: wrap; gap: calc(var(--_space) * 0.5) var(--_space); align-items: baseline; }
.detail-header h2 { margin-right: auto; }
.detail-header h2:focus { outline: none; }
.section {
    margin: var(--_space) 0;
    padding: var(--_space);
    background: var(--_surface);
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
}
.units { margin: 0; padding-left: 1.2em; }

form { display: grid; gap: var(--_space); }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
legend { padding: 0; font-weight: 600; margin-bottom: calc(var(--_space) * 0.5); font-size: 1.05em; }
.grid { display: grid; gap: var(--_space); }
@container (min-width: 40rem) {
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .grid .wide { grid-column: 1 / -1; }
}
.field { display: flex; flex-direction: column; gap: 0.25em; min-width: 0; }
.field label, .field .label { font-weight: 600; }
.required-mark { color: var(--_error); }
.hint { font-size: 0.875em; color: var(--_muted); margin: 0; }
.field-error { font-size: 0.875em; color: var(--_error); font-weight: 600; margin: 0; }
.field-error:empty { display: none; }
input[type="text"], input[type="email"], input[type="tel"], select, textarea {
    width: 100%;
    font: inherit; color: var(--_text);
    padding: 0.5em 0.65em;
    background: var(--_surface);
    border: 1px solid var(--_border);
    border-radius: calc(var(--_radius) * 0.75);
    min-height: 2.75em;
}
textarea { min-height: 5em; resize: vertical; }
[aria-invalid="true"] { border-color: var(--_error); box-shadow: 0 0 0 1px var(--_error); }
.choice { display: flex; gap: 0.6em; align-items: flex-start; padding: 0.25em 0; }
.choice input { width: 1.2em; height: 1.2em; margin: 0.15em 0 0; flex: none; accent-color: var(--_primary); }
.choice label { font-weight: normal; }
.choice-error { margin-left: 1.8em; }
.honeypot { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }

button {
    font: inherit; cursor: pointer;
    border-radius: calc(var(--_radius) * 0.75);
    min-height: 2.75em;
    padding: 0.5em 1.25em;
}
button.primary { background: var(--_primary); color: var(--_primary-text); border: 1px solid var(--_primary); font-weight: 600; }
button.primary[disabled] { opacity: 0.6; cursor: progress; }
button.secondary { background: var(--_surface); color: var(--_primary); border: 1px solid var(--_primary); }
button.link { background: none; border: 0; padding: 0; min-height: 0; color: var(--_primary); text-decoration: underline; font: inherit; }
.actions { display: flex; flex-wrap: wrap; gap: var(--_space); align-items: center; }

dialog {
    width: min(42rem, calc(100vw - 2rem));
    max-height: calc(100vh - 2rem);
    padding: 0;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    color: var(--_text);
    background: var(--_surface);
    font-family: var(--_font-family);
}
dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
.dialog-body { padding: var(--_space); overflow: auto; max-height: calc(100vh - 9rem); }
.dialog-actions { padding: var(--_space); border-top: 1px solid var(--_border); display: flex; justify-content: flex-end; gap: var(--_space); }

@media (prefers-reduced-motion: no-preference) {
    .card { transition: border-color 0.15s; }
}
`;
