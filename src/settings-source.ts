import fs from "node:fs";
import path from "node:path";
import { parseSnapSettings, type SnapSettings } from "./core/snap-settings";

/** Package identity of the Microsoft Store build (packaging/store-identity.json in SnapToZones). */
const STORE_PACKAGE_PREFIX = "ErolHakanTa.SnapToZones_";

/**
 * Where SnapToZones may keep settings.json. Both builds write %AppData%\SnapToZones\settings.json; the Store
 * (MSIX) build can instead end up in its package's private LocalCache when Windows virtualizes the write, so that
 * location is checked too. When both exist, the most recently written one wins.
 */
export function candidatePaths(env: NodeJS.ProcessEnv = process.env): string[] {
	const result: string[] = [];
	if (env.APPDATA) result.push(path.join(env.APPDATA, "SnapToZones", "settings.json"));
	if (env.LOCALAPPDATA) {
		const packages = path.join(env.LOCALAPPDATA, "Packages");
		try {
			for (const entry of fs.readdirSync(packages)) {
				if (entry.startsWith(STORE_PACKAGE_PREFIX)) {
					result.push(path.join(packages, entry, "LocalCache", "Roaming", "SnapToZones", "settings.json"));
				}
			}
		} catch {
			// No Packages folder: nothing to add.
		}
	}
	return result;
}

export function locateSettingsFile(env: NodeJS.ProcessEnv = process.env): string | null {
	let best: { file: string; mtime: number } | null = null;
	for (const file of candidatePaths(env)) {
		try {
			const mtime = fs.statSync(file).mtimeMs;
			if (!best || mtime > best.mtime) best = { file, mtime };
		} catch {
			// Missing: skip.
		}
	}
	return best?.file ?? null;
}

export type SettingsStatus = { path: string | null; error: string | null };

/**
 * Reads SnapToZones' settings.json (never writes it) and keeps it current. SnapToZones saves by writing a temp
 * file and replacing the original, so the file is polled rather than watched by handle.
 */
export class SettingsSource {
	#settings: SnapSettings = { layouts: [], monitorLayouts: {} };
	#path: string | null = null;
	#error: string | null = null;
	#mtime = 0;
	#timer: NodeJS.Timeout | undefined;
	#listeners = new Set<() => void>();

	get settings(): SnapSettings {
		return this.#settings;
	}

	get status(): SettingsStatus {
		return { path: this.#path, error: this.#error };
	}

	onChange(listener: () => void): () => void {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	start(intervalMs = 1500): void {
		this.refresh();
		this.#timer = setInterval(() => this.refresh(), intervalMs);
		this.#timer.unref?.();
	}

	stop(): void {
		clearInterval(this.#timer);
	}

	/** Re-reads the file when it moved or changed. Returns true when the settings changed. */
	refresh(): boolean {
		const file = locateSettingsFile();
		if (!file) {
			const changed = this.#path !== null || this.#error === null;
			this.#path = null;
			this.#mtime = 0;
			this.#error = "SnapToZones ayar dosyası bulunamadı (SnapToZones kurulu ve en az bir kez açılmış olmalı).";
			if (changed) this.#emit();
			return changed;
		}
		let mtime: number;
		try {
			mtime = fs.statSync(file).mtimeMs;
		} catch {
			return false;
		}
		if (file === this.#path && mtime === this.#mtime) return false;
		try {
			this.#settings = parseSnapSettings(fs.readFileSync(file, "utf8"));
			this.#path = file;
			this.#mtime = mtime;
			this.#error = null;
			this.#emit();
			return true;
		} catch (e) {
			// Possibly caught mid-replace: keep the last good settings and try again on the next tick.
			this.#error = `settings.json okunamadı: ${(e as Error).message}`;
			return false;
		}
	}

	#emit(): void {
		for (const l of this.#listeners) {
			try {
				l();
			} catch {
				// A listener failing must not stop the others.
			}
		}
	}
}
