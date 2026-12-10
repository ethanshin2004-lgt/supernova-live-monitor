import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const ajv = new Ajv2020({
    allErrors: true,
    strict: true
});

addFormats(ajv);

const base = new URL(
    "../assets/t04-real-information-board-public-v1/",
    import.meta.url
);

async function readJson(path) {
    const raw = await readFile(path, "utf8");
    return JSON.parse(raw.replace(/^\uFEFF/, ""));
}

const validateReading = ajv.compile(
    await readJson(
        new URL("normalized-reading.schema.json", base)
    )
);

const validateStatus = ajv.compile(
    await readJson(
        new URL("reading-status.schema.json", base)
    )
);

const validateFixture = ajv.compile(
    await readJson(
        new URL("fixture.schema.json", base)
    )
);

let passed = 0;
let failed = 0;

function check(name, condition, details = null) {
    if (condition) {
        passed++;
        console.log(`[PASS] ${name}`);
    } else {
        failed++;
        console.error(`[FAIL] ${name}`);

        if (details) {
            console.error(JSON.stringify(details, null, 2));
        }
    }
}

function validate(name, validator, data) {
    const valid = validator(data);
    check(name, valid, validator.errors);
}

function normalize(record) {
    const { record_id, ...reading } = record;
    return reading;
}

const history = await readJson(
    new URL("../data/history.json", import.meta.url)
);

const sealed = await readJson(
    new URL("../data/sealed-records.json", import.meta.url)
);

check("Live records exist", history.records.length > 0);
check("Sealed records exist", sealed.records.length > 0);

for (const record of history.records) {
    validate(
        `Live reading: ${record.record_date}`,
        validateReading,
        normalize(record)
    );
}

for (const record of sealed.records) {
    validate(
        `Sealed reading: ${record.record_date}`,
        validateReading,
        normalize(record)
    );

    const actual = history.records.find(
        r =>
            r.signal_id === record.signal_id &&
            r.record_date === record.record_date
    );

    let matches = false;

    try {
        assert.deepStrictEqual(actual, record);
        matches = true;
    } catch {}

    check(
        `Sealed record integrity: ${record.record_date}`,
        matches
    );
}

validate(
    "Last good reading",
    validateReading,
    normalize(history.lastGood)
);

validate(
    "Live reading status",
    validateStatus,
    history.status
);

const fixtureDir = new URL("fixtures/", base);

const fixtureFiles = (await readdir(fixtureDir))
    .filter(name => name.endsWith(".json"))
    .sort();

check("Official fixtures exist", fixtureFiles.length > 0);

for (const file of fixtureFiles) {
    validate(
        `Official fixture: ${file}`,
        validateFixture,
        await readJson(new URL(file, fixtureDir))
    );
}

const sample = normalize(history.records[0]);

check(
    "Reject string numeric value",
    !validateReading({
        ...sample,
        normalized_value: "4"
    })
);

check(
    "Reject invalid timezone",
    !validateReading({
        ...sample,
        record_timezone: "UTC"
    })
);

check(
    "Reject insecure source URL",
    !validateReading({
        ...sample,
        source_url: "http://example.com"
    })
);

check(
    "Reject unexpected property",
    !validateReading({
        ...sample,
        unexpected: true
    })
);

check(
    "Reject invalid timestamp",
    !validateReading({
        ...sample,
        fetched_at: "invalid"
    })
);

const { unit, ...missingUnit } = sample;

check(
    "Reject missing required unit",
    !validateReading(missingUnit)
);

check(
    "Reject fresh status with timeout",
    !validateStatus({
        freshness: "fresh",
        error_code: "timeout"
    })
);

check(
    "Reject stale status without error",
    !validateStatus({
        freshness: "stale",
        error_code: "none"
    })
);

console.log("--------------------------------");
console.log("OFFICIAL SCHEMA VALIDATION");
console.log("PASSED:", passed);
console.log("FAILED:", failed);
console.log("TOTAL:", passed + failed);
console.log("RESULT:", failed === 0 ? "PASS" : "FAIL");

if (failed > 0) {
    process.exitCode = 1;
}
