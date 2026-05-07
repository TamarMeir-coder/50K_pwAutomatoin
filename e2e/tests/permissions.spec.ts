import { test, chromium, Page, BrowserContext } from "@playwright/test";
import { parseRolesMatrix, parseMethodData, getPayload, MethodInfo } from "../utils/excelParser";
import { assertBrowserResponse } from "../utils/assertions";
import { runPrerequisites, PrerequisiteConfig, PrerequisiteContext } from "../utils/prerequisiteRunner";
import * as fs from "fs";
import * as path from "path";

const prerequisiteConfig: PrerequisiteConfig = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../config/prerequisites.json"), "utf-8")
);

const BASE_URL = process.env.BASE_URL || "https://t-blazemeter.g-quickbid.gpa.gov.il";
const ADMIN_IDNUM = process.env.ADMIN_IDNUM || "999801202";
const TEST_USER_IDNUM = process.env.TEST_USER_IDNUM || "900804980";
const HTTP_PROXY = process.env.HTTP_PROXY || "http://192.168.174.80:8080";
const SUPPLIER_ID = process.env.SUPPLIER_ID || "2788";

const roles = parseRolesMatrix();
const methods = parseMethodData();

interface AuthSession {
    token: string;
    page: Page;
    context: BrowserContext;
}

/**
 * Opens a browser, navigates to the site (handles F5 challenge),
 * captures the JWT token from the Authenticate response header.
 */
async function createAuthSession(idNum: string): Promise<AuthSession> {
    const browser = await chromium.launch({
        headless: true,
        args: [
            "--disable-blink-features=AutomationControlled",
            "--disable-features=IsolateOrigins,site-per-process",
        ],
    });
    const context = await browser.newContext({
        ignoreHTTPSErrors: true,
        proxy: { server: HTTP_PROXY },
        userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    });
    const page = await context.newPage();

    // Hide webdriver flag
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
    });

    let capturedToken = "";

    // Intercept requests to inject IDNUM and capture the token
    await page.route(`${BASE_URL}/**`, async (route) => {
        const headers = {
            ...route.request().headers(),
            IDNUM: idNum,
        };

        if (route.request().url().includes("/api/Permissions/gpa/Authentication/Authenticate")) {
            const response = await route.fetch({ headers });
            const tokenJwt = response.headers()["tokenjwt"];
            if (tokenJwt) {
                capturedToken = `Bearer ${tokenJwt}`;
            }
            await route.fulfill({ response });
        } else {
            await route.continue({ headers });
        }
    });

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });

    // Wait specifically for the auth response instead of full network idle
    if (!capturedToken) {
        try {
            await page.waitForResponse(
                (resp) => resp.url().includes("/Authenticate") && resp.status() === 200,
                { timeout: 30_000 }
            );
        } catch {
            // Token might have been captured already via route interception
        }
    }

    if (!capturedToken) {
        await context.close();
        await browser.close();
        throw new Error(`Failed to get token for IDNUM ${idNum}. No tokenjwt header received.`);
    }

    return { token: capturedToken, page, context };
}

/**
 * Simple API call using fetch() inside the browser page.
 * The page already has valid cookies/session from the F5 challenge,
 * so fetch() works directly without needing route manipulation.
 */
async function apiCall(
    page: Page,
    url: string,
    options: { method: string; headers: Record<string, string>; body?: any }
): Promise<{ status: number; body: any }> {
    const result = await page.evaluate(
        async ({ url, method, headers, body }) => {
            const fetchOptions: RequestInit = {
                method,
                headers: {
                    ...headers,
                    Accept: "application/json, text/plain, */*",
                },
                credentials: "include",
            };
            if (body) {
                (fetchOptions.headers as Record<string, string>)["Content-Type"] = "application/json";
                fetchOptions.body = JSON.stringify(body);
            }
            const res = await fetch(url, fetchOptions);
            let responseBody: any;
            const text = await res.text();
            try {
                responseBody = JSON.parse(text);
            } catch {
                responseBody = text;
            }
            return { status: res.status, body: responseBody };
        },
        { url, method: options.method, headers: options.headers, body: options.body || null }
    );
    return result;
}

/**
 * Changes the role of the test user.
 * Flow:
 *   1. GetUserAndUnit with GOLDI's token + GOLDI's Idnum → get permissionIds
 *   2. AddOrUpdateUser with ADMIN's token + ADMIN's Idnum → change role
 */
