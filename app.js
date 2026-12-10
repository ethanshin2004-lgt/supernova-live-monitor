import { loadSharedHistory } from "./shared-storage.js";
import { loadFixture, replayFixture } from "./fixture.js";
import { CONFIG } from "./config.js";
import { fetchLive } from "./monitor.js";
import { liveStore, fixtureStore } from "./storage.js";

const $ = id => document.getElementById(id);

let mode = "live";
let busy = false;
let fixtureBusy = false;
let latency = null;

const messages = {
    none: "정상적으로 데이터를 조회했습니다.",
    timeout: "응답 시간 초과. 다시 시도해 주세요.",
    auth: "외부 데이터 원천에서 접근을 거부했습니다.",
    rate_limit: "API 호출 제한. 잠시 후 다시 시도해 주세요.",
    offline: "네트워크 연결을 확인해 주세요.",
    schema_error: "외부 데이터 응답 형식이 변경되었습니다."
};

function formatTime(value) {
    if (!value) return "--";

    return new Intl.DateTimeFormat("ko-KR", {
        timeZone: CONFIG.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).format(new Date(value));
}

function updateClock() {
    $("clock").textContent =
        formatTime(new Date()) + " KST";
}

function currentStore() {
    return mode === "live" ? liveStore : fixtureStore;
}

function renderChart(records) {
    const chart = $("chart");
    chart.replaceChildren();

    if (!records.length) {
        chart.textContent = "저장된 데이터가 없습니다.";
        return;
    }

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");

    svg.setAttribute("viewBox", "0 0 800 240");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "일별 데이터 변화 그래프");

    function element(tag, attrs, text) {
        const node = document.createElementNS(ns, tag);

        for (const [key, value] of Object.entries(attrs)) {
            node.setAttribute(key, value);
        }

        if (text !== undefined) {
            node.textContent = text;
        }

        svg.appendChild(node);
        return node;
    }

    const data = records.slice(-14);
    const values = data.map(r => r.normalized_value);
    const min = Math.min(...values) - 1;
    const max = Math.max(...values) + 1;

    for (let i = 0; i < 5; i++) {
        const y = 25 + i * 45;

        element("line", {
            x1: 65, y1: y,
            x2: 760, y2: y,
            stroke: "#23354e"
        });

        element("text", {
            x: 5, y: y + 4,
            fill: "#94a3b8",
            "font-size": 12
        }, (max - (max - min) * i / 4).toFixed(1));
    }

    const points = data.map((record, i) => ({
        x: data.length === 1
            ? 410
            : 80 + i * 660 / (data.length - 1),
        y: 205 -
            (record.normalized_value - min) /
            (max - min) * 180,
        record
    }));

    element("polyline", {
        points: points.map(p => `${p.x},${p.y}`).join(" "),
        fill: "none",
        stroke: "#38bdf8",
        "stroke-width": 3
    });

    for (const point of points) {
        element("circle", {
            cx: point.x,
            cy: point.y,
            r: 5,
            fill: "#38bdf8"
        });

        element("text", {
            x: point.x,
            y: point.y - 12,
            fill: "#e2e8f0",
            "font-size": 14,
            "text-anchor": "middle"
        }, `${point.record.normalized_value} ${point.record.unit}`);

        element("text", {
            x: point.x,
            y: 230,
            fill: "#94a3b8",
            "font-size": 11,
            "text-anchor": "middle"
        }, point.record.record_date.slice(5));
    }

    chart.appendChild(svg);
}

