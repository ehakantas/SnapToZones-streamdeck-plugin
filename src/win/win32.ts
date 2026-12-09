/**
 * Win32 bindings through koffi (FFI). Only the functions the plugin needs.
 * Handles (HWND, HANDLE, HMONITOR) are passed as pointer-sized integers so they can be compared
 * and stored as plain numbers.
 */
import koffi from "koffi";

const user32 = koffi.load("user32.dll");
const kernel32 = koffi.load("kernel32.dll");
const dwmapi = koffi.load("dwmapi.dll");

export const RECT = koffi.struct("RECT", { left: "int32_t", top: "int32_t", right: "int32_t", bottom: "int32_t" });

const MONITORINFOEXW = koffi.struct("MONITORINFOEXW", {
	cbSize: "uint32_t",
	rcMonitor: RECT,
	rcWork: RECT,
	dwFlags: "uint32_t",
	szDevice: koffi.array("char16_t", 32),
});

const DISPLAY_DEVICEW = koffi.struct("DISPLAY_DEVICEW", {
	cb: "uint32_t",
	DeviceName: koffi.array("char16_t", 32),
	DeviceString: koffi.array("char16_t", 128),
	StateFlags: "uint32_t",
	DeviceID: koffi.array("char16_t", 128),
	DeviceKey: koffi.array("char16_t", 128),
});

const EnumWindowsProc = koffi.proto("int __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t lParam)");
const MonitorEnumProc = koffi.proto("int __stdcall MonitorEnumProc(intptr_t hMonitor, intptr_t hdc, void *rect, intptr_t lParam)");

export interface Rect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

// Win32 BOOL is a 4-byte int: functions and callbacks are declared with int, never C bool.
export const api = {
	// DPI
	SetProcessDpiAwarenessContext: user32.func("int __stdcall SetProcessDpiAwarenessContext(intptr_t value)"),
	SetThreadDpiAwarenessContext: user32.func("intptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t value)"),

	// Windows
	GetForegroundWindow: user32.func("intptr_t __stdcall GetForegroundWindow()"),
	SetForegroundWindow: user32.func("int __stdcall SetForegroundWindow(intptr_t hwnd)"),
	BringWindowToTop: user32.func("int __stdcall BringWindowToTop(intptr_t hwnd)"),
	EnumWindows: user32.func("int __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lParam)"),
	EnumChildWindows: user32.func("int __stdcall EnumChildWindows(intptr_t parent, EnumWindowsProc *cb, intptr_t lParam)"),
	IsWindow: user32.func("int __stdcall IsWindow(intptr_t hwnd)"),
	IsWindowVisible: user32.func("int __stdcall IsWindowVisible(intptr_t hwnd)"),
	IsIconic: user32.func("int __stdcall IsIconic(intptr_t hwnd)"),
	IsZoomed: user32.func("int __stdcall IsZoomed(intptr_t hwnd)"),
	GetWindow: user32.func("intptr_t __stdcall GetWindow(intptr_t hwnd, uint32_t cmd)"),
	GetWindowLongPtrW: user32.func("intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)"),
	GetWindowTextLengthW: user32.func("int __stdcall GetWindowTextLengthW(intptr_t hwnd)"),
	GetWindowTextW: user32.func("int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint8_t *buf, int maxCount)"),
	GetClassNameW: user32.func("int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint8_t *buf, int maxCount)"),
	GetWindowThreadProcessId: user32.func("uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)"),
	GetWindowRect: user32.func("int __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *rect)"),
	SetWindowPos: user32.func("int __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)"),
	ShowWindow: user32.func("int __stdcall ShowWindow(intptr_t hwnd, int cmd)"),
	PostMessageW: user32.func("int __stdcall PostMessageW(intptr_t hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)"),
	keybd_event: user32.func("void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)"),
	DwmGetWindowAttributeRect: dwmapi.func("DwmGetWindowAttribute", "int32_t", ["intptr_t", "uint32_t", koffi.out(koffi.pointer(RECT)), "uint32_t"]),
	DwmGetWindowAttributeInt: dwmapi.func("DwmGetWindowAttribute", "int32_t", ["intptr_t", "uint32_t", koffi.out(koffi.pointer("int32_t")), "uint32_t"]),

	// Monitors
	EnumDisplayMonitors: user32.func("int __stdcall EnumDisplayMonitors(intptr_t hdc, intptr_t clip, MonitorEnumProc *cb, intptr_t lParam)"),
	GetMonitorInfoW: user32.func("int __stdcall GetMonitorInfoW(intptr_t hMonitor, _Inout_ MONITORINFOEXW *info)"),
	EnumDisplayDevicesW: user32.func("int __stdcall EnumDisplayDevicesW(const char16_t *device, uint32_t devNum, _Inout_ DISPLAY_DEVICEW *dd, uint32_t flags)"),

	// Processes
	GetCurrentProcessId: kernel32.func("uint32_t __stdcall GetCurrentProcessId()"),
	OpenProcess: kernel32.func("intptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)"),
	CloseHandle: kernel32.func("int __stdcall CloseHandle(intptr_t handle)"),
	QueryFullProcessImageNameW: kernel32.func("int __stdcall QueryFullProcessImageNameW(intptr_t process, uint32_t flags, _Out_ uint8_t *buf, _Inout_ uint32_t *size)"),
	GetPackageFamilyName: kernel32.func("int32_t __stdcall GetPackageFamilyName(intptr_t process, _Inout_ uint32_t *length, _Out_ uint8_t *name)"),
	GetApplicationUserModelId: kernel32.func("int32_t __stdcall GetApplicationUserModelId(intptr_t process, _Inout_ uint32_t *length, _Out_ uint8_t *id)"),
};

