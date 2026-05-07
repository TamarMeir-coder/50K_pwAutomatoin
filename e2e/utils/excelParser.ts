import * as XLSX from "xlsx";
import * as path from "path";
import * as fs from "fs";

const DATA_DIR = path.resolve(__dirname, "../../");

export interface RolePermissions {
    roleId: number;
    roleName: string;
    actions: Record<string, boolean>;
}

export interface MethodInfo {
    methodName: string;
    url: string;
    httpMethod: string;
    authorizedAssertion: string;
    unauthorizedAssertion: string;
    payloadFile?: string;
    inlinePayload?: string;
}

/**
 * Parses actionPerRole.xlsx → array of roles with their allowed actions.
 * Filters out roles marked with "ig" in column 0, and actions marked with "ig" in row 0.
 *
 * Expected structure:
 *   Row 0: IG markers — "ig" in columns corresponding to actions that should be skipped
 *   Row 1: Headers — [ig_col, role, roleInHebrew, action1, action2, ...]
 *   Row 2+: Data — ["ig"|null, roleId, roleName, true/false, ...]
 */
export function parseRolesMatrix(): RolePermissions[] {
    const filePath = path.join(DATA_DIR, "actionPerRole.xlsx");
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

    // Detect layout: check if Row 0 contains header strings like "role"
    const firstRow = rows[0] || [];
    const isHeaderRow = firstRow.some(
        (cell: any) => typeof cell === "string" && (cell.toLowerCase() === "role" || cell.toLowerCase() === "roleinhebrew")
    );

    // If Row 0 is headers: no IG row, headers = Row 0, data starts at Row 1
    // If Row 0 is IG markers: headers = Row 1, data starts at Row 2
    const igRow = isHeaderRow ? [] : firstRow;
    const headers = isHeaderRow ? rows[0] : rows[1];

    // Find where action names start: skip columns that are null, "role", "roleInHebrew", etc.
    // The first header row cell that is null or non-action indicates offset columns.
    // Strategy: find the index of the first action name by looking at headers.
    // Actions start after the metadata columns (ig_col?, role, roleInHebrew).
    // Detect offset: if headers[0] is null or a known non-action label, there's an IG column.
    const hasIgColumn = headers[0] == null || (typeof headers[0] === "string" && headers[0].toLowerCase() !== "role");
    const metaOffset = hasIgColumn ? 3 : 2; // [ig, role, roleName, ...actions] or [role, roleName, ...actions]
    const igColIndex = hasIgColumn ? 0 : -1;
    const roleIdIndex = hasIgColumn ? 1 : 0;
    const roleNameIndex = hasIgColumn ? 2 : 1;

    const actionNames = headers.slice(metaOffset) as string[];

    // Determine which action indices are ignored (IG in row 0)
    const ignoredActionIndices = new Set<number>();
    for (let j = 0; j < actionNames.length; j++) {
        const igValue = igRow[j + metaOffset];
        if (typeof igValue === "string" && igValue.toLowerCase() === "ig") {
            ignoredActionIndices.add(j);
        }
    }

    const roles: RolePermissions[] = [];
    const dataStartIndex = isHeaderRow ? 1 : 2;

    for (let i = dataStartIndex; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row[roleIdIndex] == null) continue;

        // Skip roles marked with "ig"
        if (igColIndex >= 0 && typeof row[igColIndex] === "string" && row[igColIndex].toLowerCase() === "ig") {
            continue;
        }

        const actions: Record<string, boolean> = {};
        for (let j = 0; j < actionNames.length; j++) {
            if (ignoredActionIndices.has(j)) continue;
            actions[actionNames[j]] = row[j + metaOffset] === true;
        }

        roles.push({
            roleId: row[roleIdIndex],
            roleName: row[roleNameIndex],
            actions,
        });
    }

    return roles;
}

/**
 * Parses methodData.xlsx → array of method definitions with URL, HTTP method, assertions, and payload info.
 */
export function parseMethodData(): MethodInfo[] {
    const filePath = path.join(DATA_DIR, "methodData.xlsx");
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

    const methods: MethodInfo[] = [];

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || !row[0]) continue;

        methods.push({
            methodName: row[0],
            url: row[1],
            httpMethod: row[2] || "GET",
            authorizedAssertion: row[3] || "",
            unauthorizedAssertion: row[4] || "",
            payloadFile: row[5] || undefined,
            inlinePayload: row[6] || undefined,
        });
    }

    return methods;
}

/**
 * Loads the payload for a given method — either from a file or inline JSON.
 */
export function getPayload(method: MethodInfo): object | undefined {
    if (method.payloadFile) {
        const filePath = path.join(DATA_DIR, "files", method.payloadFile);
        if (fs.existsSync(filePath)) {
            const raw = fs.readFileSync(filePath, "utf-8");
            return JSON.parse(raw);
        }
    }
    if (method.inlinePayload) {
        return JSON.parse(method.inlinePayload);
    }
    return undefined;
}
