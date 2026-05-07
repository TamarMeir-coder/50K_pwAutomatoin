import { test, expect } from "@playwright/test";
import { captureOfficeToken, captureSupplierToken, injectIdNumHeader } from "../auth/tokenCapture";
import { getOfficeToken, getSupplierToken } from "../auth/tokenManager";
import { ApiClient } from "../auth/apiClient";

const BASE_URL_OFFICE = process.env.BASE_URL_OFFICE || "https://office.example.com";
const BASE_URL_SUPPLIER = process.env.BASE_URL_SUPPLIER || "https://supplier.example.com";
const IDNUM = process.env.OFFICE_USER_IDNUM || "999801202";

test.describe("Token Flow Example", () => {
    test.beforeEach(async ({ page }) => {
        // Register intercepts BEFORE navigation
        await injectIdNumHeader(page, BASE_URL_OFFICE, BASE_URL_SUPPLIER, IDNUM);
        await captureOfficeToken(page, BASE_URL_OFFICE, IDNUM);

        // Navigate → triggers login → token captured and saved automatically
        await page.goto(BASE_URL_OFFICE);

        await page.waitForResponse(
            (resp) =>
                resp.url().includes("/api/Permissions/gpa/Authentication/Authenticate") &&
                resp.status() === 200
        );
    });

    test("should capture office token and use it in API call", async ({ page }) => {
        const officeToken = getOfficeToken();
        expect(officeToken).toContain("Bearer ");

        const api = new ApiClient({
            baseUrlOffice: BASE_URL_OFFICE,
            baseUrlSupplier: BASE_URL_SUPPLIER,
            officeUserIdNum: IDNUM,
        });

        // Example: const response = await api.getFullAuction("12345");
        // expect(response.ok()).toBeTruthy();
    });

    test("should capture both tokens for cross-context test", async ({ page }) => {
        await captureSupplierToken(page, BASE_URL_SUPPLIER, IDNUM);
        await page.goto(BASE_URL_SUPPLIER);
        await page.waitForResponse(
            (resp) =>
                resp.url().includes("/api/Permissions/pro/Authentication/Authenticate") &&
                resp.status() === 200
        );

        const officeToken = getOfficeToken();
        const supplierToken = getSupplierToken();

        expect(officeToken).toContain("Bearer ");
        expect(supplierToken).toContain("Bearer ");
    });
});
