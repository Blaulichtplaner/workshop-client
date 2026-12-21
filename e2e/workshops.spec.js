import { expect, test } from "@playwright/test";
import {
    apiBase, checkEmulator, cleanUp, key, registrations, runIds, seed, setTerms, termsText, updateRun,
} from "./emulator.js";

const page_url = "/example.html?" + new URLSearchParams({ key: key, api: apiBase });

test.beforeAll(async () => {
    await checkEmulator();
    await seed();
});

test.afterAll(async () => {
    await cleanUp();
});

/// Fills the required fields of the open run with valid data.
async function fillForm(page) {
    await page.getByLabel("Regulärer Preis: 250,00 €").check();
    await page.getByLabel("Vorname").fill("Erika");
    await page.getByLabel("Nachname").fill("Mustermann");
    await page.getByLabel("E-Mail").fill("erika.e2e@example.org");
    await page.getByLabel("vegetarisch").check();
    await page.getByLabel(/Datenschutzerklärung gelesen/).check();
}

test("lists the runs with their status", async ({ page }) => {
    await page.goto(page_url);
    const cards = page.locator("blp-workshops article");
    await expect(cards).toHaveCount(5);
    const open = cards.filter({ hasText: "E2E Notfalltraining" });
    await expect(open.getByText("Plätze frei", { exact: true })).toBeVisible();
    await expect(open.getByText("10 von 10 Plätzen frei")).toBeVisible();
    await expect(open.getByText("Rettungswache Nord, Hauptstraße 5, 12345 Musterstadt")).toBeVisible();
    await expect(open.getByText("250,00 € (Regulärer Preis)")).toBeVisible();
    await expect(cards.filter({ hasText: "E2E Ausgebucht" }).getByText("Ausgebucht", { exact: true })).toBeVisible();
    const cancelled = cards.filter({ hasText: "E2E Abgesagt" });
    await expect(cancelled.getByText("Abgesagt", { exact: true })).toBeVisible();
    await expect(cancelled.getByText("Zu wenige Anmeldungen")).toBeVisible();
});

