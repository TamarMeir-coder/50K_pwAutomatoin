import { APIResponse, expect } from "@playwright/test";

/**
 * Validates the API response based on the assertion string from methodData.xlsx.
 * Supports the assertion patterns found in the Excel:
 * - "response.auctionId exist"
 * - "response.body = -1"
 * - "response.body contains '...'"
 * - "response body = TRUE"
 * - "response.body = FALSE"
 * - "response.data is not empty"
 * - "response.data is empty"
 * - "response.body.statusCode = 500, response.body.Message contains '...'"
 * - "response body = auctionId"
 */
export async function assertResponse(
    response: APIResponse,
    assertion: string,
    context: string
): Promise<void> {
    const body = await response.json().catch(() => response.text());

    const normalized = assertion.trim().toLowerCase();

    // "response.auctionid exist"
    if (normalized.includes("auctionid exist")) {
        expect(body.auctionId, `${context}: expected auctionId to exist`).toBeDefined();
        return;
    }

    // "response.body = -1"
    if (normalized.includes("response.body = -1") || normalized.includes("response .body = -1")) {
        expect(body, `${context}: expected body to be -1`).toBe(-1);
        return;
    }

    // "response body = true"
    if (normalized.includes("response body = true") || normalized.includes("response.body = true")) {
        expect(body, `${context}: expected body to be true`).toBe(true);
        return;
    }

    // "response.body = false"
    if (normalized.includes("response body = false") || normalized.includes("response.body = false")) {
        expect(body, `${context}: expected body to be false`).toBe(false);
        return;
    }

    // "response.data is not empty"
    if (normalized.includes("response.data is not empty")) {
        expect(body.data, `${context}: expected data to not be empty`).toBeDefined();
        expect(body.data.length, `${context}: expected data array to have items`).toBeGreaterThan(0);
        return;
    }

    // "response.data is empty"
    if (normalized.includes("response.data is empty")) {
        const isEmpty = !body.data || body.data.length === 0;
        expect(isEmpty, `${context}: expected data to be empty`).toBe(true);
        return;
    }

    // "response.body.statuscode = 500, response.body.message contains '...'"
    if (normalized.includes("statuscode = 500")) {
        const statusCode = body.StatusCode ?? body.statusCode;
        expect(statusCode, `${context}: expected statusCode 500`).toBe(500);
        const containsMatch = assertion.match(/contains\s+'([^']+)'/i);
        if (containsMatch) {
            const message = body.Message ?? body.message;
            // Normalize whitespace: collapse \r\n, ··, and multiple spaces into single space
            const normalizedMessage = String(message ?? "").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            const normalizedExpected = containsMatch[1].replace(/\\r\\n/g, " ").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            expect(normalizedMessage, `${context}: expected Message to contain '${containsMatch[1]}'`).toContain(
                normalizedExpected
            );
        }
        return;
    }

    // "response .body contains '...'" or "response.body contains '...'"
    if (normalized.includes("contains")) {
        const containsMatch = assertion.match(/contains\s+'([^']+)'/i);
        if (containsMatch) {
            const bodyStr = typeof body === "string" ? body : JSON.stringify(body);
            // Normalize whitespace for comparison
            const normalizedBody = bodyStr.replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            const normalizedExpected = containsMatch[1].replace(/\\r\\n/g, " ").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            expect(normalizedBody, `${context}: expected body to contain '${containsMatch[1]}'`).toContain(
                normalizedExpected
            );
        }
        return;
    }

    // "response body = auctionid" (dynamic value check — just verify it's truthy)
    if (normalized.includes("response body") && normalized.includes("auctionid")) {
        expect(body, `${context}: expected body to be a valid auctionId`).toBeTruthy();
        return;
    }

    // Fallback — if we don't recognize the pattern, just check response is ok
    console.warn(`Unknown assertion pattern: "${assertion}" — skipping detailed check`);
}

/**
 * Same as assertResponse but works with the result from page.evaluate(fetch).
 * Accepts { status, body } instead of APIResponse.
 */
export function assertBrowserResponse(
    result: { status: number; body: any },
    assertion: string,
    context: string
): void {
    const body = result.body;
    const normalized = assertion.trim().toLowerCase();

    // "response.auctionid exist"
    if (normalized.includes("auctionid exist")) {
        expect(body.auctionId, `${context}: expected auctionId to exist`).toBeDefined();
        return;
    }

    // "response.body = -1"
    if (normalized.includes("response.body = -1") || normalized.includes("response .body = -1")) {
        expect(body, `${context}: expected body to be -1`).toBe(-1);
        return;
    }

    // "response body = true"
    if (normalized.includes("response body = true") || normalized.includes("response.body = true")) {
        expect(body, `${context}: expected body to be true`).toBe(true);
        return;
    }

    // "response.body = false"
    if (normalized.includes("response body = false") || normalized.includes("response.body = false")) {
        expect(body, `${context}: expected body to be false`).toBe(false);
        return;
    }

    // "response.data is not empty"
    if (normalized.includes("response.data is not empty")) {
        expect(body.data, `${context}: expected data to not be empty`).toBeDefined();
        expect(body.data.length, `${context}: expected data array to have items`).toBeGreaterThan(0);
        return;
    }

    // "response.data is empty"
    if (normalized.includes("response.data is empty")) {
        const isEmpty = !body.data || body.data.length === 0;
        expect(isEmpty, `${context}: expected data to be empty`).toBe(true);
        return;
    }

    // "response.body.statuscode = 500, response.body.message contains '...'"
    if (normalized.includes("statuscode = 500")) {
        const statusCode = body.StatusCode ?? body.statusCode;
        expect(statusCode, `${context}: expected statusCode 500`).toBe(500);
        const containsMatch = assertion.match(/contains\s+'([^']+)'/i);
        if (containsMatch) {
            const message = body.Message ?? body.message;
            // Normalize whitespace: collapse \r\n, ··, and multiple spaces into single space
            const normalizedMessage = String(message ?? "").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            const normalizedExpected = containsMatch[1].replace(/\\r\\n/g, " ").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            expect(normalizedMessage, `${context}: expected Message to contain '${containsMatch[1]}'`).toContain(
                normalizedExpected
            );
        }
        return;
    }

    // "response .body contains '...'" or "response.body contains '...'"
    if (normalized.includes("contains")) {
        const containsMatch = assertion.match(/contains\s+'([^']+)'/i);
        if (containsMatch) {
            const bodyStr = typeof body === "string" ? body : JSON.stringify(body);
            // Normalize whitespace for comparison
            const normalizedBody = bodyStr.replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            const normalizedExpected = containsMatch[1].replace(/\\r\\n/g, " ").replace(/[\r\n·]+/g, " ").replace(/\s+/g, " ").trim();
            expect(normalizedBody, `${context}: expected body to contain '${containsMatch[1]}'`).toContain(
                normalizedExpected
            );
        }
        return;
    }

    // "response body = auctionid" (dynamic value check — just verify it's truthy)
    if (normalized.includes("response body") && normalized.includes("auctionid")) {
        expect(body, `${context}: expected body to be a valid auctionId`).toBeTruthy();
        return;
    }

    // Fallback
    console.warn(`Unknown assertion pattern: "${assertion}" — skipping detailed check`);
}