async function changeRoleViaBrowser(
    adminPage: Page,
    adminToken: string,
    goldiPage: Page,
    goldiToken: string,
    roleId: number
): Promise<void> {
    const debugDir = path.resolve(__dirname, "../reports");
    if (!fs.existsSync(debugDir)) fs.mkdirSync(debugDir, { recursive: true });

    // Step 1: Get the user's permissionIds using GOLDI's token
    const userInfo = await apiCall(goldiPage, `${BASE_URL}/api/Permissions/gpa/Users/GetUserAndUnit`, {
        method: "GET",
        headers: {
            Authorization: goldiToken,
            Idnum: TEST_USER_IDNUM,
        },
    });

    const permissionIds = (userInfo.body?.permissions || [])
        .map((p: any) => p.permissionId)
        .filter(Boolean);

    if (permissionIds.length === 0) {
        throw new Error(
            `Failed to get permissionIds. Response: ${JSON.stringify(userInfo.body).substring(0, 300)}`
        );
    }

    // DEBUG: log what we got from GetUserAndUnit
    fs.writeFileSync(
        path.join(debugDir, "changeRole-debug.json"),
        JSON.stringify({
            step: "GetUserAndUnit response",
            goldiToken: goldiToken.substring(0, 40) + "...",
            roleId,
            userInfoStatus: userInfo.status,
            userInfoBody: userInfo.body,
            permissionIds,
        }, null, 2),
        "utf-8"
    );

    // Step 2: Update the user's role using ADMIN's token
    const payload = {
        PermissionRoles: [
            {
                rolesId: [roleId],
                officeId: 73,
                unitId: 74,
                userTZ: TEST_USER_IDNUM,
                status: "existing",
            },
        ],
        userPermissionIds: permissionIds,
        lastName: "הון",
        firstName: "גולדי",
        mobileAreaCodeId: 1,
        mobileNumber: "0000000",
        phoneAreaCodeId: 1,
        phoneNumber: "0000000",
        tz: TEST_USER_IDNUM,
        eMail: "goldieHawn@puibzg3f.mailosaur.net",
        isUnitManager: false,
        job: "dynamic",
        status: true,
    };

    const updateResult = await apiCall(adminPage, `${BASE_URL}/api/Permissions/gpa/Users/AddOrUpdateUser`, {
        method: "POST",
        headers: {
            Authorization: adminToken,
            Idnum: ADMIN_IDNUM,
        },
        body: payload,
    });

    // DEBUG: log the payload and response
    fs.writeFileSync(
        path.join(debugDir, "changeRole-update-debug.json"),
        JSON.stringify({
            step: "AddOrUpdateUser",
            payload,
            responseStatus: updateResult.status,
            responseBody: updateResult.body,
        }, null, 2),
        "utf-8"
    );
}

/**
 * Replaces placeholder values in a payload with actual values from the prerequisite context.
 * Placeholders use the format: "{{key}}" (e.g. "{{auctionId}}")
 */
function resolvePayload(payload: any, context: PrerequisiteContext): any {
    if (!payload || Object.keys(context).length === 0 && !JSON.stringify(payload).includes("{{")) return payload;

    // Built-in dynamic values
    const builtins: Record<string, any> = {
        futureDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        supplierId: SUPPLIER_ID,
    };
    const merged = { ...builtins, ...context };

    const json = JSON.stringify(payload);
    // Replace "{{key}}" (with quotes) → raw value if numeric, or quoted string otherwise
    const resolved = json.replace(/"?\{\{(\w+)\}\}"?/g, (match, key) => {
        if (merged[key] === undefined) return match;
        const value = merged[key];
        if (typeof value === "number") return String(value);
        if (typeof value === "string" && /^\d+$/.test(value)) return value;
        return JSON.stringify(value);
    });
    return JSON.parse(resolved);
}

// Guard: if all roles/actions are filtered out, create a placeholder test
if (roles.length === 0 || roles.every((r) => Object.keys(r.actions).length === 0)) {
    test("No active tests (all roles/actions marked IG)", () => {
        test.skip();
    });
}

