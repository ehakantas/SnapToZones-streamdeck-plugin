import { spawn } from "node:child_process";
import fs from "node:fs";
import { identityFromProcess, identityKey, type AppIdentity } from "./core/app-identity";
import { currentZoneIndex, monitorIndexFor, zoneToPixels } from "./core/geometry";
import { findLayout, resolveLayouts } from "./core/snap-settings";
import { nextInCycle, rankCandidates, type TargetSettings } from "./core/target";
import type { Layout, MonitorInfo, PixelRect } from "./core/types";
import { SettingsSource } from "./settings-source";
import { getMonitors } from "./win/monitors";
import { maximizeOn, moveTo, restoreFrame } from "./win/mover";
import { getActiveAppWindow, listAppWindows, windowFrame, type AppWindow } from "./win/windows";

export const MAXIMIZE = "__max__";
export const CURRENT_MONITOR = "current";

/** Where to put the window. */
export type PlacementSettings = {
	/** Monitor device id, or "current" for the monitor the window is on. */
	monitor?: string;
	layoutId?: string;
	/** Zone id, or "__max__" to maximize on the monitor. */
	zoneId?: string;
};

export type SnapResult = { ok: true; hwnd: number } | { ok: false; reason: SnapFailure };
export type SnapFailure = "no-window" | "app-not-running" | "no-settings" | "no-monitor" | "no-layout" | "no-zone" | "refused";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Size each window had before the plugin first snapped it, for the "previous size" action. */
type HistoryEntry = { original: PixelRect; snapped: PixelRect };

export class SnapService {
	readonly source = new SettingsSource();
	readonly #history = new Map<number, HistoryEntry>();
	readonly #lastCycle = new Map<string, number>();

	start(): void {
		this.source.start();
	}

	get settings() {
		return this.source.settings;
	}

	monitors(): MonitorInfo[] {
		return getMonitors();
	}

	/** The running apps, one entry per application, for the settings UI. */
	runningApps(): { key: string; identity: AppIdentity; title: string }[] {
		const seen = new Map<string, { key: string; identity: AppIdentity; title: string }>();
		for (const w of listAppWindows()) {
			if (!w.process) continue;
			const identity = identityFromProcess(w.process, appName(w));
			const key = identityKey(identity);
			if (!seen.has(key)) seen.set(key, { key, identity, title: w.title });
		}
		return [...seen.values()].sort((a, b) => a.identity.displayName.localeCompare(b.identity.displayName, "tr"));
	}

