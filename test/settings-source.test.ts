import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { candidatePaths, locateSettingsFile } from "../src/settings-source";

const dirs: string[] = [];
afterEach(() => {
	for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tempEnv() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "stz-"));
	dirs.push(root);
	const env = { APPDATA: path.join(root, "Roaming"), LOCALAPPDATA: path.join(root, "Local") };
	return { root, env };
}

function write(file: string, mtimeSec: number) {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, "{}");
	fs.utimesSync(file, mtimeSec, mtimeSec);
}

describe("locating settings.json", () => {
	it("uses %AppData%\\SnapToZones\\settings.json (where the Store build writes on the tested PC)", () => {
		const { env } = tempEnv();
		const roaming = path.join(env.APPDATA, "SnapToZones", "settings.json");
		write(roaming, 1000);
		expect(locateSettingsFile(env)).toBe(roaming);
	});

	it("also considers the Store package's LocalCache copy and prefers the newer file", () => {
		const { env } = tempEnv();
		const roaming = path.join(env.APPDATA, "SnapToZones", "settings.json");
		const cache = path.join(env.LOCALAPPDATA, "Packages", "ErolHakanTa.SnapToZones_abc123", "LocalCache", "Roaming", "SnapToZones", "settings.json");
		write(roaming, 1000);
		write(cache, 2000);
		expect(candidatePaths(env)).toContain(cache);
		expect(locateSettingsFile(env)).toBe(cache);
	});

	it("returns null when SnapToZones never saved settings", () => {
		const { env } = tempEnv();
		expect(locateSettingsFile(env)).toBeNull();
	});
});
