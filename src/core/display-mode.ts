/** Windows projection modes, as in the Win+P menu. */
export type DisplayMode = "internal" | "clone" | "extend" | "external";

export const DISPLAY_MODES: readonly DisplayMode[] = ["internal", "clone", "extend", "external"];

/** DISPLAYCONFIG_TOPOLOGY_ID values, which are also the SDC_TOPOLOGY_* flags for SetDisplayConfig. */
export const TOPOLOGY: Record<DisplayMode, number> = { internal: 0x1, clone: 0x2, extend: 0x4, external: 0x8 };

export const MODE_NAMES: Record<DisplayMode, string> = {
	internal: "PC screen only",
	clone: "Duplicate",
	extend: "Extend",
	external: "Second screen only",
};

/** Short names that fit on a key. */
export const MODE_LABELS: Record<DisplayMode, string> = {
	internal: "PC screen",
	clone: "Duplicate",
	extend: "Extend",
	external: "2nd screen",
};

export function isDisplayMode(v: unknown): v is DisplayMode {
	return typeof v === "string" && (DISPLAY_MODES as readonly string[]).includes(v);
}

export function modeFromTopology(id: number): DisplayMode | null {
	return DISPLAY_MODES.find((m) => TOPOLOGY[m] === id) ?? null;
}

/** The pair a toggle key switches between; defaults to Extend ⇄ Duplicate. */
export function togglePair(a: unknown, b: unknown): [DisplayMode, DisplayMode] {
	return [isDisplayMode(a) ? a : "extend", isDisplayMode(b) ? b : "clone"];
}

/** Where a toggle key goes from the current mode: to the other mode of the pair, or to the first when the current mode is neither. */
export function toggleTarget(current: DisplayMode | null, pair: [DisplayMode, DisplayMode]): DisplayMode {
	return current === pair[0] ? pair[1] : pair[0];
}