export const consts = {
	DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2: -4,
	GW_OWNER: 4,
	GWL_STYLE: -16,
	GWL_EXSTYLE: -20,
	WS_CHILD: 0x40000000,
	WS_EX_TOOLWINDOW: 0x00000080,
	WS_EX_APPWINDOW: 0x00040000,
	WS_EX_NOACTIVATE: 0x08000000,
	SW_MAXIMIZE: 3,
	SW_RESTORE: 9,
	SWP_NOZORDER: 0x0004,
	SWP_NOACTIVATE: 0x0010,
	WM_SYSCOMMAND: 0x0112,
	SC_MAXIMIZE: 0xf030,
	DWMWA_EXTENDED_FRAME_BOUNDS: 9,
	DWMWA_CLOAKED: 14,
	MONITORINFOF_PRIMARY: 1,
	EDD_GET_DEVICE_INTERFACE_NAME: 1,
	PROCESS_QUERY_LIMITED_INFORMATION: 0x1000,
	VK_MENU: 0x12,
	KEYEVENTF_KEYUP: 0x0002,
};

/** Reads a UTF-16 string written into a buffer by a W function. */
export function utf16(buf: Buffer, chars: number): string {
	return buf.toString("utf16le", 0, Math.max(0, chars) * 2);
}

export function enumWindows(): number[] {
	const result: number[] = [];
	api.EnumWindows((hwnd: number) => {
		result.push(hwnd);
		return 1;
	}, 0);
	return result;
}

export function enumChildWindows(parent: number): number[] {
	const result: number[] = [];
	api.EnumChildWindows(parent, (hwnd: number) => {
		result.push(hwnd);
		return 1;
	}, 0);
	return result;
}

export function enumMonitorHandles(): number[] {
	const result: number[] = [];
	api.EnumDisplayMonitors(0, 0, (hMonitor: number) => {
		result.push(hMonitor);
		return 1;
	}, 0);
	return result;
}

export function getMonitorInfo(hMonitor: number): { monitor: Rect; work: Rect; primary: boolean; device: string } | null {
	const info = { cbSize: koffi.sizeof(MONITORINFOEXW), rcMonitor: {}, rcWork: {}, dwFlags: 0, szDevice: "" } as {
		cbSize: number;
		rcMonitor: Rect;
		rcWork: Rect;
		dwFlags: number;
		szDevice: string;
	};
	if (!api.GetMonitorInfoW(hMonitor, info)) return null;
	return {
		monitor: info.rcMonitor,
		work: info.rcWork,
		primary: (info.dwFlags & consts.MONITORINFOF_PRIMARY) !== 0,
		device: info.szDevice,
	};
}

