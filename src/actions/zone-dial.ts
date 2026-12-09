import {
	action,
	type Action,
	type DialAction,
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	type SendToPluginEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,

} from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { monitorIndexFor, zoneToPixels } from "../core/geometry";
import { findLayout } from "../core/snap-settings";
import type { TargetSettings } from "../core/target";
import type { Layout, MonitorInfo, PixelRect } from "../core/types";
import { stripMapSvg, svgUri } from "../render/images";
import { CURRENT_MONITOR, MAXIMIZE, snapService, type PlacementSettings } from "../snap-service";
import { windowFrame } from "../win/windows";
import { answerPropertyInspector, logFailure, rerenderOnSettingsChange, zoneLabel } from "./common";

/**
 * mode "zones": rotate to pick a zone of the chosen layout, press or tap to snap there.
 * mode "monitors": rotate to move the window to the next / previous monitor, keeping its zone.
 * zoneId is the zone the dial starts on; longTouch "maximize" maximizes on the dial's monitor.
 */
export type ZoneDialSettings = TargetSettings &
	PlacementSettings & {
		mode?: "zones" | "monitors";
		longTouch?: "maximize" | "none";
		title?: string;
	};

const IDLE_RESET_MS = 5000;

type DialState = { index: number; idle?: NodeJS.Timeout };

@action({ UUID: "com.ehakantas.snaptozones.dial" })
export class ZoneDialAction extends SingletonAction<ZoneDialSettings> {
	readonly #state = new Map<string, DialState>();

	constructor() {
		super();
		rerenderOnSettingsChange(() => this.actions, (a, s) => this.#render(a, s));
	}

	override onWillAppear(ev: WillAppearEvent<ZoneDialSettings>): Promise<void> {
		this.#state.set(ev.action.id, { index: this.#startIndex(ev.payload.settings) });
		return this.#render(ev.action, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent<ZoneDialSettings>): void {
		clearTimeout(this.#state.get(ev.action.id)?.idle);
		this.#state.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<ZoneDialSettings>): Promise<void> {
		this.#state.set(ev.action.id, { index: this.#startIndex(ev.payload.settings) });
		return this.#render(ev.action, ev.payload.settings);
	}

	override onSendToPlugin(ev: SendToPluginEvent<JsonValue, ZoneDialSettings>): Promise<void> {
		return answerPropertyInspector(ev.payload);
	}

	override async onDialRotate(ev: DialRotateEvent<ZoneDialSettings>): Promise<void> {
		const s = ev.payload.settings;
		if (s.mode === "monitors") {
			await this.#moveAcrossMonitors(ev.action, s, ev.payload.ticks);
			return;
		}
		const layout = findLayout(snapService.settings, s.layoutId);
		if (!layout) return;
		const st = this.#get(ev.action.id, s);
		const n = layout.zones.length;
		st.index = (((st.index + ev.payload.ticks) % n) + n) % n;
		this.#armIdleReset(ev.action, s, st);
		await this.#render(ev.action, s);
	}

	override async onDialDown(ev: DialDownEvent<ZoneDialSettings>): Promise<void> {
		if (ev.payload.settings.mode === "monitors") return;
		await this.#snapSelected(ev.action, ev.payload.settings, false);
	}

	override async onTouchTap(ev: TouchTapEvent<ZoneDialSettings>): Promise<void> {
		const s = ev.payload.settings;
		if (s.mode === "monitors") return;
		const maximize = ev.payload.hold && (s.longTouch ?? "maximize") === "maximize";
		await this.#snapSelected(ev.action, s, maximize);
	}

	#get(id: string, s: ZoneDialSettings): DialState {
		let st = this.#state.get(id);
		if (!st) {
			st = { index: this.#startIndex(s) };
			this.#state.set(id, st);
		}
		return st;
	}

	#startIndex(s: ZoneDialSettings): number {
		const layout = findLayout(snapService.settings, s.layoutId);
		const i = layout ? layout.zones.findIndex((z) => z.id === s.zoneId) : -1;
		return Math.max(0, i);
	}

	/** After a few seconds without input, the selection follows the window's current zone again (if it is in one). */
	#armIdleReset(a: DialAction<ZoneDialSettings>, s: ZoneDialSettings, st: DialState): void {
		clearTimeout(st.idle);
		st.idle = setTimeout(() => {
			try {
				const w = snapService.findTarget({ ...s, multi: "recent" }, a.id);
				if (!w) return;
				const where = snapService.whereIs(w.hwnd, s.layoutId);
				const onDialMonitor = !s.monitor || s.monitor === CURRENT_MONITOR || where?.monitor.deviceId === s.monitor;
				if (where && onDialMonitor && where.zoneIndex >= 0) {
					st.index = where.zoneIndex;
					void this.#render(a, s);
				}
			} catch {
				// Purely cosmetic; ignore.
			}
		}, IDLE_RESET_MS);
	}

