import { CONFIG } from "./config.js";

export class ReadingStore {
    constructor(mode = "live") {
        this.mode = mode;
        this.key = mode === "fixture"
            ? CONFIG.fixtureStorageKey
            : CONFIG.storageKey;
    }

    emptyState() {
        return {
            version: 1,
            mode: this.mode,
            records: [],
            lastGood: null,
            status: null,
            lastAttemptAt: null
        };
    }

    load() {
        const raw = localStorage.getItem(this.key);

        if (!raw) {
            return this.emptyState();
        }

        return JSON.parse(raw);
    }

    persist(state) {
        localStorage.setItem(
            this.key,
            JSON.stringify(state)
        );

        return state;
    }

    saveSuccess(reading) {
        const state = this.load();

        const index = state.records.findIndex(
            record =>
                record.signal_id === reading.signal_id &&
                record.record_date === reading.record_date
        );

        const previous = state.records[index];

        const protectedRecord = this.mode === "live"
            ? (state.sealedRecords ?? []).find(
                r =>
                    r.signal_id === reading.signal_id &&
                    r.record_date === reading.record_date
            )
            : null;

        const record = protectedRecord ?? {
            ...reading,
            record_id: previous?.record_id ??
                crypto.randomUUID()
        };

        if (index >= 0) {
            state.records[index] = record;
        } else {
            state.records.push(record);
        }

        state.records.sort(
            (a, b) => a.record_date.localeCompare(b.record_date)
        );

        state.lastGood = { ...reading, record_id: record.record_id };

        state.status = {
            freshness: "fresh",
            error_code: "none"
        };

        state.lastAttemptAt = reading.fetched_at;

        return this.persist(state);
    }

    saveFailure(errorCode, attemptedAt = new Date()) {
        const allowed = [
            "timeout",
            "auth",
            "rate_limit",
            "offline",
            "schema_error"
        ];

        if (!allowed.includes(errorCode)) {
            throw new Error("Invalid error code");
        }

        const state = this.load();

        state.status = {
            freshness: "stale",
            error_code: errorCode
        };

        state.lastAttemptAt = attemptedAt.toISOString();

        return this.persist(state);
    }

    getRecords(signalId) {
        return this.load().records.filter(
            record => record.signal_id === signalId
        );
    }

    getComparison(signalId) {
        const records = this.getRecords(signalId);

        if (records.length < 2) {
            return null;
        }

        const current = records.at(-1);
        const previous = records.at(-2);

        if (current.unit !== previous.unit) {
            return null;
        }

        const yesterday = new Date(
            current.record_date + "T00:00:00Z"
        );

        yesterday.setUTCDate(yesterday.getUTCDate() - 1);

        if (
            previous.record_date !==
            yesterday.toISOString().slice(0, 10)
        ) {
            return null;
        }

        const delta = Number(
            (current.normalized_value -
            previous.normalized_value).toFixed(6)
        );

        return {
            current,
            previous,
            delta,
            unit: current.unit,
            percent: previous.normalized_value === 0
                ? null
                : Number(
                    (
                        delta /
                        Math.abs(previous.normalized_value) *
                        100
                    ).toFixed(2)
                )
        };
    }

    reset() {
        if (this.mode !== "fixture") {
            throw new Error(
                "Live data reset is prohibited"
            );
        }

        localStorage.removeItem(this.key);

        return this.emptyState();
    }
}

export const liveStore = new ReadingStore("live");
export const fixtureStore = new ReadingStore("fixture");