function render() {
    const store = currentStore();
    const state = store.load();
    const reading = state.lastGood;
    const status = state.status;
    const records = state.records;

    $("currentValue").textContent =
        reading?.normalized_value ?? "--";

    $("currentUnit").textContent =
        reading?.unit ?? "";

    $("sourceName").textContent =
        reading?.source_name ?? "--";

    $("sourceTime").textContent =
        formatTime(reading?.source_time);

    $("fetchedAt").textContent =
        formatTime(reading?.fetched_at);

    $("attemptedAt").textContent =
        formatTime(state.lastAttemptAt);

    $("timezone").textContent = CONFIG.timezone;

    const link = $("sourceLink");
    link.textContent = reading?.source_url ?? "--";
    link.removeAttribute("href");

    if (reading?.source_url) {
        try {
            const url = new URL(reading.source_url);

            if (["https:", "http:"].includes(url.protocol)) {
                link.href = url.href;
            }
        } catch {}
    }

    $("freshness").textContent = status
        ? `${status.freshness.toUpperCase()} / ${status.error_code.toUpperCase()}`
        : "WAITING";

    $("freshness").className =
        "status " + (status?.freshness ?? "");

    $("healthFreshness").textContent =
        status?.freshness ?? "--";

    $("errorCode").textContent =
        status?.error_code ?? "--";

    $("latency").textContent =
        mode === "live" && latency !== null
            ? `${latency} ms`
            : "--";

    $("statusMessage").textContent = status
        ? messages[status.error_code] ?? status.error_code
        : "데이터 조회 대기 중";

    if (status?.freshness === "stale" && reading) {
        $("statusMessage").textContent +=
            " 마지막 정상값을 유지합니다.";
    }

    $("retryBtn").hidden = status?.freshness !== "stale";

    $("retryBtn").disabled = busy || fixtureBusy;

    $("retryBtn").textContent = mode === "live"
        ? "다시 시도 / 데이터 재조회"
        : "다시 시도 / 장애 복구";

    $("recordCount").textContent = records.length;

    const comparison = reading
        ? store.getComparison(reading.signal_id)
        : null;

    $("dailyDelta").textContent = comparison
        ? `${comparison.delta > 0 ? "+" : ""}${comparison.delta} ${comparison.unit}`
        : "--";

    $("comparisonText").textContent = comparison
        ? `${comparison.previous.record_date} → ${comparison.current.record_date}`
        : "비교할 기록이 부족합니다.";

    const body = $("historyBody");
    body.replaceChildren();

    for (const record of [...records].reverse()) {
        const row = document.createElement("tr");

        const fields = [
            record.record_date,
            `${record.normalized_value} ${record.unit}`,
            formatTime(record.source_time),
            formatTime(record.fetched_at),
            record.record_id
        ];

        for (const value of fields) {
            const cell = document.createElement("td");
            cell.textContent = value ?? "--";
            row.appendChild(cell);
        }

        body.appendChild(row);
    }

    renderChart(records);
}

async function refreshLive() {
    if (busy || mode !== "live") return;

    busy = true;
    $("refreshBtn").disabled = true;
    $("refreshBtn").textContent = "조회 중...";

    const start = performance.now();

    try {
        const reading = await fetchLive();
        liveStore.saveSuccess(reading);
    } catch (error) {
        if (error.name === "MonitorError") {
            liveStore.saveFailure(error.code);
        } else {
            console.error(error);
            $("statusMessage").textContent =
                "저장 처리 오류가 발생했습니다.";
            return;
        }
    } finally {
        latency = Math.round(performance.now() - start);
        busy = false;
        $("refreshBtn").disabled = false;
        $("refreshBtn").textContent =
            "데이터 조회 / 다시 시도";
    }

    render();
}

function switchMode(nextMode) {
    mode = nextMode;

    $("liveTab").classList.toggle(
        "active", mode === "live"
    );

    $("fixtureTab").classList.toggle(
        "active", mode === "fixture"
    );

    $("fixturePanel").hidden = mode !== "fixture";
    $("refreshBtn").hidden = mode !== "live";

    $("modeBanner").className =
        mode === "live" ? "banner" : "banner synthetic";

    $("modeBanner").textContent =
        mode === "live"
            ? "LIVE MODE - 실제 공개 데이터"
            : "FIXTURE MODE - 합성 평가 데이터";

    $("signalName").textContent =
        mode === "live"
            ? "서울 현재 기온"
            : "공식 합성 테스트 데이터";

    render();
}

