import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { CONFIG } from "../config.js";
import { getKstDate } from "../monitor.js";

const raw = await readFile(
    new URL("../data/history.json", import.meta.url),
    "utf8"
);

const state = JSON.parse(raw.replace(/^\uFEFF/, ""));

let passed = 0;
let failed = 0;

function check(name, test) {
    try {
        test();
        passed++;
        console.log(`[PASS] ${name}`);
    } catch (error) {
        failed++;
        console.error(`[FAIL] ${name}: ${error.message}`);
    }
}

check("History version", () => {
    assert.equal(state.version, 1);
});

check("Live data isolation", () => {
    assert.equal(state.mode, "live");
});

check("Records exist", () => {
    assert.ok(Array.isArray(state.records));
    assert.ok(state.records.length > 0);
});

check("Unique daily records", () => {
    const keys = state.records.map(
        r => `${r.signal_id}:${r.record_date}`
    );

    assert.equal(new Set(keys).size, keys.length);
});

check("Unique record IDs", () => {
    const ids = state.records.map(r => r.record_id);
    assert.equal(new Set(ids).size, ids.length);
});

check("Valid signal ID", () => {
    for (const r of state.records) {
        assert.equal(r.signal_id, CONFIG.signalId);
    }
});

check("Valid numeric values", () => {
    for (const r of state.records) {
        assert.ok(Number.isFinite(r.normalized_value));
    }
});

check("Valid temperature unit", () => {
    for (const r of state.records) {
        assert.equal(r.unit, "\u00B0C");
    }
});

check("Official source URL", () => {
    for (const r of state.records) {
        assert.equal(r.source_name, CONFIG.sourceName);
        assert.equal(r.source_url, CONFIG.sourceUrl);
    }
});

check("Valid timestamps", () => {
    for (const r of state.records) {
        assert.ok(Number.isFinite(Date.parse(r.source_time)));
        assert.ok(Number.isFinite(Date.parse(r.fetched_at)));
    }
});

check("KST timezone", () => {
    for (const r of state.records) {
        assert.equal(r.record_timezone, "Asia/Seoul");
    }
});

check("KST record date", () => {
    for (const r of state.records) {
        assert.equal(
            r.record_date,
            getKstDate(new Date(r.fetched_at))
        );
    }
});

check("Valid record UUID", () => {
    for (const r of state.records) {
        assert.match(
            r.record_id,
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
    }
});

check("Chronological order", () => {
    const dates = state.records.map(r => r.record_date);
    assert.deepEqual(dates, [...dates].sort());
});

check("Last good matches stored record", () => {
    assert.deepEqual(
        state.lastGood,
        state.records.at(-1)
    );
});

check("Valid freshness status", () => {
    assert.ok(
        ["fresh", "stale"].includes(state.status.freshness)
    );
});

check("Valid error code", () => {
    const allowed = [
        "none",
        "timeout",
        "auth",
        "rate_limit",
        "offline",
        "schema_error"
    ];

    assert.ok(allowed.includes(state.status.error_code));
});

check("Freshness and error consistency", () => {
    assert.equal(
        state.status.freshness === "fresh",
        state.status.error_code === "none"
    );
});

check("Valid last attempt time", () => {
    assert.ok(
        Number.isFinite(Date.parse(state.lastAttemptAt))
    );
});

console.log("--------------------------------");
console.log("RECORDS:", state.records.length);
console.log("PASSED:", passed);
console.log("FAILED:", failed);
console.log("TOTAL:", passed + failed);
console.log("RESULT:", failed === 0 ? "PASS" : "FAIL");

if (failed > 0) process.exitCode = 1;
