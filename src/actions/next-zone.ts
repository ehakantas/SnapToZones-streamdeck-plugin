import { action, type Action, type DidReceiveSettingsEvent, type KeyDownEvent, type SendToPluginEvent, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { zoneToPixels } from "../core/geometry";
import type { TargetSettings } from "../core/target";
import { keySvg, svgUri } from "../render/images";
import { snapService } from "../snap-service";
import { answerPropertyInspector, logFailure } from "./common";

/** layoutId: which layout to step through; empty = the first SnapToZones layout of the window's monitor. */
export type NextZoneSettings = TargetSettings & { layoutId?: string; direction?: "next" | "previous"; label?: string };

/** A key that moves the window to the next (or previous) zone of its monitor's layout. */
@action({ UUID: "com.ehakantas.snaptozones.next" })
export class NextZoneAction extends SingletonAction<NextZoneSettings> {
	override onWillAppear(ev: WillAppearEvent<NextZoneSettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<NextZoneSettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onSendToPlugin(ev: SendToPluginEvent<JsonValue, NextZoneSettings>): Promise<void> {
		return answerPropertyInspector(ev.payload);
	}

	override async onKeyDown(ev: KeyDownEvent<NextZoneSettings>): Promise<void> {
		if (!ev.action.isKey()) return;
		const s = ev.payload.settings;
		const w = snapService.findTarget(s, ev.action.id);
		if (!w) {
			logFailure("Next zone", s.target === "app" ? "app-not-running" : "no-window");
			await ev.action.showAlert();
			return;
		}
		const where = snapService.whereIs(w.hwnd, s.layoutId);
		if (!where?.layout) {
			logFailure("Next zone", where ? "no-layout" : "no-monitor");
			await ev.action.showAlert();
			return;
		}
		const n = where.layout.zones.length;
		const step = s.direction === "previous" ? -1 : 1;
		const index = where.zoneIndex < 0 ? (step > 0 ? 0 : n - 1) : (where.zoneIndex + step + n) % n;
		const target = zoneToPixels(where.layout.zones[index], where.monitor.workArea);
		const result = snapService.moveToRect(w.hwnd, target, s.target === "app" && s.bringToFront !== false);
		if (result.ok) await ev.action.showOk();
		else {
			logFailure("Next zone", result.reason);
			await ev.action.showAlert();
		}
	}
}

async function render(a: Action<NextZoneSettings>, s: NextZoneSettings): Promise<void> {
	if (!a.isKey()) return;
	const label = s.label || (s.direction === "previous" ? "Önceki zone" : "Sonraki zone");
	await a.setImage(svgUri(keySvg({ badge: "A", label, selected: -1, icon: "cycle", app: s.target === "app" ? s.app?.displayName : undefined })));
}