test("registers for a run", async ({ page }) => {
    await page.goto(page_url);
    await page.getByRole("link", { name: "E2E Notfalltraining" }).click();
    await expect(page).toHaveURL(new RegExp("#workshop=" + runIds.open + "$"));
    await expect(page.getByRole("heading", { name: "E2E Notfalltraining" })).toBeFocused();
    await expect(page.getByText("Bitte bequeme Kleidung mitbringen.")).toBeVisible();

    // checks before sending
    await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
    await expect(page.getByText("Bitte prüfen Sie die markierten Angaben.")).toBeVisible();
    await expect(page.getByText("Bitte geben Sie Ihren Vornamen an.")).toBeVisible();
    await expect(page.getByText("Bitte wählen Sie einen Preis.")).toBeVisible();
    await expect(page.getByText("Bitte nehmen Sie die Teilnahmebedingungen an.")).toBeVisible();
    await expect(page.getByRole("radio", { name: /Regulärer Preis/ })).toBeFocused();

    await fillForm(page);
    await page.getByLabel(/^EFN/).fill("802761234567890");
    await page.getByRole("textbox", { name: "Allergien und Unverträglichkeiten" }).fill("Laktoseintoleranz");
    await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
    await expect(page.getByText(/Die EFN hat 15 Ziffern/)).toBeVisible();
    await expect(page.getByText(/brauchen wir Ihre Einwilligung/)).toBeVisible();
    await expect(page.getByLabel(/^EFN/)).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel(/^EFN/).fill("802761234567896");
    await page.getByLabel(/Allergien und Unverträglichkeiten für die Verpflegung/).check();

    // the terms in the dialog
    await page.getByRole("button", { name: "Teilnahmebedingungen anzeigen" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(termsText)).toBeVisible();
    await dialog.getByRole("button", { name: "Annehmen" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByLabel(/Teilnahmebedingungen gelesen/)).toBeChecked();

    await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
    await expect(page.getByText("Ihre Anmeldung ist bestätigt. Sie erhalten eine E-Mail.")).toBeVisible();

    const stored = await registrations(runIds.open);
    expect(stored).toHaveLength(1);
    expect(stored[0].data).toMatchObject({
        status: "confirmed", source: "api", firstName: "Erika", lastName: "Mustermann",
        email: "erika.e2e@example.org", efn: "802761234567896", cateringPreference: "vegetarian",
        allergies: "Laktoseintoleranz",
    });
});

test("shows errors of the API at the field", async ({ page }) => {
    await page.goto(page_url + "#workshop=" + runIds.open);
    await expect(page.getByRole("heading", { name: "E2E Notfalltraining" })).toBeVisible();
    await fillForm(page);
    await page.getByLabel(/Teilnahmebedingungen gelesen/).check();
    // the terms change after the page was loaded
    await setTerms(termsText + " Geändert.");
    try {
        await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
        await expect(page.getByText(/Die Teilnahmebedingungen haben sich geändert/)).toBeVisible();
        await expect(page.getByLabel(/Teilnahmebedingungen gelesen/)).not.toBeChecked();
        await expect(page.getByLabel(/Teilnahmebedingungen gelesen/)).toHaveAttribute("aria-invalid", "true");
    } finally {
        await setTerms(termsText);
    }
});

test("shows a closed run without form", async ({ page }) => {
    await page.goto(page_url + "#workshop=" + runIds.bookedOut);
    await expect(page.getByText("Alle Plätze sind belegt. Eine Anmeldung ist nicht mehr möglich.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Verbindlich anmelden" })).toHaveCount(0);
    await page.getByRole("link", { name: "← Alle Termine" }).click();
    await expect(page.locator("blp-workshops article")).toHaveCount(5);
});

test("registers for a run with one price", async ({ page }) => {
    await page.goto(page_url + "&hide-list-prices=");
    const card = page.locator("blp-workshops article").filter({ hasText: "E2E Ein Preis" });
    await expect(card.getByText("10 von 10 Plätzen frei")).toBeVisible();
    // hide-list-prices: the price is only shown in the details
    await expect(card.getByText("120,00 €")).toHaveCount(0);
    await card.getByRole("link").click();
    await expect(page.getByText("Preis: 120,00 € (Regulärer Preis)")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);

    await page.getByLabel("Vorname").fill("Erika");
    await page.getByLabel("Nachname").fill("Mustermann");
    await page.getByLabel("E-Mail").fill("erika.e2e@example.org");
    await page.getByLabel(/Teilnahmebedingungen gelesen/).check();
    await page.getByLabel(/Datenschutzerklärung gelesen/).check();
    await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
    await expect(page.getByText("Ihre Anmeldung ist bestätigt. Sie erhalten eine E-Mail.")).toBeVisible();

    const stored = await registrations(runIds.onePrice);
    expect(stored).toHaveLength(1);
    expect(stored[0].data).toMatchObject({ status: "confirmed", price: { priceId: "default", grossPriceInCent: 12000 } });
});

test("shows a run with closed registration without form", async ({ page }) => {
    await page.goto(page_url);
    const card = page.locator("blp-workshops article").filter({ hasText: "E2E Anmeldung beendet" });
    await expect(card.getByText("Anmeldung beendet", { exact: true })).toBeVisible();
    await expect(card.getByText(/Plätzen frei/)).toHaveCount(0);
    await card.getByRole("link").click();
    await expect(page.getByText("Die Anmeldung ist beendet. Eine Anmeldung ist nicht mehr möglich.")).toBeVisible();
    await expect(page.getByText("Anmeldeschluss")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Verbindlich anmelden" })).toHaveCount(0);
});

test("closes the form when the registration was closed meanwhile", async ({ page }) => {
    await page.goto(page_url + "#workshop=" + runIds.onePrice);
    await expect(page.getByText("Anmeldeschluss")).toBeVisible();
    await page.getByLabel("Vorname").fill("Erika");
    await page.getByLabel("Nachname").fill("Mustermann");
    await page.getByLabel("E-Mail").fill("erika.closed@example.org");
    await page.getByLabel(/Teilnahmebedingungen gelesen/).check();
    await page.getByLabel(/Datenschutzerklärung gelesen/).check();
    // "Ausschreibung beenden" in the app after the page was loaded
    await updateRun(runIds.onePrice, { registrationClosed: true });
    try {
        await page.getByRole("button", { name: "Verbindlich anmelden" }).click();
        // 409 registrationClosed, then the list is loaded again and the form replaced
        await expect(page.getByText("Die Anmeldung ist beendet. Eine Anmeldung ist nicht mehr möglich.")).toBeVisible();
        await expect(page.getByRole("button", { name: "Verbindlich anmelden" })).toHaveCount(0);
        await expect(page.locator("blp-workshops .detail-header .badge")).toHaveText("Anmeldung beendet");
        const stored = await registrations(runIds.onePrice);
        expect(stored.filter((registration) => registration.data.email == "erika.closed@example.org")).toHaveLength(0);
    } finally {
        await updateRun(runIds.onePrice, { registrationClosed: false });
    }
});
