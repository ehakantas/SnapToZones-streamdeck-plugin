import { describe, expect, it } from "vitest";
import { currentZoneIndex, monitorIndexFor, toWindowRect, zoneToPixels } from "../src/core/geometry";
import type { Layout } from "../src/core/types";

const work = { left: 0, top: 0, width: 1920, height: 1040 };

describe("zoneToPixels", () => {
	it("maps fractions onto the work area", () => {
		expect(zoneToPixels({ id: "l", x: 0, y: 0, width: 0.5, height: 1 }, work)).toEqual({ left: 0, top: 0, width: 960, height: 1040 });
	});

	it("keeps shared edges shared (no gaps or overlaps)", () => {
		const a = zoneToPixels({ id: "a", x: 0, y: 0, width: 1 / 3, height: 1 }, work);
		const b = zoneToPixels({ id: "b", x: 1 / 3, y: 0, width: 1 / 3, height: 1 }, work);
		expect(a.left + a.width).toBe(b.left);
	});

	it("honours a work area that does not start at 0 (second monitor, taskbar on top)", () => {
		const second = { left: 1920, top: 40, width: 2560, height: 1400 };
		expect(zoneToPixels({ id: "r", x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, second)).toEqual({ left: 3200, top: 740, width: 1280, height: 700 });
	});

	it("rounds halves away from zero like .NET", () => {
		// 0.5 * 1001 = 500.5 → 501
		expect(zoneToPixels({ id: "h", x: 0.5, y: 0, width: 0.5, height: 1 }, { left: 0, top: 0, width: 1001, height: 10 }).left).toBe(501);
	});
});

describe("toWindowRect", () => {
	it("adds the invisible border back around the visible target", () => {
		const outer = { left: 93, top: 100, width: 814, height: 607 };
		const visible = { left: 100, top: 100, width: 800, height: 600 };
		expect(toWindowRect({ left: 0, top: 0, width: 960, height: 1040 }, outer, visible)).toEqual({ left: -7, top: 0, width: 974, height: 1047 });
	});
});

describe("currentZoneIndex / monitorIndexFor", () => {
	const layout: Layout = {
		id: "x",
		name: "x",
		zones: [
			{ id: "l", x: 0, y: 0, width: 0.5, height: 1 },
			{ id: "r", x: 0.5, y: 0, width: 0.5, height: 1 },
		],
	};
	it("finds the zone a snapped window sits in", () => {
		expect(currentZoneIndex({ left: 962, top: 2, width: 955, height: 1036 }, layout, work)).toBe(1);
	});
	it("returns -1 for a free-floating window", () => {
		expect(currentZoneIndex({ left: 700, top: 300, width: 500, height: 400 }, layout, work)).toBe(-1);
	});
	it("picks the monitor holding most of the window", () => {
		const monitors = [{ bounds: { left: 0, top: 0, width: 1920, height: 1080 } }, { bounds: { left: 1920, top: 0, width: 1920, height: 1080 } }];
		expect(monitorIndexFor({ left: 1800, top: 100, width: 800, height: 600 }, monitors)).toBe(1);
		expect(monitorIndexFor({ left: -5000, top: 0, width: 10, height: 10 }, monitors)).toBe(-1);
	});
});
