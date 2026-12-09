import type { MonitorInfo, PixelRect } from "../core/types";
import { enumMonitorHandles, getDeviceInterfaceName, getMonitorInfo, type Rect } from "./win32";

const toPixelRect = (r: Rect): PixelRect => ({ left: r.left, top: r.top, width: r.right - r.left, height: r.bottom - r.top });

/**
 * The connected monitors, identified and numbered exactly as SnapToZones does it (MonitorEnumerator.cs):
 * the id is the device interface path, falling back to \\.\DISPLAYn, and the order is by display name.
 */
export function getMonitors(): MonitorInfo[] {
	const monitors: Omit<MonitorInfo, "number">[] = [];
	for (const handle of enumMonitorHandles()) {
		const info = getMonitorInfo(handle);
		if (!info) continue;
		monitors.push({
			deviceId: getDeviceInterfaceName(info.device) ?? info.device,
			gdiName: info.device,
			bounds: toPixelRect(info.monitor),
			workArea: toPixelRect(info.work),
			isPrimary: info.primary,
		});
	}
	monitors.sort((a, b) => {
		const x = a.gdiName.toUpperCase();
		const y = b.gdiName.toUpperCase();
		return x < y ? -1 : x > y ? 1 : 0;
	});
	return monitors.map((m, i) => ({ ...m, number: i + 1 }));
}
