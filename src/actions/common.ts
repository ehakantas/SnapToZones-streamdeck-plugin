import streamDeck, { type Action } from "@elgato/streamdeck";
import type { JsonObject, JsonValue } from "@elgato/utils";
import type { Layout, Zone } from "../core/types";
import { snapService, type SnapFailure } from "../snap-service";

/** Text shown in the log for each failure, to make bug reports easier. */
const FAILURE_TEXT: Record<SnapFailure, string> = {
	"no-window": "no suitable window (desktop or Stream Deck focused?)",
	"app-not-running": "the chosen app has no open window",
	"no-settings": "SnapToZones settings.json not found",
	"no-monitor": "the chosen monitor is not connected",
	"no-layout": "the chosen layout no longer exists in SnapToZones",
	"no-zone": "the chosen zone no longer exists in the layout",
	refused: "Windows refused to move the window (e.g. it runs as administrator)",
};

export function logFailure(what: string, reason: SnapFailure): void {
	streamDeck.logger.warn(`${what}: ${FAILURE_TEXT[reason]}`);
}

/** Label for a zone: its id when it is a readable name ("main", "side-top"), else "2/5". */
export function zoneLabel(layout: Layout, zone: Zone): string {
	const i = layout.zones.indexOf(zone);
	return /^zone-\d+$/i.test(zone.id) ? `${i + 1}/${layout.zones.length}` : zone.id;
}

/**
 * Answers the property inspector. It asks for {request: "data"} when it opens and when the user presses
 * "refresh"; the reply lists monitors, layouts and running apps.
 */
export async function answerPropertyInspector(payload: JsonValue): Promise<void> {
	if (typeof payload !== "object" || payload === null || Array.isArray(payload) || payload.request !== "data") return;
	const monitors = snapService.monitors();
	const data = {
		type: "data",
		settingsFile: snapService.source.status,
		monitors: monitors.map((m) => ({
			id: m.deviceId,
			number: m.number,
			primary: m.isPrimary,
			width: m.bounds.width,
			height: m.bounds.height,
			layoutIds: snapService.layoutsFor(m).map((l) => l.id),
		})),
		layouts: snapService.settings.layouts,
		apps: safeRunningApps(),
	};
	await streamDeck.ui.sendToPropertyInspector(data as unknown as JsonValue);
}

function safeRunningApps() {
	try {
		return snapService.runningApps();
	} catch (e) {
		streamDeck.logger.error(`Listing running apps failed: ${(e as Error).message}`);
		return [];
	}
}

/** Re-renders every visible instance of an action when SnapToZones' settings change. */
export function rerenderOnSettingsChange<T extends JsonObject>(actions: () => Iterable<Action<T>>, render: (a: Action<T>, s: T) => Promise<void>): void {
	snapService.source.onChange(() => {
		for (const a of actions()) {
			a.getSettings()
				.then((s) => render(a, s))
				.catch(() => undefined);
		}
	});
}
