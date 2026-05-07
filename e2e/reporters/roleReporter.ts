import type { Reporter, TestCase, TestResult, FullResult, Suite } from "@playwright/test/reporter";
import * as fs from "fs";
import * as path from "path";

interface TestEntry {
    title: string;
    status: "passed" | "failed" | "skipped" | "timedOut" | "interrupted";
    duration: number;
    error?: string;
}

interface RoleGroup {
    tests: TestEntry[];
    passed: number;
    failed: number;
}

class RoleHtmlReporter implements Reporter {
    private roles: Map<string, RoleGroup> = new Map();
    private outputDir: string;
    private autoOpen: boolean;
    private startTime: number = 0;

    constructor(options?: { outputDir?: string; open?: boolean }) {
        this.outputDir = options?.outputDir || "reports";
        this.autoOpen = options?.open ?? true;
    }

    onBegin() {
        this.startTime = Date.now();
    }

    onTestEnd(test: TestCase, result: TestResult) {
        // Extract role name from describe block: "Role: קניין (10)"
        const suiteName = test.parent?.title || "Unknown";

        if (!this.roles.has(suiteName)) {
            this.roles.set(suiteName, { tests: [], passed: 0, failed: 0 });
        }

        const group = this.roles.get(suiteName)!;
        const entry: TestEntry = {
            title: test.title,
            status: result.status,
            duration: result.duration,
        };

        if (result.status === "failed" && result.errors.length > 0) {
            entry.error = result.errors[0].message || "";
        }

        group.tests.push(entry);
        if (result.status === "passed") group.passed++;
        else group.failed++;
    }

    onEnd(result: FullResult) {
        const totalDuration = Date.now() - this.startTime;
        const html = this.generateHtml(totalDuration);
        const outDir = path.resolve(this.outputDir);
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        const filePath = path.join(outDir, "role-report.html");
        fs.writeFileSync(filePath, html, "utf-8");
        console.log(`\n📊 Role report: ${filePath}\n`);

        if (this.autoOpen) {
            const { exec } = require("child_process");
            exec(`start "" "${filePath}"`);
        }
    }

    private generateHtml(totalDuration: number): string {
        let roleBlocks = "";
        let totalPassed = 0;
        let totalFailed = 0;

        for (const [roleName, group] of this.roles) {
            totalPassed += group.passed;
            totalFailed += group.failed;

            const total = group.tests.length;
            const roleDuration = group.tests.reduce((sum, t) => sum + t.duration, 0);
            const roleDurationStr = this.formatDuration(roleDuration);
            const statusClass = group.failed > 0 ? "has-failures" : "all-passed";
            const summary = group.failed > 0
                ? `<span class="fail-count">${group.failed}/${total} failed</span>`
                : `<span class="pass-count">${total}/${total} passed</span>`;

            let testRows = "";
            for (const t of group.tests) {
                const icon = t.status === "passed" ? "✓" : "✗";
                const cls = t.status === "passed" ? "test-pass" : "test-fail";
                const duration = `${(t.duration / 1000).toFixed(1)}s`;
                const errorBlock = t.error
                    ? `<div class="error-msg">${this.escapeHtml(t.error.substring(0, 300))}</div>`
                    : "";
                testRows += `<div class="test-row ${cls}"><span class="icon">${icon}</span><span class="test-title">${this.escapeHtml(t.title)}</span><span class="duration">${duration}</span>${errorBlock}</div>`;
            }

            roleBlocks += `
<details class="role-block ${statusClass}">
  <summary class="role-summary">${this.escapeHtml(roleName)} — ${summary} <span class="role-duration">(${roleDurationStr})</span></summary>
  <div class="tests-list">${testRows}</div>
</details>`;
        }

        const totalAll = totalPassed + totalFailed;
        const overallStatus = totalFailed > 0 ? "FAILED" : "PASSED";
        const overallClass = totalFailed > 0 ? "overall-fail" : "overall-pass";
        const totalDurationStr = this.formatDuration(totalDuration);

        return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8">
<title>Permissions Test Report</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #1a1a2e; color: #eee; padding: 24px; }
h1 { text-align: center; margin-bottom: 8px; font-size: 1.6em; }
.overall { text-align: center; margin-bottom: 24px; font-size: 1.1em; }
.overall-pass { color: #4caf50; }
.overall-fail { color: #f44336; }
.role-block { background: #16213e; border-radius: 8px; margin-bottom: 12px; border: 1px solid #0f3460; }
.role-block.has-failures { border-color: #f44336; }
.role-block.all-passed { border-color: #4caf50; }
.role-summary { padding: 14px 18px; cursor: pointer; font-size: 1.05em; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 12px; }
.role-summary::-webkit-details-marker { display: none; }
.role-summary::before { content: "▶"; font-size: 0.7em; transition: transform 0.2s; }
details[open] .role-summary::before { transform: rotate(90deg); }
.fail-count { color: #f44336; font-weight: 700; }
.pass-count { color: #4caf50; font-weight: 700; }
.tests-list { padding: 8px 18px 14px; }
.test-row { padding: 8px 12px; border-radius: 4px; margin-bottom: 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.test-pass { background: rgba(76,175,80,0.1); }
.test-fail { background: rgba(244,67,54,0.1); }
.icon { font-size: 1.1em; }
.test-pass .icon { color: #4caf50; }
.test-fail .icon { color: #f44336; }
.test-title { flex: 1; }
.duration { color: #888; font-size: 0.85em; }
.role-duration { color: #aaa; font-size: 0.85em; font-weight: 400; }
.error-msg { width: 100%; margin-top: 6px; padding: 8px; background: rgba(244,67,54,0.15); border-radius: 4px; font-size: 0.8em; color: #ff8a80; white-space: pre-wrap; word-break: break-word; direction: ltr; text-align: left; }
</style>
</head>
<body>
<h1>📋 Permissions Test Report</h1>
<div class="overall ${overallClass}">${overallStatus} — ${totalPassed} passed, ${totalFailed} failed (${totalAll} total) | ⏱ ${totalDurationStr}</div>
${roleBlocks}
</body>
</html>`;
    }

    private escapeHtml(str: string): string {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    private formatDuration(ms: number): string {
        if (ms < 1000) return `${ms}ms`;
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        if (minutes === 0) return `${seconds}s`;
        return `${minutes}m ${remainingSeconds}s`;
    }
}

export default RoleHtmlReporter;
