/**
 * How the plugin recognises an application across updates. Nothing here contains a version:
 * - Store / MSIX apps are matched by their package family name (e.g. 5319275A.WhatsAppDesktop_cv1g1gvanyjgm),
 *   which stays the same when the package version (and its install folder) changes.
 * - Classic programs are matched by the file name of their .exe, never by its folder, so programs that
 *   install into versioned folders (app-1.0.9\Discord.exe) keep matching.
 * - As a fallback, version-looking parts are removed from the exe name ("WhatsApp1.2.exe" → "whatsapp").
 */
export type AppIdentity = {
	/** Package family name for packaged apps; undefined for classic programs. */
	packageFamily?: string;
	/** Lower-case exe file name, e.g. "code.exe". */
	exeName: string;
	/** Lower-case exe name with version-looking parts removed, e.g. "whatsapp". */
	stem: string;
	/** Name shown to the user. Display only, never used for matching. */
	displayName: string;
	/** AppUserModelID of a packaged app, used to start it when it is not running. */
	aumid?: string;
	/** Last known full path of a classic program, used to start it when it is not running. */
	exePath?: string;
};

/** What is known about the process that owns a window. */
export type ProcessFacts = {
	exePath: string;
	packageFamily?: string;
	aumid?: string;
};

/** The file name of a Windows path, lower-cased. */
export function exeFileName(path: string): string {
	const name = path.split(/[\\/]/).pop() ?? path;
	return name.toLowerCase();
}

/**
 * Removes version-looking parts from an exe name: "WhatsApp1.2.exe" → "whatsapp", "app-v2.3.1" → "app",
 * "Foo 10" → "foo". Letters are kept, so "obs64" becomes "obs" while "code" stays "code".
 */
export function exeStem(nameOrPath: string): string {
	let s = exeFileName(nameOrPath).replace(/\.exe$/, "");
	s = s.replace(/[\s._-]*v?\d+(?:[._-]\d+)*/g, "");
	s = s.replace(/[^a-z]/g, "");
	return s || exeFileName(nameOrPath).replace(/\.exe$/, "");
}

export function identityFromProcess(facts: ProcessFacts, displayName: string): AppIdentity {
	return {
		packageFamily: facts.packageFamily || undefined,
		exeName: exeFileName(facts.exePath),
		stem: exeStem(facts.exePath),
		displayName,
		aumid: facts.aumid || undefined,
		exePath: facts.packageFamily ? undefined : facts.exePath,
	};
}

/**
 * How well a running process matches a saved identity: 3 = same package family, 2 = same exe name,
 * 1 = same exe name once versions are removed, 0 = no match.
 */
export function matchScore(saved: AppIdentity, facts: ProcessFacts): number {
	if (saved.packageFamily) {
		if (facts.packageFamily && facts.packageFamily.toLowerCase() === saved.packageFamily.toLowerCase()) return 3;
		// A packaged app is only ever matched by its family; an exe name alone could belong to another app.
		return 0;
	}
	if (facts.packageFamily) return 0;
	const name = exeFileName(facts.exePath);
	if (name === saved.exeName) return 2;
	if (saved.stem && exeStem(facts.exePath) === saved.stem) return 1;
	return 0;
}

/** A stable key for an identity, used to de-duplicate the app list in the settings UI. */
export function identityKey(id: Pick<AppIdentity, "packageFamily" | "exeName">): string {
	return id.packageFamily ? `pkg:${id.packageFamily.toLowerCase()}` : `exe:${id.exeName}`;
}
