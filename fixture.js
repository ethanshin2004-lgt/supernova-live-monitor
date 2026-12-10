import { CONFIG } from "./config.js";
import { MonitorError, getKstDate } from "./monitor.js";

const allowedFixtures = new Set([
    "normal-d1-a",
    "normal-d1-b",
    "normal-d2",
    "timeout",
    "auth-401",
    "rate-429",
    "offline",
    "schema-break",
    "recover-d2"
]);

export async function loadFixture(name) {
    if (!allowedFixtures.has(name)) {
        throw new Error("Unknown fixture");
    }

    const response = await fetch(
        CONFIG.fixturePath + name + ".json",
        { cache: "no-store" }
    );

    if (!response.ok) {
        throw new Error("Fixture file unavailable");
    }

    return response.json();
}

export function normalizeFixture(payload, virtualNow) {
    const p = payload;

    if (
        !p ||
        typeof p.signal_id !== "string" ||
        !Number.isFinite(p.normalized_value) ||
        typeof p.unit !== "string" ||
        typeof p.source_name !== "string" ||
        typeof p.source_url !== "string" ||
        !p.source_url.startsWith("https://") ||
        (p.source_time !== null && !Number.isFinite(Date.parse(p.source_time))) ||
        !Number.isFinite(Date.parse(p.fetched_at)) ||
        p.record_timezone !== CONFIG.timezone ||
        p.record_date !== getKstDate(new Date(virtualNow))
    ) {
        throw new MonitorError(
            "schema_error",
            "Invalid fixture payload"
        );
    }

    return {
        signal_id: p.signal_id,
        normalized_value: p.normalized_value,
        unit: p.unit,
        source_name: p.source_name,
        source_url: p.source_url,
        source_time: p.source_time,
        fetched_at: p.fetched_at,
        record_timezone: p.record_timezone,
        record_date: p.record_date
    };
}

export async function replayFixture(fixture) {
    const t = fixture.transport;

    if (
        t.mode === "timeout" ||
        t.delay_ms > t.deadline_ms
    ) {
        await new Promise(resolve =>
            setTimeout(resolve, t.deadline_ms)
        );

        throw new MonitorError(
            "timeout", "Response timed out"
        );
    }

    if (t.mode === "offline") {
        throw new MonitorError(
            "offline", "Network unavailable"
        );
    }

    if ([401, 403].includes(t.status)) {
        throw new MonitorError(
            "auth", "Upstream access denied"
        );
    }

    if (t.status === 429) {
        throw new MonitorError(
            "rate_limit", "Rate limit exceeded"
        );
    }

    if (t.status !== 200) {
        throw new MonitorError(
            "offline", "Upstream unavailable"
        );
    }

    await new Promise(resolve =>
        setTimeout(resolve, t.delay_ms || 0)
    );

    return normalizeFixture(
        fixture.payload,
        fixture.virtual_now
    );
}

