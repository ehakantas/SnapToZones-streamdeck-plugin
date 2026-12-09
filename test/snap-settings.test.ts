import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findLayout, parseSnapSettings, resolveLayouts } from "../src/core/snap-settings";

const text = fs.readFileSync(path.join(import.meta.dirname, "fixtures", "settings.json"), "utf8");
const MON1 = "\\\\?\\DISPLAY#TEST0001#5&1&0&UID1#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}";
const MON3 = "\\\\?\\DISPLAY#TEST0003#5&1&0&UID3#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}";

describe("parseSnapSettings", () => {
	const s = parseSnapSettings(text);

	it("reads layouts and zones in SnapToZones' camelCase format", () => {
		expect(s.layouts.map((l) => l.id)).toEqual(["main-and-side", "layout-eee55575"]);
		expect(findLayout(s, "layout-eee55575")!.zones[1]).toEqual({ id: "zone-2", x: 0.5721875000000001, y: 0, width: 0.42781249999999993, height: 0.5 });
	});

	it("drops invalid layouts, as SnapToZones does", () => {
		expect(findLayout(s, "broken")).toBeUndefined();
	});

	it("accepts a UTF-8 BOM", () => {
		expect(parseSnapSettings(`\uFEFF${text}`).layouts).toHaveLength(2);
	});

	it("throws on non-JSON so the last good copy can be kept", () => {
		expect(() => parseSnapSettings("{ half")).toThrow();
		expect(() => parseSnapSettings("[]")).toThrow();
	});
});

describe("resolveLayouts (same rules as AppSettings.ResolveLayouts)", () => {
	const s = parseSnapSettings(text);
	it("uses the monitor's own list", () => {
		expect(resolveLayouts(s, MON1).map((l) => l.id)).toEqual(["layout-eee55575"]);
	});
	it("falls back to the first layout for an unknown monitor", () => {
		expect(resolveLayouts(s, "\\\\?\\DISPLAY#OTHER").map((l) => l.id)).toEqual(["main-and-side"]);
	});
	it("keeps an explicitly empty list empty", () => {
		expect(resolveLayouts(s, MON3)).toEqual([]);
	});
	it("accepts the old GDI-name key and skips missing or repeated ids", () => {
		expect(resolveLayouts(s, "\\\\?\\DISPLAY#NEW", "\\\\.\\DISPLAY2").map((l) => l.id)).toEqual(["main-and-side"]);
	});
});
