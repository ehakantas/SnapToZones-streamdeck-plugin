/**
 * Windows projection mode (the Win+P menu) through the CCD API: QueryDisplayConfig reads the current
 * topology and SetDisplayConfig applies one, the same way the Win+P menu does.
 */
import koffi from "koffi";
import { type DisplayMode, modeFromTopology, TOPOLOGY } from "../core/display-mode";

const user32 = koffi.load("user32.dll");

const GetDisplayConfigBufferSizes = user32.func("int32_t __stdcall GetDisplayConfigBufferSizes(uint32_t flags, _Out_ uint32_t *numPaths, _Out_ uint32_t *numModes)");
const QueryDisplayConfig = user32.func(
	"int32_t __stdcall QueryDisplayConfig(uint32_t flags, _Inout_ uint32_t *numPaths, _Out_ uint8_t *paths, _Inout_ uint32_t *numModes, _Out_ uint8_t *modes, _Out_ uint32_t *topology)",
);
const SetDisplayConfig = user32.func("int32_t __stdcall SetDisplayConfig(uint32_t numPaths, void *paths, uint32_t numModes, void *modes, uint32_t flags)");

const QDC_DATABASE_CURRENT = 0x4;
const SDC_APPLY = 0x80;
const ERROR_SUCCESS = 0;
const ERROR_INSUFFICIENT_BUFFER = 122;
// sizeof(DISPLAYCONFIG_PATH_INFO) and sizeof(DISPLAYCONFIG_MODE_INFO).
const PATH_INFO_SIZE = 72;
const MODE_INFO_SIZE = 64;

/** The current projection mode, or null when Windows does not report one. */
export function getDisplayMode(): DisplayMode | null {
	for (let attempt = 0; attempt < 3; attempt++) {
		const numPaths = [0];
		const numModes = [0];
		if (GetDisplayConfigBufferSizes(QDC_DATABASE_CURRENT, numPaths, numModes) !== ERROR_SUCCESS) return null;
		const paths = Buffer.alloc(Math.max(1, numPaths[0]) * PATH_INFO_SIZE);
		const modes = Buffer.alloc(Math.max(1, numModes[0]) * MODE_INFO_SIZE);
		const topology = [0];
		const rc = QueryDisplayConfig(QDC_DATABASE_CURRENT, numPaths, paths, numModes, modes, topology);
		if (rc === ERROR_SUCCESS) return modeFromTopology(topology[0]);
		if (rc !== ERROR_INSUFFICIENT_BUFFER) return null;
	}
	return null;
}

/** Applies a projection mode. Returns the Win32 error code (0 = success). */
export function setDisplayMode(mode: DisplayMode): number {
	return SetDisplayConfig(0, null, 0, null, SDC_APPLY | TOPOLOGY[mode]);
}
