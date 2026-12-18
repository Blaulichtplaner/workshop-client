// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { BlpWorkshops } from "../src/component.js";
import { styles } from "../src/styles.js";

if (!customElements.get("blp-workshops-test")) {
    customElements.define("blp-workshops-test", class extends BlpWorkshops {});
}

const run = {
    id: "run1", title: "Kurs", status: "available",
    units: [{ from: "2030-03-14T08:00:00Z", to: "2030-03-14T16:00:00Z" }],
    prices: [{ id: "default", label: "Regulär", amountInCent: 25000, currency: "EUR" }],
    seats: { total: 10, free: 5 },
};

function card(attributes) {
    const element = document.createElement("blp-workshops-test");
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    return element.renderCard(run);
}

describe("list card", () => {
    it("shows the prices by default", () => {
        expect(card({}).textContent).toContain("250,00");
    });

    it("hides the prices with hide-list-prices", () => {
        const text = card({ "hide-list-prices": "" }).textContent;
        expect(text).not.toContain("Preis");
        expect(text).toContain("5 von 10");
    });
});

describe("styles", () => {
    it("has an own color for booked-out runs", () => {
        expect(styles).toContain("--blp-color-booked-out,");
        expect(styles).toContain("--blp-color-booked-out-background,");
    });
});
