import fs from "fs";
import path from "path";

const FIXTURES_DIR = path.resolve(__dirname, "../fixtures");

export interface TokenData {
    token: string;
}

/**
 * Ensures the fixtures directory exists.
 */
function ensureFixturesDir(): void {
    if (!fs.existsSync(FIXTURES_DIR)) {
        fs.mkdirSync(FIXTURES_DIR, { recursive: true });
    }
}

/**
 * Writes a captured token to a fixture JSON file.
 */
export function writeToken(fileName: string, token: string): void {
    ensureFixturesDir();
    const filePath = path.join(FIXTURES_DIR, fileName);
    const data: TokenData = { token };
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
}

/**
 * Reads a token from a fixture JSON file.
 * Returns the full "Bearer ..." string.
 */
export function readToken(fileName: string): string {
    const filePath = path.join(FIXTURES_DIR, fileName);
    if (!fs.existsSync(filePath)) {
        throw new Error(`Token file not found: ${filePath}`);
    }
    const raw = fs.readFileSync(filePath, "utf-8");
    const data: TokenData = JSON.parse(raw);
    return data.token;
}

/**
 * Reads the office token from fixtures/authOffice.json
 */
export function getOfficeToken(): string {
    return readToken("authOffice.json");
}

/**
 * Reads the supplier token from fixtures/authSupplier.json
 */
export function getSupplierToken(): string {
    return readToken("authSupplier.json");
}
