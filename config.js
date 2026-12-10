export const CONFIG = Object.freeze({
    appName: "SUPERNOVA Live Monitor",
    version: "1.0.0",
    signalId: "seoul-temperature",
    sourceName: "Open-Meteo",
    sourceUrl: "https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&current=temperature_2m&timezone=Asia%2FSeoul",
    timezone: "Asia/Seoul",
    timeoutMs: 10000,
    refreshIntervalMs: 300000,
    fixturePath: "./assets/t04-real-information-board-public-v1/fixtures/",
    storageKey: "supernova-live-monitor-live-v1",
    fixtureStorageKey: "supernova-live-monitor-fixture-v1"
});
