import { CONFIG } from "./config.js";
import { liveStore } from "./storage.js";

export async function loadSharedHistory() {
    const response = await fetch(
        "./data/history.json",
        { cache: "no-store" }
    );

    if (!response.ok) {
        throw new Error(
            `Shared history HTTP ${response.status}`
        );
    }

    const raw = await response.text();
    const shared = JSON.parse(raw.replace(/^\uFEFF/, ""));

    if (
        shared.version !== 1 ||
        shared.mode !== "live" ||
        !Array.isArray(shared.records)
    ) {
        throw new Error("Invalid shared history");
    }

    const local = liveStore.load();
    const merged = new Map();

    for (const record of local.records) {
        const key =
            `${record.signal_id}:${record.record_date}`;

        merged.set(key, record);
    }

    for (const record of shared.records) {
        if (
            record.signal_id !== CONFIG.signalId ||
            record.source_url !== CONFIG.sourceUrl ||
            record.record_timezone !== CONFIG.timezone ||
            record.unit !== "\u00B0C" ||
            !Number.isFinite(record.normalized_value) ||
            !Number.isFinite(Date.parse(record.fetched_at))
        ) {
            throw new Error("Invalid shared record");
        }

        const key =
            `${record.signal_id}:${record.record_date}`;

        const previous = merged.get(key);

        const newest =
            !previous ||
            Date.parse(record.fetched_at) >=
            Date.parse(previous.fetched_at)
                ? record
                : previous;

        merged.set(key, {
            ...newest,
            record_id: record.record_id
        });
    }

    const sealedResponse = await fetch(
        "./data/sealed-records.json",
        { cache: "no-store" }
    );

    if (!sealedResponse.ok) {
        throw new Error("Sealed records unavailable");
    }

    const sealedRaw = await sealedResponse.text();
    const sealed = JSON.parse(
        sealedRaw.replace(/^\uFEFF/, "")
    );

    if (sealed.version !== 1 || !Array.isArray(sealed.records)) {
        throw new Error("Invalid sealed records");
    }

    local.sealedRecords = sealed.records;

    for (const record of sealed.records) {
        const key =
            `${record.signal_id}:${record.record_date}`;

        merged.set(key, record);
    }

    console.info(
        "SEALED RECORDS LOADED:",
        sealed.records.length
    );

    local.records = [...merged.values()].sort(
        (a, b) => a.record_date.localeCompare(b.record_date)
    );

    local.lastGood = local.records.at(-1) ?? null;

    if (
        !local.lastAttemptAt ||
        Date.parse(shared.lastAttemptAt) >=
        Date.parse(local.lastAttemptAt)
    ) {
        local.status = shared.status;
        local.lastAttemptAt = shared.lastAttemptAt;
    }

    liveStore.persist(local);

    console.info(
        "SHARED HISTORY LOADED:",
        local.records.length
    );

    return local;
}

