import { action, type Action, type DidReceiveSettingsEvent, type KeyDownEvent, type SendToPluginEvent, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { findLayout } from "../core/snap-settings";
import type { TargetSettings } from "../core/target";
import { keySvg, svgUri } from "../render/images";
import { CURRENT_MONITOR, MAXIMIZE, snapService, type PlacementSettings } from "../snap-service";
import { answerPropertyInspector, logFailure, rerenderOnSettingsChange, zoneLabel } from "./common";

export type SnapKeySettings = TargetSettings & PlacementSettings & { label?: string };

/** A key that moves a window (the active one, or one of a chosen app) into a SnapToZones zone. */
@action({ UUID: "com.ehakantas.snaptozones.snap" })
export class SnapToZoneAction extends SingletonAction<SnapKeySettings> {
	constructor() {
		super();
		rerenderOnSettingsChange(() => this.actions, (a, s) => render(a, s));
	}

	override onWillAppear(ev: WillAppearEvent<SnapKeySettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<SnapKeySettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onSendToPlugin(ev: SendToPluginEvent<JsonValue, SnapKeySettings>): Promise<void> {
		return answerPropertyInspector(ev.payload);
	}

	override async onKeyDown(ev: KeyDownEvent<SnapKeySettings>): Promise<void> {
		const s = ev.payload.settings;
		if (!ev.action.isKey()) return;
		let w = snapService.findTarget(s, ev.action.id);
		if (!w && s.target === "app" && s.app && s.whenClosed === "launch" && snapService.launch(s.app)) {
			w = await snapService.waitForApp(s, ev.action.id);
		}
		if (!w) {
			logFailure("Snap", s.target === "app" ? "app-not-running" : "no-window");
			await ev.action.showAlert();
			return;
		}
		const activate = s.target === "app" && s.bringToFront !== false;
		const result = await snapService.snap(w.hwnd, s, activate);
		if (result.ok) {
			await ev.action.showOk();
		} else {
			logFailure("Snap", result.reason);
			await ev.action.showAlert();
		}
	}
}

async function render(a: Action<SnapKeySettings>, s: SnapKeySettings): Promise<void> {
	if (!a.isKey()) return;
	const monitors = snapService.monitors();
	const monitor = !s.monitor || s.monitor === CURRENT_MONITOR ? undefined : monitors.find((m) => m.deviceId === s.monitor);
	const badge = !s.monitor || s.monitor === CURRENT_MONITOR ? "A" : monitor ? String(monitor.number) : "?";
	const app = s.target === "app" ? s.app?.displayName : undefined;
	if (s.zoneId === MAXIMIZE) {
		await a.setImage(svgUri(keySvg({ badge, label: s.label || "Maximize", selected: -1, icon: "max", app })));
		return;
	}
	const layout = findLayout(snapService.settings, s.layoutId);
	const zone = layout?.zones.find((z) => z.id === s.zoneId);
	const missing = !layout || !zone || (!!s.monitor && s.monitor !== CURRENT_MONITOR && !monitor);
	const label = s.label || (layout && zone ? zoneLabel(layout, zone) : s.layoutId ? "Missing" : "Set up");
	await a.setImage(svgUri(keySvg({ badge, label, layout, selected: layout && zone ? layout.zones.indexOf(zone) : -1, app, missing })));
}