for (const role of roles) {
    test.describe(`Role: ${role.roleName} (${role.roleId})`, () => {
        let adminSession: AuthSession;
        let goldiSession: AuthSession;

        test.beforeAll(async () => {
            test.setTimeout(120_000); // 2 minutes for 3 browser sessions + role change

            // 1. Admin logs in
            adminSession = await createAuthSession(ADMIN_IDNUM);

            // 2. Goldi logs in (initial token, before role change)
            goldiSession = await createAuthSession(TEST_USER_IDNUM);

            // 3. Change role: GetUserAndUnit with goldi's token, AddOrUpdateUser with admin's token
            await changeRoleViaBrowser(
                adminSession.page, adminSession.token,
                goldiSession.page, goldiSession.token,
                role.roleId
            );

            // 4. Close Goldi's old session and get a fresh token with the new role
            const oldCtx = goldiSession.page.context();
            await oldCtx.close();
            await oldCtx.browser()?.close();

            goldiSession = await createAuthSession(TEST_USER_IDNUM);
        });

        test.afterAll(async () => {
            if (adminSession?.page) {
                const ctx = adminSession.page.context();
                await ctx.close();
                await ctx.browser()?.close();
            }
            if (goldiSession?.page) {
                const ctx = goldiSession.page.context();
                await ctx.close();
                await ctx.browser()?.close();
            }
        });

        for (const method of methods) {
            // Skip methods that were filtered out (marked IG in actionPerRole.xlsx)
            if (!(method.methodName in role.actions)) continue;

            const isAuthorized = role.actions[method.methodName] === true;
            const testTitle = isAuthorized
                ? `✓ ${method.methodName} — should SUCCEED`
                : `✗ ${method.methodName} — should be DENIED`;

            test(testTitle, async () => {
                // Run prerequisites if any (e.g. addAuction before updateAuction)
                const prereqContext = await runPrerequisites({
                    methodName: method.methodName,
                    testedRoleId: role.roleId,
                    config: prerequisiteConfig,
                    methods,
                    changeRole: async (roleId: number) => {
                        await changeRoleViaBrowser(
                            adminSession.page, adminSession.token,
                            goldiSession.page, goldiSession.token,
                            roleId
                        );
                        // Refresh goldi's session to get new role token
                        const oldCtx = goldiSession.page.context();
                        await oldCtx.close();
                        await oldCtx.browser()?.close();
                        goldiSession = await createAuthSession(TEST_USER_IDNUM);
                    },
                    executeMethod: async (m: MethodInfo, ctx: PrerequisiteContext) => {
                        const payload = getPayload(m);
                        // Inject context values into payload (e.g. replace auctionId placeholder)
                        const resolvedPayload = resolvePayload(payload, ctx);
                        return apiCall(goldiSession.page, m.url, {
                            method: m.httpMethod,
                            headers: {
                                Authorization: goldiSession.token,
                                Idnum: TEST_USER_IDNUM,
                            },
                            body: m.httpMethod === "POST" ? resolvedPayload : undefined,
                        });
                    },
                });

                const payload = getPayload(method);
                const resolvedPayload = resolvePayload(payload, prereqContext);

                const headers: Record<string, string> = {
                    Authorization: goldiSession.token,
                    Idnum: TEST_USER_IDNUM,
                };

                const result = await apiCall(goldiSession.page, method.url, {
                    method: method.httpMethod,
                    headers,
                    body: method.httpMethod === "POST" ? resolvedPayload : undefined,
                });

                // Write method output to a dedicated file
                const outputDir = path.resolve(__dirname, "../reports/method-outputs");
                if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
                const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
                const fileName = `${method.methodName}_${role.roleName}_${timestamp}.json`;
                fs.writeFileSync(
                    path.join(outputDir, fileName),
                    JSON.stringify({
                        timestamp: new Date().toISOString(),
                        role: role.roleName,
                        roleId: role.roleId,
                        method: method.methodName,
                        url: method.url,
                        httpMethod: method.httpMethod,
                        requestHeaders: headers,
                        requestPayload: resolvedPayload || null,
                        responseStatus: result.status,
                        responseBody: result.body,
                        prereqContext: prereqContext,
                    }, null, 2),
                    "utf-8"
                );

                const assertion = isAuthorized
                    ? method.authorizedAssertion
                    : method.unauthorizedAssertion;

                const context = `[${role.roleName}] ${method.methodName}`;
                assertBrowserResponse(result, assertion, context);
            });
        }
    });
}
