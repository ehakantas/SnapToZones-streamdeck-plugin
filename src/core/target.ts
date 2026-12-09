import { matchScore, type AppIdentity, type ProcessFacts } from "./app-identity";

/** Which window an action works on. Shared by every action's settings. */
export type TargetSettings = {
	/** "active": the foreground window (default). "app": a window of the chosen application. */
	target?: "active" | "app";
	app?: AppIdentity;
	/** With several windows of the app: the most recently used one, or the next one on each press. */
	multi?: "recent" | "cycle";
	/** When the app has no window: show an alert, or start it and snap its window once it appears. */
	whenClosed?: "alert" | "launch";
	/** Bring the window to the front after moving it (app target only; default true). */
	bringToFront?: boolean;
};

export type Candidate = { hwnd: number; zIndex: number; process: ProcessFacts | null };

/**
 * Windows of the saved app, best match first, then most recently active first.
 * A package-family match always beats an exe-name match, which beats a version-stripped match.
 */
export function rankCandidates<T extends Candidate>(app: AppIdentity, windows: readonly T[]): T[] {
	return windows
		.map((w) => ({ w, score: w.process ? matchScore(app, w.process) : 0 }))
		.filter((x) => x.score > 0)
		.sort((a, b) => b.score - a.score || a.w.zIndex - b.w.zIndex)
		.map((x) => x.w);
}

/**
 * For "cycle": the window after the one used last time, in a stable order (by handle) so repeated presses
 * walk through all windows of the app.
 */
export function nextInCycle<T extends Candidate>(ranked: readonly T[], lastHwnd: number | undefined): T | undefined {
	if (ranked.length === 0) return undefined;
	const ordered = [...ranked].sort((a, b) => a.hwnd - b.hwnd);
	const i = lastHwnd === undefined ? -1 : ordered.findIndex((w) => w.hwnd === lastHwnd);
	return ordered[(i + 1) % ordered.length];
}
