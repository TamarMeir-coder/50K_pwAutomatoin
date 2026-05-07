import { APIRequestContext, request } from "@playwright/test";
import { getOfficeToken, getSupplierToken } from "./tokenManager";

export interface ApiClientOptions {
    baseUrlOffice: string;
    baseUrlSupplier: string;
    officeUserIdNum: string;
}

/**
 * API client that injects the persisted auth tokens into requests.
 * Equivalent to the Cypress apiMethodsForTenders utility class.
 */
export class ApiClient {
    private options: ApiClientOptions;

    constructor(options: ApiClientOptions) {
        this.options = options;
    }

    /**
     * Creates a Playwright APIRequestContext with the office token pre-injected.
     */
    async createOfficeContext(): Promise<APIRequestContext> {
        const token = getOfficeToken();
        return request.newContext({
            baseURL: this.options.baseUrlOffice,
            extraHTTPHeaders: {
                Authorization: token,
                IdNum: this.options.officeUserIdNum,
            },
        });
    }

    /**
     * Creates a Playwright APIRequestContext with the supplier token pre-injected.
     */
    async createSupplierContext(): Promise<APIRequestContext> {
        const token = getSupplierToken();
        return request.newContext({
            baseURL: this.options.baseUrlSupplier,
            extraHTTPHeaders: {
                Authorization: token,
            },
        });
    }

    // ─── Example API Methods ───────────────────────────────────────────

    async getFullAuction(auctionNum: string) {
        const ctx = await this.createOfficeContext();
        const response = await ctx.get(
            `/api/Auctions/AuctionGpa/GetFullAuction/${auctionNum}`
        );
        await ctx.dispose();
        return response;
    }

    async changeTenderStatus(tenderId: string) {
        const ctx = await this.createOfficeContext();
        const response = await ctx.get(
            `/api/TendersOffice/DigitalBox/updateStatusAndDates?digitalBoxId=${tenderId}`,
            {
                headers: {
                    "50k": "4c12c3f6",
                },
            }
        );
        await ctx.dispose();
        return response;
    }
}