$("liveTab").addEventListener("click", () => {
    switchMode("live");
});

$("fixtureTab").addEventListener("click", () => {
    switchMode("fixture");
});

$("refreshBtn").addEventListener("click", refreshLive);

$("runFixtureBtn").disabled = false;
$("resetFixtureBtn").disabled = false;

updateClock();
setInterval(updateClock, 1000);

async function initialize() {
    try {
        await loadSharedHistory();
    } catch (error) {
        console.warn("Shared history unavailable:", error);
    }

    render();
    await refreshLive();
}

initialize();

setInterval(refreshLive, CONFIG.refreshIntervalMs);

console.info("SUPERNOVA LIVE MONITOR ONLINE");




async function runSelectedFixture() {
    if (fixtureBusy || mode !== "fixture") return;

    fixtureBusy = true;
    $("runFixtureBtn").disabled = true;
    $("resetFixtureBtn").disabled = true;

    const name = $("fixtureSelect").value;

    try {
        const fixture = await loadFixture(name);
        const before = fixtureStore.load();
        const liveBefore = JSON.stringify(liveStore.load());

        try {
            const reading = await replayFixture(fixture);
            fixtureStore.saveSuccess(reading);
        } catch (error) {
            if (error.name !== "MonitorError") throw error;

            fixtureStore.saveFailure(
                error.code,
                new Date(fixture.virtual_now)
            );
        }

        const state = fixtureStore.load();
        const comparison = state.lastGood
            ? fixtureStore.getComparison(
                state.lastGood.signal_id
            )
            : null;

        const actual = {
            freshness: state.status.freshness,
            error_code: state.status.error_code,
            row_count: state.records.length,
            stored_value:
                state.lastGood?.normalized_value ?? null,
            delta: comparison?.delta ?? null
        };

        const checks = Object.keys(actual).map(key => ({
            field: key,
            expected: fixture.expected[key],
            actual: actual[key],
            pass: actual[key] === fixture.expected[key]
        }));

        const liveAfter = JSON.stringify(liveStore.load());
        const liveDataModified = liveBefore !== liveAfter;

        checks.push({
            field: "live_data_modified",
            expected: false,
            actual: liveDataModified,
            pass: !liveDataModified
        });

        const passed = checks.every(c => c.pass);

        $("fixtureLog").textContent = JSON.stringify({
            fixture_id: fixture.fixture_id,
            result: passed ? "PASS" : "FAIL",
            checks,
            previous_row_count: before.records.length,
            current_row_count: state.records.length,
            previous_record_id:
                before.lastGood?.record_id ?? null,
            current_record_id:
                state.lastGood?.record_id ?? null,
            virtual_now: fixture.virtual_now,
            live_data_modified: liveDataModified
        }, null, 2);

        render();

    } catch (error) {
        $("fixtureLog").textContent =
            "TEST ERROR: " + error.message;
    } finally {
        fixtureBusy = false;
        $("runFixtureBtn").disabled = false;
        $("resetFixtureBtn").disabled = false;
    }
}

$("runFixtureBtn").addEventListener(
    "click", runSelectedFixture
);

$("resetFixtureBtn").addEventListener("click", () => {
    if (fixtureBusy) return;

    fixtureStore.reset();

    $("fixtureLog").textContent =
        "FIXTURE RESET COMPLETE";

    render();
});



$("retryBtn").addEventListener("click", async () => {
    if (busy || fixtureBusy) return;

    $("retryBtn").disabled = true;
    $("retryBtn").textContent = "복구 중...";

    try {
        if (mode === "live") {
            await refreshLive();
        } else {
            const select = $("fixtureSelect");

            const recovery = [...select.options].find(
                option => /recover-d2/i.test(option.value)
            );

            if (!recovery) {
                throw new Error("Recovery fixture not found");
            }

            select.value = recovery.value;
            await runSelectedFixture();
        }
    } catch (error) {
        console.error("Recovery failed:", error);
    } finally {
        render();
    }
});
