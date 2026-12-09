import type { ProcessFacts } from "../core/app-identity";
import type { PixelRect } from "../core/types";
import {
	api,
	consts,
	enumChildWindows,
	enumWindows,
	getClassName,
	getProcessInfo,
	getVisibleFrame,
	getWindowProcessId,
	getWindowText,
	isCloaked,
} from "./win32";

/** A top-level window a user would see in Alt+Tab. */
export interface AppWindow {
	hwnd: number;
	pid: number;
	title: string;
	process: ProcessFacts | null;
	/** 0 = top of the z-order, i.e. most recently active. */
	zIndex: number;
}

const SHELL_CLASSES = new Set([
	"Progman",
	"WorkerW",
	"Shell_TrayWnd",
	"Shell_SecondaryTrayWnd",
	"Windows.UI.Core.CoreWindow",
	"XamlExplorerHostIslandWindow",
]);

/** Process names whose windows are never snapped (the shell and Stream Deck itself). */
const IGNORED_EXES = new Set(["streamdeck.exe", "searchhost.exe", "startmenuexperiencehost.exe", "shellexperiencehost.exe", "textinputhost.exe"]);

const ownPid = (() => {
	try {
		return api.GetCurrentProcessId();
	} catch {
		return -1;
	}
})();

/** True for windows that Alt+Tab would show: visible, not cloaked, unowned (or app windows), not tool windows. */
export function isAppWindow(hwnd: number): boolean {
	if (!api.IsWindow(hwnd) || !api.IsWindowVisible(hwnd) || isCloaked(hwnd)) return false;
	const style = Number(api.GetWindowLongPtrW(hwnd, consts.GWL_STYLE));
	if (style & consts.WS_CHILD) return false;
	const ex = Number(api.GetWindowLongPtrW(hwnd, consts.GWL_EXSTYLE));
	const appWindow = (ex & consts.WS_EX_APPWINDOW) !== 0;
	if (!appWindow && (ex & consts.WS_EX_TOOLWINDOW)) return false;
	if (!appWindow && api.GetWindow(hwnd, consts.GW_OWNER)) return false;
	if (!appWindow && (ex & consts.WS_EX_NOACTIVATE)) return false;
	if (SHELL_CLASSES.has(getClassName(hwnd))) return false;
	if (api.GetWindowTextLengthW(hwnd) <= 0) return false;
	const frame = getVisibleFrame(hwnd);
	return !!frame && frame.right > frame.left && frame.bottom > frame.top;
}

/**
 * UWP apps run inside ApplicationFrameHost.exe; the real app is a child window owned by another process.
 * Returns that process id, or the frame's own id.
 */
function effectivePid(hwnd: number, pid: number, process: ProcessFacts | null): number {
	if (!process || !process.exePath.toLowerCase().endsWith("\\applicationframehost.exe")) return pid;
	for (const child of enumChildWindows(hwnd)) {
		const childPid = getWindowProcessId(child);
		if (childPid && childPid !== pid) return childPid;
	}
	return pid;
}

function describe(hwnd: number, zIndex: number): AppWindow | null {
	let pid = getWindowProcessId(hwnd);
	if (!pid || pid === ownPid) return null;
	let process = getProcessInfo(pid);
	const realPid = effectivePid(hwnd, pid, process);
	if (realPid !== pid) {
		pid = realPid;
		process = getProcessInfo(pid);
	}
	const exe = process?.exePath.split("\\").pop()?.toLowerCase();
	if (exe && IGNORED_EXES.has(exe)) return null;
	return { hwnd, pid, title: getWindowText(hwnd), process, zIndex };
}

/** All app windows, most recently active first. */
export function listAppWindows(): AppWindow[] {
	const result: AppWindow[] = [];
	let z = 0;
	for (const hwnd of enumWindows()) {
		if (!isAppWindow(hwnd)) continue;
		const w = describe(hwnd, z++);
		if (w) result.push(w);
	}
	return result;
}

/** The foreground window when it is a normal app window, else null (desktop, taskbar, Stream Deck…). */
export function getActiveAppWindow(): AppWindow | null {
	const hwnd = api.GetForegroundWindow();
	if (!hwnd || !isAppWindow(hwnd)) return null;
	return describe(hwnd, 0);
}

export function windowFrame(hwnd: number): PixelRect | null {
	const r = getVisibleFrame(hwnd);
	return r ? { left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top } : null;
}
