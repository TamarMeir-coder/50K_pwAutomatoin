import { Page } from "@playwright/test";
import { writeToken } from "./tokenManager";

/**
 * Intercepts the GPA (Office) authentication response, captures the JWT token
 * from the response headers, and writes it to fixtures/authOffice.json.
 *
 * Must be called BEFORE navigating to the office URL (so the route handler is registered).
 */
export async function captureOfficeToken(
    page: Page,
    baseUrlOffice: string,
    idNum: string
): Promise<string> {
    let capturedToken = "";

    await page.route(
        `${baseUrlOffice}/api/Permissions/gpa/Authentication/Authenticate?issupplier=false`,
        async (route) => {
            const headers = {
                ...route.request().headers(),
                IDNUM: idNum,
            };

            const response = await route.fetch({ headers });

            const tokenJwt = response.headers()["tokenjwt"];
            if (tokenJwt) {
                capturedToken = `Bearer ${tokenJwt}`;
                writeToken("authOffice.json", capturedToken);
            }

            await route.fulfill({ response });
        }
    );

    return capturedToken;
}

/**
 * Intercepts the PRO (Supplier) authentication response, captures the JWT token
 * from the response headers, and writes it to fixtures/authSupplier.json.
 *
 * Must be called BEFORE navigating to the supplier URL.
 */
export async function captureSupplierToken(
    page: Page,
    baseUrlSupplier: string,
    idNum: string
): Promise<string> {
    let capturedToken = "";

    await page.route(
        `${baseUrlSupplier}/api/Permissions/pro/Authentication/Authenticate`,
        async (route) => {
            const headers = {
                ...route.request().headers(),
                IDNUM: idNum,
            };

            const response = await route.fetch({ headers });

            const tokenJwt = response.headers()["tokenjwt"];
            if (tokenJwt) {
                capturedToken = `Bearer ${tokenJwt}`;
                writeToken("authSupplier.json", capturedToken);
            }

            await route.fulfill({ response });
        }
    );

    return capturedToken;
}

/**
 * Injects the IDNUM header into ALL outgoing requests to both Office and Supplier URLs.
 * Equivalent to the Cypress `add50kHeaderIntercepts()`.
 */
export async function injectIdNumHeader(
    page: Page,
    baseUrlOffice: string,
    baseUrlSupplier: string,
    idNum: string
): Promise<void> {
    await page.route(`${baseUrlOffice}/**`, async (route) => {
        const headers = {
            ...route.request().headers(),
            IDNUM: idNum,
        };
        await route.continue({ headers });
    });

    await page.route(`${baseUrlSupplier}/**`, async (route) => {
        const headers = {
            ...route.request().headers(),
            IDNUM: idNum,
        };
        await route.continue({ headers });
    });
}
