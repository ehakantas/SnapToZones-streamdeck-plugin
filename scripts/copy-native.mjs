// Copies koffi (FFI) and its Windows x64 native binary next to the bundled plugin, so that
// `import koffi from "koffi"` in bin/plugin.js resolves to bin/node_modules/koffi at runtime.
// On a non-Windows build machine the Windows binary is fetched with `npm pack` (needs network).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const binModules = path.join(root, "com.ehakantas.snaptozones.sdPlugin", "bin", "node_modules");
const koffiSrc = path.join(root, "node_modules", "koffi");
const koffiVersion = JSON.parse(fs.readFileSync(path.join(koffiSrc, "package.json"), "utf8")).version;
const nativePkg = "@koromix/koffi-win32-x64";

fs.rmSync(binModules, { recursive: true, force: true });
fs.mkdirSync(binModules, { recursive: true });

// koffi itself (its docs and vendored headers are not needed at runtime).
const skip = new Set(["doc", "vendor"]);
fs.cpSync(koffiSrc, path.join(binModules, "koffi"), {
	recursive: true,
	filter: (src) => !skip.has(path.relative(koffiSrc, src).split(path.sep).join("/")),
});

// The Windows x64 native module.
const target = path.join(binModules, "@koromix", "koffi-win32-x64");
const installed = path.join(root, "node_modules", "@koromix", "koffi-win32-x64");
if (fs.existsSync(installed)) {
	fs.cpSync(installed, target, { recursive: true });
} else {
	const tmp = fs.mkdtempSync(path.join(root, ".koffi-"));
	try {
		const tgz = execFileSync("npm", ["pack", `${nativePkg}@${koffiVersion}`, "--silent"], {
			cwd: tmp,
			encoding: "utf8",
			shell: process.platform === "win32",
		}).trim().split(/\r?\n/).pop();
		execFileSync("tar", ["-xzf", tgz], { cwd: tmp });
		fs.cpSync(path.join(tmp, "package"), target, { recursive: true });
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
}

console.log(`Copied koffi ${koffiVersion} and ${nativePkg} into ${path.relative(root, binModules)}`);
