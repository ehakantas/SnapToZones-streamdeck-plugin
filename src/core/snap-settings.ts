import type { Layout, Zone } from "./types";

/** The parts of SnapToZones' settings.json the plugin uses. The plugin never writes this file. */
export interface SnapSettings {
	layouts: Layout[];
	/** Monitor device id → ids of the layouts SnapToZones shows for it. */
	monitorLayouts: Record<string, string[]>;
}

const EPSILON = 1e-9;

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Same rule as SnapToZones.Core.Zone.IsValid. */
export function isValidZone(z: Zone): boolean {
	return (
		isNonEmptyString(z.id) &&
		z.width > 0 &&
		z.height > 0 &&
		z.x >= -EPSILON &&
		z.y >= -EPSILON &&
		z.x + z.width <= 1 + EPSILON &&
		z.y + z.height <= 1 + EPSILON
	);
}

/** Same rule as SnapToZones.Core.Layout.IsValid. */
export function isValidLayout(l: Layout): boolean {
	return (
		isNonEmptyString(l.id) &&
		isNonEmptyString(l.name) &&
		l.zones.length > 0 &&
		l.zones.every(isValidZone) &&
		new Set(l.zones.map((z) => z.id)).size === l.zones.length
	);
}

function readZone(raw: unknown): Zone | null {
	if (typeof raw !== "object" || raw === null) return null;
	const r = raw as Record<string, unknown>;
	if (!isNonEmptyString(r.id) || !isFiniteNumber(r.x) || !isFiniteNumber(r.y) || !isFiniteNumber(r.width) || !isFiniteNumber(r.height)) {
		return null;
	}
	return { id: r.id, x: r.x, y: r.y, width: r.width, height: r.height };
}

function readLayout(raw: unknown): Layout | null {
	if (typeof raw !== "object" || raw === null) return null;
	const r = raw as Record<string, unknown>;
	if (!isNonEmptyString(r.id) || !isNonEmptyString(r.name) || !Array.isArray(r.zones)) return null;
	const zones = r.zones.map(readZone);
	if (zones.some((z) => z === null)) return null;
	const layout: Layout = { id: r.id, name: r.name, zones: zones as Zone[] };
	return isValidLayout(layout) ? layout : null;
}

/**
 * Parses settings.json text. Invalid layouts are dropped, as SnapToZones does. Throws on text that is
 * not a JSON object, so the caller can keep the last good copy (e.g. while the file is being replaced).
 */
export function parseSnapSettings(text: string): SnapSettings {
	const raw = JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		throw new Error("settings.json is not a JSON object");
	}
	const r = raw as Record<string, unknown>;
	const layouts = Array.isArray(r.layouts) ? r.layouts.map(readLayout).filter((l): l is Layout => l !== null) : [];
	const monitorLayouts: Record<string, string[]> = {};
	if (typeof r.monitorLayouts === "object" && r.monitorLayouts !== null) {
		for (const [key, ids] of Object.entries(r.monitorLayouts as Record<string, unknown>)) {
			if (Array.isArray(ids)) monitorLayouts[key] = ids.filter(isNonEmptyString);
		}
	}
	return { layouts, monitorLayouts };
}

/**
 * The layouts a monitor shows. Same rule as SnapToZones.Core.AppSettings.ResolveLayouts: a monitor that was
 * never configured shows the first layout; a configured one shows exactly its list (which may be empty).
 * SnapToZones also accepts an entry keyed by the old GDI name (\\.\DISPLAYn), so that is tried second.
 */
export function resolveLayouts(settings: SnapSettings, deviceId: string, gdiName?: string): Layout[] {
	const ids = settings.monitorLayouts[deviceId] ?? (gdiName ? settings.monitorLayouts[gdiName] : undefined);
	if (!ids) return settings.layouts.length ? [settings.layouts[0]] : [];
	const result: Layout[] = [];
	for (const id of ids) {
		const layout = settings.layouts.find((l) => l.id === id);
		if (layout && !result.includes(layout)) result.push(layout);
	}
	return result;
}

export function findLayout(settings: SnapSettings, layoutId: string | undefined): Layout | undefined {
	return layoutId ? settings.layouts.find((l) => l.id === layoutId) : undefined;
}
