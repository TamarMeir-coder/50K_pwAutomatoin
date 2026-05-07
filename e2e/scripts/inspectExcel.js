const XLSX = require("xlsx");
const path = require("path");

const filePath = path.resolve(__dirname, "../../actionPerRole.xlsx");
const wb = XLSX.readFile(filePath);
const ws = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });

console.log("=== actionPerRole.xlsx ===");
console.log("Sheet name:", wb.SheetNames[0]);
console.log("Total rows:", rows.length);
for (let i = 0; i < rows.length; i++) {
    console.log("Row " + i + " (len=" + (rows[i] ? rows[i].length : 0) + "):", JSON.stringify(rows[i]));
}

// Also check methodData.xlsx
const filePath2 = path.resolve(__dirname, "../../methodData.xlsx");
const wb2 = XLSX.readFile(filePath2);
const ws2 = wb2.Sheets[wb2.SheetNames[0]];
const rows2 = XLSX.utils.sheet_to_json(ws2, { header: 1 });

console.log("\n=== methodData.xlsx ===");
console.log("Total rows:", rows2.length);
for (let i = 0; i < Math.min(rows2.length, 10); i++) {
    console.log("Row " + i + ":", JSON.stringify(rows2[i]));
}
