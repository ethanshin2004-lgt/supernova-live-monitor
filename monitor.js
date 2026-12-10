import { CONFIG } from "./config.js";

export class MonitorError extends Error {
    constructor(code, message) {
        super(message);
        this.name = "MonitorError";
        this.code = code;
    }
}

export function getKstDate(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: CONFIG.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const get = type => parts.find(p => p.type === type).value;

    return `${get("year")}-${get("month")}-${get("day")}`;
}

export function normalizeLive(raw, fetchedAt = new Date()) {
    const value = raw?.current?.temperature_2m;
    const unit = raw?.current_units?.temperature_2m;
    const sourceTime = raw?.current?.time;

    if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        unit !== "\u00B0C" ||
        typeof sourceTime !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(sourceTime) ||
        raw.timezone !== CONFIG.timezone ||
        raw.utc_offset_seconds !== 32400 ||
        !Number.isFinite(Date.parse(`${sourceTime}+09:00`))
    ) {
        throw new MonitorError(
            "schema_error",
            "Unexpected upstream response format"
        );
    }

    return {
        signal_id: CONFIG.signalId,
        normalized_value: value,
        unit,
        source_name: CONFIG.sourceName,
        source_url: CONFIG.sourceUrl,
        source_time: new Date(`${sourceTime}+09:00`).toISOString(),
        fetched_at: fetchedAt.toISOString(),
        record_timezone: CONFIG.timezone,
        record_date: getKstDate(fetchedAt)
    };
}

export async function fetchLive() {
    const controller = new AbortController();
    const timer = setTimeout(
        () => controller.abort(),
        CONFIG.timeoutMs
    );

    try {
        const response = await fetch(CONFIG.sourceUrl, {
            signal: controller.signal,
            cache: "no-store"
        });

        if ([401, 403].includes(response.status)) {
            throw new MonitorError("auth", "Upstream access denied");
        }

        if (response.status === 429) {
            throw new MonitorError("rate_limit", "Rate limit exceeded");
        }

        if (!response.ok) {
            throw new MonitorError("offline", `HTTP ${response.status}`);
        }

        let raw;

        try {
            raw = await response.json();
        } catch (error) {
            if (error.name === "AbortError") throw error;
            throw new MonitorError("schema_error", "Invalid JSON response");
        }

        return normalizeLive(raw);

    } catch (error) {
        if (error instanceof MonitorError) throw error;

        if (error.name === "AbortError") {
            throw new MonitorError("timeout", "Request timed out");
        }

        throw new MonitorError("offline", "Network unavailable");

    } finally {
        clearTimeout(timer);
    }
}
