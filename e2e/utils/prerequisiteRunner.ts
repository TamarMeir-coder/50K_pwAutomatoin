import { Page } from "@playwright/test";
import { MethodInfo, getPayload } from "./excelParser";

/**
 * Defines a prerequisite that must run before a method can be tested.
 */
export interface Prerequisite {
    /** The method name to execute as setup (e.g. "addAuction") */
    method: string;
    /** Default role that runs the prerequisite */
    defaultRole: number;
    /** Override the prerequisite role for specific tested roles */
    overrides?: Record<number, { role: number }>;
    /** Key name to save the result under (e.g. "auctionId") */
    saveResultAs?: string;
    /** JSONPath-like key to extract from the response body (e.g. "auctionId") */
    extractKey?: string;
    /** Multiple extractions from the same response */
    extractions?: Array<{ saveAs: string; extractKey: string }>;
}

/**
 * Configuration for prerequisites, keyed by method name.
 * This can be loaded from a JSON file or defined inline.
 */
export type PrerequisiteConfig = Record<string, Prerequisite[]>;

/**
 * Context object that accumulates results from prerequisite executions.
 * Passed between steps so later steps can use earlier results.
 */
export type PrerequisiteContext = Record<string, any>;

/**
 * Determines which role should run a prerequisite, given the tested role.
 */
export function getPrerequisiteRole(prereq: Prerequisite, testedRoleId: number): number {
    if (prereq.overrides?.[testedRoleId]) {
        return prereq.overrides[testedRoleId].role;
    }
    return prereq.defaultRole;
}

/**
 * Extracts a value from the API response body.
 * Supports simple dot-notation keys like "auctionId" or "data.id".
 */
export function extractFromResponse(body: any, extractKey: string): any {
    const keys = extractKey.split(".");
    let value = body;
    for (const key of keys) {
        if (value == null) return undefined;
        value = value[key];
    }
    return value;
}

export interface RunPrerequisitesOptions {
    /** The method being tested */
    methodName: string;
    /** The role currently being tested */
    testedRoleId: number;
    /** All prerequisite configs */
    config: PrerequisiteConfig;
    /** All method definitions (to find URL, httpMethod, etc.) */
    methods: MethodInfo[];
    /** Function to change the test user's role */
    changeRole: (roleId: number) => Promise<void>;
    /** Function to execute an API call and return the result */
    executeMethod: (method: MethodInfo, context: PrerequisiteContext) => Promise<{ status: number; body: any }>;
    /** Existing context (for chaining) */
    context?: PrerequisiteContext;
}

/**
 * Runs all prerequisites for a given method+role combination.
 * Returns the accumulated context with saved results.
 */
export async function runPrerequisites(options: RunPrerequisitesOptions): Promise<PrerequisiteContext> {
    const { methodName, testedRoleId, config, methods, changeRole, executeMethod } = options;
    const context: PrerequisiteContext = { ...(options.context || {}) };

    const prerequisites = config[methodName];
    if (!prerequisites || prerequisites.length === 0) {
        return context;
    }

    for (const prereq of prerequisites) {
        const prereqRole = getPrerequisiteRole(prereq, testedRoleId);

        // Change to the prerequisite role
        await changeRole(prereqRole);

        // Find the method definition
        const prereqMethod = methods.find((m) => m.methodName === prereq.method);
        if (!prereqMethod) {
            throw new Error(
                `Prerequisite method "${prereq.method}" not found in methodData for "${methodName}"`
            );
        }

        // Execute the prerequisite method
        const result = await executeMethod(prereqMethod, context);

        // Validate prerequisite succeeded (status 200 with no error StatusCode)
        const isError =
            result.status >= 400 ||
            (result.body && result.body.StatusCode && result.body.StatusCode >= 400);
        if (isError) {
            const msg = result.body?.Message || result.body?.message || JSON.stringify(result.body).substring(0, 200);
            throw new Error(
                `Prerequisite "${prereq.method}" failed for "${methodName}" ` +
                `(role ${prereqRole}): status=${result.status}, message=${msg}`
            );
        }

        // Save result if configured
        if (prereq.saveResultAs) {
            const key = prereq.extractKey || prereq.saveResultAs;
            context[prereq.saveResultAs] = extractFromResponse(result.body, key);
        }

        // Save multiple extractions if configured
        if (prereq.extractions) {
            for (const extraction of prereq.extractions) {
                context[extraction.saveAs] = extractFromResponse(result.body, extraction.extractKey);
            }
        }
    }

    // Restore the tested role
    await changeRole(testedRoleId);

    return context;
}
