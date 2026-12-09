import { toWindowRect } from "../core/geometry";
import type { PixelRect } from "../core/types";
import { api, bringToFront, consts, getVisibleFrame, getWindowRect, type Rect } from "./win32";

const toPixelRect = (r: Rect): PixelRect => ({ left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Un-minimizes and un-maximizes a window so that it can be positioned. */
function restoreForMove(hwnd: number): void {
	if (api.IsIconic(hwnd) || api.IsZoomed(hwnd)) {
		api.ShowWindow(hwnd, consts.SW_RESTORE);
	}
}

/**
 * Moves a window so that its visible frame covers the target. Returns the visible frame it had before
 * (after restoring), or null when Windows refused (e.g. an elevated window, which a normal process
 * cannot move). Mirrors SnapToZones.App.WindowMover.MoveTo.
 */
export function moveTo(hwnd: number, visibleTarget: PixelRect, activate: boolean): PixelRect | null {
	restoreForMove(hwnd);
	const outer = getWindowRect(hwnd);
	const visible = getVisibleFrame(hwnd);
	if (!outer || !visible) return null;
	const rect = toWindowRect(visibleTarget, toPixelRect(outer), toPixelRect(visible));
	const ok = api.SetWindowPos(hwnd, 0, rect.left, rect.top, rect.width, rect.height, consts.SWP_NOZORDER | consts.SWP_NOACTIVATE);
	if (!ok) return null;
	if (activate) bringToFront(hwnd);
	return toPixelRect(visible);
}

/**
 * Maximizes the window on the monitor with the given work area: first placed inside that monitor so Windows
 * maximizes it there. Mirrors SnapToZones.App.WindowMover.MaximizeOn.
 */
export async function maximizeOn(hwnd: number, workArea: PixelRect, activate: boolean): Promise<boolean> {
	restoreForMove(hwnd);
	const frame = getVisibleFrame(hwnd);
	if (!frame) return false;
	const width = Math.min(frame.right - frame.left, Math.max(200, workArea.width - 80));
	const height = Math.min(frame.bottom - frame.top, Math.max(150, workArea.height - 80));
	const inside: PixelRect = {
		left: workArea.left + Math.trunc((workArea.width - width) / 2),
		top: workArea.top + Math.trunc((workArea.height - height) / 2),
		width,
		height,
	};
	if (!moveTo(hwnd, inside, false)) return false;
	api.ShowWindow(hwnd, consts.SW_MAXIMIZE);
	if (!api.IsZoomed(hwnd)) {
		// Some windows ignore ShowWindow from another process but obey their own system menu command.
		api.PostMessageW(hwnd, consts.WM_SYSCOMMAND, consts.SC_MAXIMIZE, 0);
		await sleep(50);
	}
	if (activate) bringToFront(hwnd);
	return api.IsZoomed(hwnd) !== 0;
}

/** Puts a window back to a saved visible frame (used by "previous size"). */
export function restoreFrame(hwnd: number, frame: PixelRect, activate: boolean): boolean {
	return moveTo(hwnd, frame, activate) !== null;
}
