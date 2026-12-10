import { describe, expect, it } from "vitest";
import { cycleList, cycleTarget, modeFromTopology, togglePair, toggleTarget } from "../src/core/display-mode";

describe("display mode", () => {
	it("maps topology ids", () => {
		expect(modeFromTopology(1)).toBe("internal");
		expect(modeFromTopology(2)).toBe("clone");
		expect(modeFromTopology(4)).toBe("extend");
		expect(modeFromTopology(8)).toBe("external");
		expect(modeFromTopology(0)).toBeNull();
	});

	it("defaults the toggle pair to Extend and Duplicate", () => {
		expect(togglePair(undefined, "nonsense")).toEqual(["extend", "clone"]);
		expect(togglePair("internal", "external")).toEqual(["internal", "external"]);
	});

	it("toggles between the pair, and goes to the first mode from any other", () => {
		const pair = togglePair("extend", "clone");
		expect(toggleTarget("extend", pair)).toBe("clone");
		expect(toggleTarget("clone", pair)).toBe("extend");
		expect(toggleTarget("internal", pair)).toBe("extend");
		expect(toggleTarget(null, pair)).toBe("extend");
	});
});

describe("display mode cycle", () => {
	it("keeps ticked modes in Win+P order and defaults to Duplicate and Extend", () => {
		expect(cycleList(["external", "internal", "extend"])).toEqual(["internal", "extend", "external"]);
		expect(cycleList(undefined)).toEqual(["clone", "extend"]);
	});

	it("steps through the ticked modes and wraps around", () => {
		const list = cycleList(["internal", "clone", "extend"]);
		expect(cycleTarget("internal", list)).toBe("clone");
		expect(cycleTarget("clone", list)).toBe("extend");
		expect(cycleTarget("extend", list)).toBe("internal");
	});

	it("goes to the next ticked mode after an unticked current mode", () => {
		const list = cycleList(["internal", "extend"]);
		expect(cycleTarget("clone", list)).toBe("extend");
		expect(cycleTarget("external", list)).toBe("internal");
		expect(cycleTarget(null, list)).toBe("internal");
		expect(cycleTarget("extend", [])).toBeNull();
	});
});