	async #snapSelected(a: DialAction<ZoneDialSettings>, s: ZoneDialSettings, maximize: boolean): Promise<void> {
		const layout = findLayout(snapService.settings, s.layoutId);
		let w = snapService.findTarget(s, a.id);
		if (!w && s.target === "app" && s.app && s.whenClosed === "launch" && snapService.launch(s.app)) {
			w = await snapService.waitForApp(s, a.id);
		}
		if (!w) {
			logFailure("Dial snap", s.target === "app" ? "app-not-running" : "no-window");
			await a.showAlert();
			return;
		}
		const st = this.#get(a.id, s);
		const zoneId = maximize ? MAXIMIZE : layout?.zones[st.index]?.id;
		const result = await snapService.snap(w.hwnd, { monitor: s.monitor, layoutId: s.layoutId, zoneId }, s.target === "app" && s.bringToFront !== false);
		if (!result.ok) {
			logFailure("Dial snap", result.reason);
			await a.showAlert();
		}
	}

	async #moveAcrossMonitors(a: DialAction<ZoneDialSettings>, s: ZoneDialSettings, ticks: number): Promise<void> {
		const w = snapService.findTarget(s, a.id);
		if (!w) {
			await a.showAlert();
			return;
		}
		const monitors = snapService.monitors();
		const frame = windowFrame(w.hwnd);
		if (!frame || monitors.length < 2) {
			await a.showAlert();
			return;
		}
		const from = Math.max(0, monitorIndexFor(frame, monitors));
		const to = monitors[(((from + ticks) % monitors.length) + monitors.length) % monitors.length];
		const where = snapService.whereIs(w.hwnd);
		const targetLayout = snapService.layoutsFor(to)[0];
		let rect: PixelRect;
		if (where && where.zoneIndex >= 0 && targetLayout) {
			// Same zone position on the other monitor (clamped when its layout has fewer zones).
			rect = zoneToPixels(targetLayout.zones[Math.min(where.zoneIndex, targetLayout.zones.length - 1)], to.workArea);
		} else {
			rect = scaleInto(frame, monitors[from].workArea, to.workArea);
		}
		const result = snapService.moveToRect(w.hwnd, rect, s.target === "app" && s.bringToFront !== false);
		if (!result.ok) {
			logFailure("Dial monitor move", result.reason);
			await a.showAlert();
		}
		await this.#renderMonitors(a, s, to, targetLayout);
	}

	async #render(a: Action<ZoneDialSettings>, s: ZoneDialSettings): Promise<void> {
		if (!a.isDial()) return;
		if (s.mode === "monitors") {
			await this.#renderMonitors(a, s);
			return;
		}
		const monitors = snapService.monitors();
		const monitor = !s.monitor || s.monitor === CURRENT_MONITOR ? undefined : monitors.find((m) => m.deviceId === s.monitor);
		const title = s.title || (!s.monitor || s.monitor === CURRENT_MONITOR ? "Aktif monitör" : monitor ? `Monitör ${monitor.number}` : "Monitör yok");
		const layout = findLayout(snapService.settings, s.layoutId);
		if (!layout) {
			await a.setFeedback({ title, pos: "", map: svgUri(stripMapSvg(undefined, -1, true)), zone: s.layoutId ? "Layout yok" : "Ayarla" });
			return;
		}
		const st = this.#get(a.id, s);
		const index = Math.min(st.index, layout.zones.length - 1);
		await a.setFeedback({
			title,
			pos: `${index + 1}/${layout.zones.length}`,
			map: svgUri(stripMapSvg(layout, index, !!s.monitor && s.monitor !== CURRENT_MONITOR && !monitor)),
			zone: zoneLabel(layout, layout.zones[index]),
		});
	}

	async #renderMonitors(a: Action<ZoneDialSettings>, s: ZoneDialSettings, current?: MonitorInfo, layout?: Layout): Promise<void> {
		if (!a.isDial()) return;
		const count = snapService.monitors().length;
		await a.setFeedback({
			title: s.title || "Monitör değiştir",
			pos: current ? `${current.number}/${count}` : `${count} monitör`,
			map: svgUri(stripMapSvg(layout, -1, !layout)),
			zone: current ? `Monitör ${current.number}` : "Çevir",
		});
	}
}

/** Keeps the window's relative position and size when moving it to another monitor. */
function scaleInto(frame: PixelRect, from: PixelRect, to: PixelRect): PixelRect {
	const fx = (frame.left - from.left) / from.width;
	const fy = (frame.top - from.top) / from.height;
	const width = Math.min(to.width, Math.round((frame.width / from.width) * to.width));
	const height = Math.min(to.height, Math.round((frame.height / from.height) * to.height));
	return {
		left: Math.min(to.left + to.width - width, Math.max(to.left, to.left + Math.round(fx * to.width))),
		top: Math.min(to.top + to.height - height, Math.max(to.top, to.top + Math.round(fy * to.height))),
		width,
		height,
	};
}
