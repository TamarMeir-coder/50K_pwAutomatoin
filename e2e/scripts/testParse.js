const XLSX = require("xlsx");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../../");
const filePath = path.join(DATA_DIR, "actionPerRole.xlsx");
const wb = XLSX.readFile(filePath);
const ws = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

const igRow = rows[0] || [];
const headers = rows[1];

// Detect IG column
const hasIgColumn = headers[0] == null || (typeof headers[0] === "string" && headers[0].toLowerCase() !== "role");
const metaOffset = hasIgColumn ? 3 : 2;
const igColIndex = hasIgColumn ? 0 : -1;
const roleIdIndex = hasIgColumn ? 1 : 0;
const roleNameIndex = hasIgColumn ? 2 : 1;

console.log("Has IG column:", hasIgColumn);
console.log("Meta offset:", metaOffset);

const actionNames = headers.slice(metaOffset);
console.log("Action names:", actionNames);

const ignoredActions = [];
for (let j = 0; j < actionNames.length; j++) {
    const igValue = igRow[j + metaOffset];
    if (typeof igValue === "string" && igValue.toLowerCase() === "ig") {
        ignoredActions.push(actionNames[j]);
    }
}
console.log("Ignored actions:", ignoredActions);

for (let i = 2; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row[roleIdIndex] == null) continue;
    const isIgnored = igColIndex >= 0 && typeof row[igColIndex] === "string" && row[igColIndex].toLowerCase() === "ig";
    console.log(`Role: ${row[roleNameIndex]} (${row[roleIdIndex]}) - ${isIgnored ? "IGNORED" : "ACTIVE"}`);
}
