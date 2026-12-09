/** A rectangle in physical screen pixels (virtual-screen coordinates). */
export interface PixelRect {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** A SnapToZones zone: fractions (0..1) of a monitor's work area. */
export interface Zone {
	id: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

/** A SnapToZones layout: a named set of zones. */
export interface Layout {
	id: string;
	name: string;
	zones: Zone[];
}

/** One physical display, identified the same way SnapToZones identifies it. */
export interface MonitorInfo {
	/** Stable device interface path (falls back to the GDI name), the key SnapToZones uses in monitorLayouts. */
	deviceId: string;
	/** The Windows display name, e.g. \\.\DISPLAY1. */
	gdiName: string;
	bounds: PixelRect;
	workArea: PixelRect;
	isPrimary: boolean;
	/** 1-based position, in the same order SnapToZones numbers monitors ("Monitor 1, 2"). */
	number: number;
}
