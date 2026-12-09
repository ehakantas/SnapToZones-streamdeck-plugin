import type { Layout, PixelRect, Zone } from "./types";

export const right = (r: PixelRect): number => r.left + r.width;
export const bottom = (r: PixelRect): number => r.top + r.height;

/** Rounds half away from zero, like .NET's MidpointRounding.AwayFromZero used by SnapToZones. */
function roundAwayFromZero(value: number): number {
	return Math.sign(value) * Math.round(Math.abs(value));
}

function roundEdge(fraction: number, length: number): number {
	return roundAwayFromZero(fraction * length);
}

/**
 * Maps a zone onto a work area. Edges are rounded individually, so zones that share an edge
 * also share it in pixels. Mirrors SnapToZones.Core.ZoneGeometry.ToPixels.
 */
export function zoneToPixels(zone: Zone, workArea: PixelRect): PixelRect {
	const l = workArea.left + roundEdge(zone.x, workArea.width);
	const t = workArea.top + roundEdge(zone.y, workArea.height);
	const r = workArea.left + roundEdge(zone.x + zone.width, workArea.width);
	const b = workArea.top + roundEdge(zone.y + zone.height, workArea.height);
	return { left: l, top: t, width: r - l, height: b - t };
}

/**
 * Windows 10/11 windows have an invisible resize border, so the rectangle SetWindowPos places is
 * larger than the visible frame. Converts a target for the visible frame into the window rectangle.
 * Mirrors SnapToZones.Core.FrameCompensation.ToWindowRect.
 */
export function toWindowRect(visibleTarget: PixelRect, windowRect: PixelRect, visibleFrame: PixelRect): PixelRect {
	const leftInset = visibleFrame.left - windowRect.left;
	const topInset = visibleFrame.top - windowRect.top;
	const rightInset = right(windowRect) - right(visibleFrame);
	const bottomInset = bottom(windowRect) - bottom(visibleFrame);
	return {
		left: visibleTarget.left - leftInset,
		top: visibleTarget.top - topInset,
		width: visibleTarget.width + leftInset + rightInset,
		height: visibleTarget.height + topInset + bottomInset,
	};
}

export function intersectionArea(a: PixelRect, b: PixelRect): number {
	const w = Math.min(right(a), right(b)) - Math.max(a.left, b.left);
	const h = Math.min(bottom(a), bottom(b)) - Math.max(a.top, b.top);
	return w > 0 && h > 0 ? w * h : 0;
}

/** The share of the window's area that lies on the given rectangle (0..1). */
export function coverage(window: PixelRect, area: PixelRect): number {
	const total = window.width * window.height;
	return total > 0 ? intersectionArea(window, area) / total : 0;
}

/**
 * Index of the zone the window currently sits in, judged by intersection-over-union, or -1 when
 * the window does not clearly match any zone (IoU below 0.5).
 */
export function currentZoneIndex(window: PixelRect, layout: Layout, workArea: PixelRect): number {
	let best = -1;
	let bestScore = 0.5;
	layout.zones.forEach((zone, index) => {
		const rect = zoneToPixels(zone, workArea);
		const inter = intersectionArea(window, rect);
		const union = window.width * window.height + rect.width * rect.height - inter;
		const score = union > 0 ? inter / union : 0;
		if (score > bestScore) {
			best = index;
			bestScore = score;
		}
	});
	return best;
}

/** Index of the monitor that holds the largest part of the window, or -1 when it is on none. */
export function monitorIndexFor(window: PixelRect, monitors: readonly { bounds: PixelRect }[]): number {
	let best = -1;
	let bestArea = 0;
	monitors.forEach((m, i) => {
		const area = intersectionArea(window, m.bounds);
		if (area > bestArea) {
			best = i;
			bestArea = area;
		}
	});
	return best;
}
