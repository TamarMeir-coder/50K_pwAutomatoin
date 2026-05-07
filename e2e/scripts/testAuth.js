const { request } = require("@playwright/test");
const fs = require("fs");

const LOG_FILE = __dirname + "/authLog.txt";
const log = (msg) => fs.appendFileSync(LOG_FILE, msg + "\n");

(async () => {
    fs.writeFileSync(LOG_FILE, "=== Auth Test ===\n");

    try {
        const ctx = await request.newContext({
            ignoreHTTPSErrors: true,
            proxy: { server: "http://192.168.174.80:8080" },
        });

        log("Step 1: POST to Authenticate...");
        const r1 = await ctx.post(
            "https://t-blazemeter.g-quickbid.gpa.gov.il/api/Permissions/gpa/Authentication/Authenticate?issupplier=false",
            { headers: { IDNUM: "999801202" } }
        );

        const body = await r1.text();
        log("Status: " + r1.status());
        log("Cookies: " + (r1.headers()["set-cookie"] || "none"));
        log("Body: " + body.substring(0, 500));

        const match = body.match(/name="dummy" value="([^"]+)"/);
        if (!match) {
            log("No F5 challenge found — done.");
            await ctx.dispose();
            return;
        }

        log("\nStep 2: Submit F5 challenge with dummy=" + match[1]);
        const r2 = await ctx.post(
            "https://t-blazemeter.g-quickbid.gpa.gov.il/api/Permissions/gpa/Authentication/Authenticate?issupplier=false",
            {
                form: { dummy: match[1] },
                headers: { IDNUM: "999801202" },
            }
        );

        log("Status: " + r2.status());
        log("Headers: " + JSON.stringify(r2.headers(), null, 2));
        const b2 = await r2.text();
        log("Body: " + b2.substring(0, 500));

        await ctx.dispose();
        log("\nDone.");
    } catch (e) {
        log("ERROR: " + e.message);
    }
})();
