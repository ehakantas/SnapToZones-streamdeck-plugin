import type { DisplayMode } from "../core/display-mode";
import type { Layout } from "../core/types";

const BLUE = "#3b82f6";
const ZONE = "#3a414d";
const GAP = "#0b0d10";
const FONT = "Segoe UI, Arial, sans-serif";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const svgUri = (svg: string) => `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;

/** Zones of a layout drawn into a box; the selected zone is blue. */
export function zoneMap(layout: Layout | undefined, selected: number, x: number, y: number, w: number, h: number, dim = false): string {
	const parts = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${GAP}"/>`];
	if (layout) {
		const g = 2;
		layout.zones.forEach((z, i) => {
			const zx = x + z.x * w + g / 2;
			const zy = y + z.y * h + g / 2;
			const zw = Math.max(1, z.width * w - g);
			const zh = Math.max(1, z.height * h - g);
			const fill = dim ? "#2a2f38" : i === selected ? BLUE : ZONE;
			parts.push(`<rect x="${zx.toFixed(2)}" y="${zy.toFixed(2)}" width="${zw.toFixed(2)}" height="${zh.toFixed(2)}" rx="3" fill="${fill}"/>`);
		});
	}
	return parts.join("");
}

/** A colour derived from a string, for the app badge. */
function badgeColor(key: string): string {
	const colors = ["#16a34a", "#2563eb", "#7c3aed", "#db2777", "#ea580c", "#0891b2", "#4f46e5", "#65a30d"];
	let h = 0;
	for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
	return colors[h % colors.length];
}

export type KeyImage = {
	/** Top-left: "1", "2"… for a monitor, "A" for the window's own monitor. */
	badge: string;
	/** Bottom text. */
	label: string;
	layout?: Layout;
	selected: number;
	/** Draws the maximize, cycle or restore symbol instead of a zone map. */
	icon?: "max" | "cycle" | "restore";
	/** App name: shows its initial in a badge top-right. */
	app?: string;
	/** Grey map with a question mark: the layout, zone or monitor is gone. */
	missing?: boolean;
	/** Draws a projection mode (two monitors) instead of a zone map. */
	display?: DisplayMode;
	/** Green dot top-right: this mode is on now. */
	active?: boolean;
	/** Swap or cycle arrows in place of the top-left badge text. */
	badgeIcon?: "swap" | "cycle";
	/** Small second line under the label. */
	sub?: string;
};

/** A 144×144 key image. */
export function keySvg(k: KeyImage): string {
	const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`, `<rect width="144" height="144" fill="#111318"/>`];
	if (k.badgeIcon === "cycle") out.push(`<g transform="translate(10 8) scale(0.8)" fill="none" stroke="#9aa3b2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16a12 10 0 0 1 22-5"/><path d="M30 5v6h-6"/><path d="M32 16a12 10 0 0 1-22 5"/><path d="M10 27v-6h6"/></g>`);
	else if (k.badgeIcon === "swap") out.push(`<path d="M14 16h20M29 11l5 5-5 5M34 30H14M19 25l-5 5 5 5" fill="none" stroke="#9aa3b2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
	else out.push(`<text x="14" y="28" font-family="${FONT}" font-size="20" font-weight="700" fill="#9aa3b2">${esc(k.badge)}</text>`);
	if (k.active) out.push(`<circle cx="124" cy="20" r="8" fill="#22c55e"/>`);
	if (k.app) {
		const initial = esc(k.app.trim().charAt(0).toUpperCase() || "?");
		out.push(`<rect x="102" y="10" width="30" height="30" rx="8" fill="${badgeColor(k.app)}"/>`);
		out.push(`<text x="117" y="31" text-anchor="middle" font-family="${FONT}" font-size="17" font-weight="800" fill="#ffffff">${initial}</text>`);
	}
	if (k.display) {
		out.push(`<g transform="translate(20 ${k.sub ? 36 : 44})">${displaySvg(k.display)}</g>`);
	} else if (k.icon) {
		out.push(iconSvg(k.icon));
	} else {
		out.push(zoneMap(k.layout, k.selected, 26, 44, 92, 56, k.missing));
		if (k.missing) out.push(`<text x="72" y="82" text-anchor="middle" font-family="${FONT}" font-size="26" font-weight="800" fill="#9aa3b2">?</text>`);
	}
	out.push(`<text x="72" y="${k.sub ? 114 : 128}" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="600" fill="#e5e7eb">${esc(truncate(k.label, 12))}</text>`);
	if (k.sub) out.push(`<text x="72" y="134" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="600" fill="#9aa3b2">${esc(truncate(k.sub, 16))}</text>`);
	out.push(`</svg>`);
	return out.join("");
}

function iconSvg(icon: "max" | "cycle" | "restore"): string {
	const g = `<g transform="translate(40 42) scale(1.6)" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`;
	switch (icon) {
		case "max":
			return `${g} stroke="${BLUE}"><rect x="2" y="2" width="36" height="28" rx="3" fill="#1e3a8a"/><path d="M12 12 L8 8 M8 8 h5 M8 8 v5 M28 20 L32 24 M32 24 h-5 M32 24 v-5"/></g>`;
		case "cycle":
			return `${g} stroke="#e5e7eb"><path d="M8 16a12 10 0 0 1 22-5"/><path d="M30 5v6h-6"/><path d="M32 16a12 10 0 0 1-22 5"/><path d="M10 27v-6h6"/></g>`;
		case "restore":
			return `${g} stroke="#e5e7eb"><rect x="12" y="10" width="22" height="16" rx="2"/><path d="M6 20V6h20"/><path d="M4 9l2-3 2 3"/></g>`;
	}
}

/** Two monitors showing a projection mode, in a 104×58 box. */
export function displaySvg(mode: DisplayMode): string {
	const on = (x: number) => `<rect x="${x}" y="2" width="44" height="32" rx="4" fill="${BLUE}"/>`;
	const off = (x: number) => `<rect x="${x}" y="3" width="42" height="30" rx="4" fill="none" stroke="#4b5563" stroke-width="3"/>`;
	const stand = (x: number, lit: boolean) => `<path d="M${x + 22} 34v10M${x + 13} 48h18" stroke="${lit ? "#9aa3b2" : "#4b5563"}" stroke-width="3" stroke-linecap="round"/>`;
	const num = (x: number, n: string) => `<text x="${x + 22}" y="25" text-anchor="middle" font-family="${FONT}" font-size="19" font-weight="700" fill="#ffffff">${n}</text>`;
	switch (mode) {
		case "internal":
			return on(2) + stand(2, true) + off(58) + stand(58, false) + num(2, "1");
		case "external":
			return off(2) + stand(2, false) + on(58) + stand(58, true) + num(58, "2");
		case "clone":
			return on(2) + stand(2, true) + on(58) + stand(58, true) + num(2, "1") + num(58, "1");
		case "extend":
			return (
				on(2) + stand(2, true) +
				`<rect x="59.5" y="3.5" width="41" height="29" rx="4" fill="#1e3a8a" stroke="${BLUE}" stroke-width="3"/>` + stand(58, true) +
				`<path d="M34 18h34M61 11l7 7-7 7" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`
			);
	}
}

/** The zone map for the touch strip (Stream Deck +), drawn at 2× for sharpness. */
export function stripMapSvg(layout: Layout | undefined, selected: number, missing = false): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="104" viewBox="0 0 168 104">${zoneMap(layout, selected, 0, 0, 168, 104, missing)}</svg>`;
}

function truncate(s: string, max: number): string {
	return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
