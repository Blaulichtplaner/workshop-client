// Local test against the Firebase emulator of the app repo: creates the test
// data of the browser test, serves dist/ and removes the data again on Ctrl+C.
//   npm run dev
import { spawn } from "node:child_process";
import { apiBase, checkEmulator, cleanUp, key, seed } from "../e2e/emulator.js";

await checkEmulator();
await seed();
const url = "http://localhost:4173/example.html?" + new URLSearchParams({ key: key, api: apiBase });
const server = spawn(process.execPath, [new URL("serve.js", import.meta.url).pathname, "4173"], { stdio: "inherit" });
console.log("Testdaten im Emulator angelegt. Beispielseite:\n" + url + "\nBeenden mit Ctrl+C, dann werden die Testdaten gelöscht.");

let stopping = false;
async function stop() {
    if (!stopping) {
        stopping = true;
        server.kill();
        await cleanUp().catch((e) => console.error(e.message));
        console.log("Testdaten gelöscht.");
        process.exit(0);
    }
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