/** The device interface path SnapToZones uses as a stable monitor id, or null when Windows has none. */
export function getDeviceInterfaceName(gdiName: string): string | null {
	const dd = { cb: koffi.sizeof(DISPLAY_DEVICEW), DeviceName: "", DeviceString: "", StateFlags: 0, DeviceID: "", DeviceKey: "" } as {
		cb: number;
		DeviceID: string;
	};
	if (!api.EnumDisplayDevicesW(gdiName, 0, dd, consts.EDD_GET_DEVICE_INTERFACE_NAME)) return null;
	return dd.DeviceID && dd.DeviceID.trim() ? dd.DeviceID : null;
}

export function getWindowRect(hwnd: number): Rect | null {
	const rect = {} as Rect;
	return api.GetWindowRect(hwnd, rect) ? rect : null;
}

/** The visible frame (without the invisible resize border), or the window rect when DWM does not say. */
export function getVisibleFrame(hwnd: number): Rect | null {
	const outer = getWindowRect(hwnd);
	if (!outer) return null;
	const frame = {} as Rect;
	if (api.DwmGetWindowAttributeRect(hwnd, consts.DWMWA_EXTENDED_FRAME_BOUNDS, frame, koffi.sizeof(RECT)) === 0) {
		return frame;
	}
	return outer;
}

export function isCloaked(hwnd: number): boolean {
	const value = [0];
	return api.DwmGetWindowAttributeInt(hwnd, consts.DWMWA_CLOAKED, value, 4) === 0 && value[0] !== 0;
}

export function getWindowText(hwnd: number): string {
	const len = api.GetWindowTextLengthW(hwnd);
	if (len <= 0) return "";
	const buf = Buffer.alloc((len + 1) * 2);
	const n = api.GetWindowTextW(hwnd, buf, len + 1);
	return utf16(buf, n);
}

export function getClassName(hwnd: number): string {
	const buf = Buffer.alloc(512);
	const n = api.GetClassNameW(hwnd, buf, 256);
	return utf16(buf, n);
}

export function getWindowProcessId(hwnd: number): number {
	const pid = [0];
	api.GetWindowThreadProcessId(hwnd, pid);
	return pid[0];
}

export interface ProcessInfo {
	exePath: string;
	packageFamily?: string;
	aumid?: string;
}

const ERROR_SUCCESS = 0;

/** Path, package family and AppUserModelID of a process, or null when it cannot be opened (e.g. elevated). */
export function getProcessInfo(pid: number): ProcessInfo | null {
	const handle = api.OpenProcess(consts.PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
	if (!handle) return null;
	try {
		const pathBuf = Buffer.alloc(32768 * 2);
		const size = [32768];
		if (!api.QueryFullProcessImageNameW(handle, 0, pathBuf, size)) return null;
		const info: ProcessInfo = { exePath: utf16(pathBuf, size[0]) };

		const famLen = [256];
		const famBuf = Buffer.alloc(256 * 2);
		if (api.GetPackageFamilyName(handle, famLen, famBuf) === ERROR_SUCCESS) {
			info.packageFamily = utf16(famBuf, famLen[0]).replace(/\0+$/, "");
		}
		const idLen = [512];
		const idBuf = Buffer.alloc(512 * 2);
		if (api.GetApplicationUserModelId(handle, idLen, idBuf) === ERROR_SUCCESS) {
			info.aumid = utf16(idBuf, idLen[0]).replace(/\0+$/, "");
		}
		return info;
	} finally {
		api.CloseHandle(handle);
	}
}

/** Makes coordinates physical pixels on every monitor, the same space SnapToZones (PerMonitorV2) uses. */
export function enablePerMonitorDpi(): void {
	try {
		if (!api.SetProcessDpiAwarenessContext(consts.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2)) {
			// Already set for the process (e.g. by the host): make sure at least this thread is per-monitor aware.
			api.SetThreadDpiAwarenessContext(consts.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
		}
	} catch {
		// Windows before 10 1703 lacks these functions; the plugin requires Windows 10 anyway.
	}
}

/**
 * Brings a window to the front. Windows only lets the foreground process do this, so when the plain call
 * is refused a synthetic Alt press is sent first (a widely used workaround).
 */
export function bringToFront(hwnd: number): boolean {
	if (api.SetForegroundWindow(hwnd)) return true;
	api.keybd_event(consts.VK_MENU, 0, 0, 0);
	api.keybd_event(consts.VK_MENU, 0, consts.KEYEVENTF_KEYUP, 0);
	const ok = api.SetForegroundWindow(hwnd) !== 0;
	api.BringWindowToTop(hwnd);
	return ok;
}
