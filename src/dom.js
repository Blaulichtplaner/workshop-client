/// h("p", { class: "hint" }, "Text", child): creates an element. Texts are
/// always added as text nodes, so data of the API can't inject markup.
export function h(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes || {})) {
        if (value == null || value === false) {
            continue;
        } else if (name.startsWith("on") && typeof value == "function") {
            element.addEventListener(name.substring(2).toLowerCase(), value);
        } else if (value === true) {
            element.setAttribute(name, "");
        } else {
            element.setAttribute(name, String(value));
        }
    }
    for (const child of children.flat(Infinity)) {
        if (child != null && child !== false) {
            element.append(typeof child == "object" ? child : String(child));
        }
    }
    return element;
}
