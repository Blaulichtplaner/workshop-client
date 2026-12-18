import { defineConfig } from "@playwright/test";

// Browser test against the Firebase emulator of the app repo (functions and
// firestore must be running, e.g. with launch_dev_emulator.sh). Uses the
// installed Google Chrome, set BLP_BROWSER_CHANNEL to change it.
export default defineConfig({
    testDir: "e2e",
    timeout: 60_000,
    fullyParallel: false,
    workers: 1,
    reporter: "list",
    use: {
        baseURL: "http://localhost:4173",
        channel: process.env.BLP_BROWSER_CHANNEL || "chrome",
        locale: "de-DE",
        timezoneId: "Europe/Berlin",
        trace: "retain-on-failure",
    },
    webServer: {
        command: "node scripts/serve.js 4173",
        url: "http://localhost:4173/example.html",
        reuseExistingServer: !process.env.CI,
    },
});