	/** Finds the window an action should work on. `cycleKey` identifies the action instance for "cycle". */
	findTarget(t: TargetSettings, cycleKey: string): AppWindow | null {
		if (t.target !== "app" || !t.app) return getActiveAppWindow();
		const ranked = rankCandidates(t.app, listAppWindows());
		if (!ranked.length) return null;
		if (t.multi === "cycle") {
			const next = nextInCycle(ranked, this.#lastCycle.get(cycleKey));
			if (next) this.#lastCycle.set(cycleKey, next.hwnd);
			return next ?? null;
		}
		return ranked[0];
	}

	/** Starts the saved app when it is not running. Returns false when the plugin does not know how. */
	launch(app: AppIdentity): boolean {
		try {
			if (app.aumid) {
				spawn("explorer.exe", [`shell:AppsFolder\\${app.aumid}`], { detached: true, stdio: "ignore" }).unref();
				return true;
			}
			if (app.exePath && fs.existsSync(app.exePath)) {
				spawn(app.exePath, [], { detached: true, stdio: "ignore" }).unref();
				return true;
			}
		} catch {
			// Fall through.
		}
		return false;
	}

	/** Waits up to `timeoutMs` for a window of the app to appear (after `launch`). */
	async waitForApp(t: TargetSettings, cycleKey: string, timeoutMs = 20000): Promise<AppWindow | null> {
		const end = Date.now() + timeoutMs;
		while (Date.now() < end) {
			await sleep(500);
			const w = this.findTarget(t, cycleKey);
			if (w) {
				await sleep(700); // let the new window finish its own initial placement
				return w;
			}
		}
		return null;
	}

	/** Resolves the monitor for a placement: a saved device id, or the one the window is on. */
	monitorFor(placement: PlacementSettings, hwnd: number | null, monitors = this.monitors()): MonitorInfo | undefined {
		if (!placement.monitor || placement.monitor === CURRENT_MONITOR) {
			const frame = hwnd !== null ? windowFrame(hwnd) : null;
			const i = frame ? monitorIndexFor(frame, monitors) : -1;
			return monitors[i] ?? monitors.find((m) => m.isPrimary) ?? monitors[0];
		}
		return monitors.find((m) => m.deviceId === placement.monitor);
	}

	/** Moves a window to a zone (or maximizes it). */
	async snap(hwnd: number, placement: PlacementSettings, activate: boolean): Promise<SnapResult> {
		if (!this.source.status.path) return { ok: false, reason: "no-settings" };
		const monitor = this.monitorFor(placement, hwnd);
		if (!monitor) return { ok: false, reason: "no-monitor" };
		if (placement.zoneId === MAXIMIZE) {
			return (await maximizeOn(hwnd, monitor.workArea, activate)) ? { ok: true, hwnd } : { ok: false, reason: "refused" };
		}
		const layout = findLayout(this.settings, placement.layoutId);
		if (!layout) return { ok: false, reason: "no-layout" };
		const zone = layout.zones.find((z) => z.id === placement.zoneId);
		if (!zone) return { ok: false, reason: "no-zone" };
		return this.moveToRect(hwnd, zoneToPixels(zone, monitor.workArea), activate);
	}

	moveToRect(hwnd: number, target: PixelRect, activate: boolean): SnapResult {
		const before = moveTo(hwnd, target, activate);
		if (!before) return { ok: false, reason: "refused" };
		const after = windowFrame(hwnd) ?? target;
		const previous = this.#history.get(hwnd);
		// Snapping an already snapped window again keeps the size from before the first snap.
		const stillSnapped = previous && sameRect(previous.snapped, before);
		this.#history.set(hwnd, { original: stillSnapped ? previous.original : before, snapped: after });
		return { ok: true, hwnd };
	}

	/** Puts the window back to its size and place before the plugin snapped it. */
	restore(hwnd: number, activate: boolean): SnapResult {
		const entry = this.#history.get(hwnd);
		if (!entry) return { ok: false, reason: "no-zone" };
		if (!restoreFrame(hwnd, entry.original, activate)) return { ok: false, reason: "refused" };
		this.#history.delete(hwnd);
		return { ok: true, hwnd };
	}

	/** The window's monitor, that monitor's first SnapToZones layout (or the given one) and its current zone. */
	whereIs(hwnd: number, layoutId?: string): { monitor: MonitorInfo; layout: Layout | undefined; zoneIndex: number } | null {
		const monitors = this.monitors();
		const frame = windowFrame(hwnd);
		if (!frame) return null;
		const monitor = monitors[monitorIndexFor(frame, monitors)];
		if (!monitor) return null;
		const layout = findLayout(this.settings, layoutId) ?? resolveLayouts(this.settings, monitor.deviceId, monitor.gdiName)[0];
		const zoneIndex = layout ? currentZoneIndex(frame, layout, monitor.workArea) : -1;
		return { monitor, layout, zoneIndex };
	}

	layoutsFor(monitor: MonitorInfo): Layout[] {
		return resolveLayouts(this.settings, monitor.deviceId, monitor.gdiName);
	}
}

function sameRect(a: PixelRect, b: PixelRect, tolerance = 2): boolean {
	return (
		Math.abs(a.left - b.left) <= tolerance &&
		Math.abs(a.top - b.top) <= tolerance &&
		Math.abs(a.width - b.width) <= tolerance &&
		Math.abs(a.height - b.height) <= tolerance
	);
}

/** A readable app name without version: package name for Store apps, exe name otherwise. */
function appName(w: AppWindow): string {
	const p = w.process!;
	if (p.packageFamily) {
		// "5319275A.WhatsAppDesktop_cv1g1gvanyjgm" → "WhatsAppDesktop"
		const name = p.packageFamily.split("_")[0];
		const short = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : name;
		return short || name;
	}
	const file = p.exePath.split("\\").pop() ?? p.exePath;
	return file.replace(/\.exe$/i, "");
}

export const snapService = new SnapService();
