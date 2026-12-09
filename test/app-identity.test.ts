import { describe, expect, it } from "vitest";
import { exeStem, identityFromProcess, identityKey, matchScore } from "../src/core/app-identity";
import { nextInCycle, rankCandidates } from "../src/core/target";

const whatsappV1 = {
	exePath: "C:\\Program Files\\WindowsApps\\5319275A.WhatsAppDesktop_2.2547.6.0_x64__cv1g1gvanyjgm\\WhatsApp.Root.exe",
	packageFamily: "5319275A.WhatsAppDesktop_cv1g1gvanyjgm",
	aumid: "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App",
};
const whatsappV2 = {
	exePath: "C:\\Program Files\\WindowsApps\\5319275A.WhatsAppDesktop_2.2610.1.0_x64__cv1g1gvanyjgm\\WhatsApp.Root.exe",
	packageFamily: "5319275A.WhatsAppDesktop_cv1g1gvanyjgm",
};

describe("version-independent app matching", () => {
	it("a Store app still matches after an update changes its install folder", () => {
		const saved = identityFromProcess(whatsappV1, "WhatsAppDesktop");
		expect(saved.exePath).toBeUndefined();
		expect(matchScore(saved, whatsappV2)).toBe(3);
	});

	it("a classic program matches by exe name, whatever folder it is in", () => {
		const saved = identityFromProcess({ exePath: "C:\\Users\\u\\AppData\\Local\\Discord\\app-1.0.9187\\Discord.exe" }, "Discord");
		expect(matchScore(saved, { exePath: "C:\\Users\\u\\AppData\\Local\\Discord\\app-1.0.9200\\Discord.exe" })).toBe(2);
	});

	it("an exe whose name carries the version still matches after an update", () => {
		const saved = identityFromProcess({ exePath: "C:\\Apps\\WhatsApp1.1.exe" }, "WhatsApp1.1");
		expect(saved.stem).toBe("whatsapp");
		expect(matchScore(saved, { exePath: "C:\\Apps\\WhatsApp1.2.exe" })).toBe(1);
		expect(matchScore(saved, { exePath: "C:\\Apps\\Telegram.exe" })).toBe(0);
	});

	it("never confuses a packaged app with a classic one of the same exe name", () => {
		const saved = identityFromProcess(whatsappV1, "WhatsAppDesktop");
		expect(matchScore(saved, { exePath: "C:\\Other\\WhatsApp.Root.exe" })).toBe(0);
		const classic = identityFromProcess({ exePath: "C:\\Other\\WhatsApp.Root.exe" }, "WhatsApp.Root");
		expect(matchScore(classic, whatsappV1)).toBe(0);
	});

	it("strips version-looking parts but keeps the name", () => {
		expect(exeStem("WhatsApp1.2.exe")).toBe("whatsapp");
		expect(exeStem("app-v2.3.1.exe")).toBe("app");
		expect(exeStem("Code.exe")).toBe("code");
		expect(exeStem("C:\\x\\Foo 10.exe")).toBe("foo");
	});

	it("de-duplicates by package family or exe name", () => {
		expect(identityKey(identityFromProcess(whatsappV1, "x"))).toBe("pkg:5319275a.whatsappdesktop_cv1g1gvanyjgm");
		expect(identityKey(identityFromProcess({ exePath: "C:\\a\\Code.exe" }, "x"))).toBe("exe:code.exe");
	});
});

describe("choosing among an app's windows", () => {
	const saved = identityFromProcess({ exePath: "C:\\a\\Code.exe" }, "Code");
	const windows = [
		{ hwnd: 30, zIndex: 2, process: { exePath: "C:\\a\\Code.exe" } },
		{ hwnd: 10, zIndex: 0, process: { exePath: "C:\\b\\notepad.exe" } },
		{ hwnd: 20, zIndex: 1, process: { exePath: "C:\\a\\Code.exe" } },
		{ hwnd: 40, zIndex: 3, process: null },
	];

	it("most recently used first", () => {
		expect(rankCandidates(saved, windows).map((w) => w.hwnd)).toEqual([20, 30]);
	});

	it("cycles through all windows of the app", () => {
		const ranked = rankCandidates(saved, windows);
		expect(nextInCycle(ranked, undefined)!.hwnd).toBe(20);
		expect(nextInCycle(ranked, 20)!.hwnd).toBe(30);
		expect(nextInCycle(ranked, 30)!.hwnd).toBe(20);
		expect(nextInCycle(ranked, 999)!.hwnd).toBe(20);
		expect(nextInCycle([], undefined)).toBeUndefined();
	});
});
