import { readFile, writeFile, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fetchLive, MonitorError } from "../monitor.js";

const historyPath = new URL(
    "../data/history.json",
    import.meta.url
);

const tempPath = new URL(
    `../data/history.${randomUUID()}.tmp`,
    import.meta.url
);

const raw = await readFile(historyPath, "utf8");
const state = JSON.parse(raw.replace(/^\uFEFF/, ""));

if (
    state.version !== 1 ||
    state.mode !== "live" ||
    !Array.isArray(state.records)
) {
    throw new Error("Invalid live history");
}

const sealedRaw = await readFile(
    new URL("../data/sealed-records.json", import.meta.url),
    "utf8"
);

const sealed = JSON.parse(
    sealedRaw.replace(/^\uFEFF/, "")
);

if (sealed.version !== 1 || !Array.isArray(sealed.records)) {
    throw new Error("Invalid sealed records");
}

const beforeCount = state.records.length;

try {
    const reading = await fetchLive();

    const index = state.records.findIndex(
        record =>
            record.signal_id === reading.signal_id &&
            record.record_date === reading.record_date
    );

    const previous = state.records[index];

    const protectedRecord = sealed.records.find(
        r =>
            r.signal_id === reading.signal_id &&
            r.record_date === reading.record_date
    );

    const record = protectedRecord ?? {
        ...reading,
        record_id: previous?.record_id ?? randomUUID()
    };

    if (index >= 0) {
        state.records[index] = record;
        console.log(protectedRecord ? "ACTION: SEALED PRESERVED" : "ACTION: UPDATE");
    } else {
        state.records.push(record);
        console.log("ACTION: INSERT");
    }

    state.records.sort(
        (a, b) => a.record_date.localeCompare(b.record_date)
    );

    state.lastGood = record;

    state.status = {
        freshness: "fresh",
        error_code: "none"
    };

    state.lastAttemptAt = reading.fetched_at;

    console.log("DATE:", record.record_date);
    console.log("VALUE:", record.normalized_value, record.unit);
    console.log("RECORD ID:", record.record_id);

} catch (error) {
    if (!(error instanceof MonitorError)) {
        throw error;
    }

    state.status = {
        freshness: "stale",
        error_code: error.code
    };

    state.lastAttemptAt = new Date().toISOString();

    console.log("ACTION: PRESERVE LAST GOOD");
    console.log("ERROR CODE:", error.code);
}

await writeFile(
    tempPath,
    JSON.stringify(state, null, 2) + "\n",
    "utf8"
);

await rename(tempPath, historyPath);

console.log("PREVIOUS COUNT:", beforeCount);
console.log("CURRENT COUNT:", state.records.length);
console.log("FRESHNESS:", state.status.freshness);
console.log("ERROR CODE:", state.status.error_code);
console.log("HISTORY SAVE COMPLETE");

