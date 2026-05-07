import { defineConfig } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config();

export default defineConfig({
    testDir: "./tests",
    testIgnore: ["**/example.spec.ts"],
    timeout: 60000,
    use: {
        baseURL: process.env.BASE_URL,
        ignoreHTTPSErrors: true,
        proxy: {
            server: process.env.HTTP_PROXY || "http://192.168.174.80:8080",
        },
    },
    reporter: [
        ["list"],
        ["html", { outputFolder: "reports/html", open: "never" }],
        ["json", { outputFile: "reports/results.json" }],
        ["junit", { outputFile: "reports/results.xml" }],
        ["./reporters/roleReporter.ts", { outputDir: "reports" }],
    ],
});
