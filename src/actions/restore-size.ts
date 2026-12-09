import { action, type Action, type DidReceiveSettingsEvent, type KeyDownEvent, type SendToPluginEvent, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import type { TargetSettings } from "../core/target";
import { keySvg, svgUri } from "../render/images";
import { snapService } from "../snap-service";
import { answerPropertyInspector, logFailure } from "./common";

export type RestoreSettings = TargetSettings & { label?: string };

/** A key that gives a window back the size and place it had before the plugin snapped it. */
@action({ UUID: "com.ehakantas.snaptozones.restore" })
export class RestoreSizeAction extends SingletonAction<RestoreSettings> {
	override onWillAppear(ev: WillAppearEvent<RestoreSettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<RestoreSettings>): Promise<void> {
		return render(ev.action, ev.payload.settings);
	}

	override onSendToPlugin(ev: SendToPluginEvent<JsonValue, RestoreSettings>): Promise<void> {
		return answerPropertyInspector(ev.payload);
	}

	override async onKeyDown(ev: KeyDownEvent<RestoreSettings>): Promise<void> {
		if (!ev.action.isKey()) return;
		const s = ev.payload.settings;
		const w = snapService.findTarget(s, ev.action.id);
		const result = w ? snapService.restore(w.hwnd, s.target === "app" && s.bringToFront !== false) : null;
		if (result?.ok) await ev.action.showOk();
		else {
			// "no-zone" here means the plugin never snapped this window, so there is nothing to restore.
			logFailure("Restore", result ? result.reason : s.target === "app" ? "app-not-running" : "no-window");
			await ev.action.showAlert();
		}
	}
}

async function render(a: Action<RestoreSettings>, s: RestoreSettings): Promise<void> {
	if (!a.isKey()) return;
	await a.setImage(svgUri(keySvg({ badge: "A", label: s.label || "Önceki boyut", selected: -1, icon: "restore", app: s.target === "app" ? s.app?.displayName : undefined })));
}
