import streamDeck, { action, type Action, type DidReceiveSettingsEvent, type KeyDownEvent, SingletonAction, type WillAppearEvent, type WillDisappearEvent } from "@elgato/streamdeck";
import { cycleList, cycleTarget, type DisplayMode, isDisplayMode, MODE_LABELS, toggleTarget, togglePair } from "../core/display-mode";
import { keySvg, svgUri } from "../render/images";
import { getDisplayMode, setDisplayMode } from "../win/display";

export type DisplayModeSettings = { mode?: DisplayMode; label?: string };
export type DisplayToggleSettings = { modeA?: DisplayMode; modeB?: DisplayMode; label?: string };
export type DisplayCycleSettings = { modes?: DisplayMode[]; label?: string };

/** How often the keys re-read the projection mode, so they follow changes made with Win+P too. */
const POLL_MS = 2000;
/** Windows needs a moment to switch; re-read after this long. */
const SETTLE_MS = 1500;

let current: DisplayMode | null = null;
let timer: NodeJS.Timeout | undefined;
let visible = 0;

function readMode(): DisplayMode | null {
	try {
		return getDisplayMode();
	} catch (e) {
		streamDeck.logger.error(`Reading display mode failed: ${(e as Error).message}`);
		return null;
	}
}

async function refreshAll(): Promise<void> {
	const mode = readMode();
	if (mode === current) return;
	current = mode;
	await Promise.all([displayModeAction.renderAll(), displayToggleAction.renderAll(), displayCycleAction.renderAll()]);
}

function startPolling(): void {
	visible++;
	if (!timer) {
		current = readMode();
		timer = setInterval(() => void refreshAll(), POLL_MS);
	}
}

function stopPolling(): void {
	visible = Math.max(0, visible - 1);
	if (visible === 0 && timer) {
		clearInterval(timer);
		timer = undefined;
	}
}

async function apply(a: Action<DisplayModeSettings> | Action<DisplayToggleSettings> | Action<DisplayCycleSettings>, mode: DisplayMode): Promise<void> {
	if (!a.isKey()) return;
	const rc = setDisplayMode(mode);
	if (rc !== 0) {
		streamDeck.logger.warn(`Display mode ${mode}: SetDisplayConfig failed with error ${rc}`);
		await a.showAlert();
		return;
	}
	setTimeout(() => {
		void (async () => {
			await refreshAll();
			if (current !== mode) {
				streamDeck.logger.warn(`Display mode ${mode}: Windows reports ${current ?? "unknown"} after switching`);
				if (a.isKey()) await a.showAlert();
			}
		})();
	}, SETTLE_MS);
}

/** Base for the two keys: tracks visibility for polling and re-renders every visible key. */
abstract class DisplayKey<T extends DisplayModeSettings | DisplayToggleSettings | DisplayCycleSettings> extends SingletonAction<T> {
	protected abstract render(a: Action<T>, s: T): Promise<void>;

	async renderAll(): Promise<void> {
		for (const a of this.actions) {
			const s = await a.getSettings().catch(() => null);
			if (s) await this.render(a as Action<T>, s as T);
		}
	}

	override onWillAppear(ev: WillAppearEvent<T>): Promise<void> {
		startPolling();
		return this.render(ev.action as Action<T>, ev.payload.settings);
	}

	override onWillDisappear(_ev: WillDisappearEvent<T>): void {
		stopPolling();
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<T>): Promise<void> {
		return this.render(ev.action as Action<T>, ev.payload.settings);
	}
}

/** A key that sets one projection mode. A green dot shows when that mode is on. */
@action({ UUID: "com.ehakantas.snaptozones.displaymode" })
export class DisplayModeAction extends DisplayKey<DisplayModeSettings> {
	protected async render(a: Action<DisplayModeSettings>, s: DisplayModeSettings): Promise<void> {
		if (!a.isKey()) return;
		const mode = isDisplayMode(s.mode) ? s.mode : "extend";
		await a.setImage(svgUri(keySvg({ badge: "", label: s.label || MODE_LABELS[mode], selected: -1, display: mode, active: current === mode })));
	}

	override async onKeyDown(ev: KeyDownEvent<DisplayModeSettings>): Promise<void> {
		await apply(ev.action, isDisplayMode(ev.payload.settings.mode) ? ev.payload.settings.mode : "extend");
	}
}

/** A key that switches between two projection modes. It shows the current mode and, below, the one it goes to. */
@action({ UUID: "com.ehakantas.snaptozones.displaytoggle" })
export class DisplayToggleAction extends DisplayKey<DisplayToggleSettings> {
	protected async render(a: Action<DisplayToggleSettings>, s: DisplayToggleSettings): Promise<void> {
		if (!a.isKey()) return;
		const pair = togglePair(s.modeA, s.modeB);
		const next = toggleTarget(current, pair);
		const shown = current ?? (next === pair[0] ? pair[1] : pair[0]);
		await a.setImage(svgUri(keySvg({ badge: "", badgeIcon: "swap", label: s.label || MODE_LABELS[shown], sub: `→ ${MODE_LABELS[next]}`, selected: -1, display: shown })));
	}

	override async onKeyDown(ev: KeyDownEvent<DisplayToggleSettings>): Promise<void> {
		const s = ev.payload.settings;
		await apply(ev.action, toggleTarget(readMode(), togglePair(s.modeA, s.modeB)));
	}
}

/** A key that steps through the ticked projection modes, one per press. */
@action({ UUID: "com.ehakantas.snaptozones.displaycycle" })
export class DisplayCycleAction extends DisplayKey<DisplayCycleSettings> {
	protected async render(a: Action<DisplayCycleSettings>, s: DisplayCycleSettings): Promise<void> {
		if (!a.isKey()) return;
		const list = cycleList(s.modes);
		const shown = current ?? list[0] ?? "extend";
		const next = list.length >= 2 ? cycleTarget(current, list) : null;
		await a.setImage(svgUri(keySvg({ badge: "", badgeIcon: "cycle", label: s.label || MODE_LABELS[shown], sub: next ? `→ ${MODE_LABELS[next]}` : "Tick 2+ modes", selected: -1, display: shown })));
	}

	override async onKeyDown(ev: KeyDownEvent<DisplayCycleSettings>): Promise<void> {
		const list = cycleList(ev.payload.settings.modes);
		const next = list.length >= 2 ? cycleTarget(readMode(), list) : null;
		if (!next) {
			streamDeck.logger.warn("Display mode cycle: fewer than two modes ticked");
			if (ev.action.isKey()) await ev.action.showAlert();
			return;
		}
		await apply(ev.action, next);
	}
}

export const displayModeAction = new DisplayModeAction();
export const displayToggleAction = new DisplayToggleAction();
export const displayCycleAction = new DisplayCycleAction();
