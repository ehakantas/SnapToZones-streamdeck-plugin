/*
 * Property inspector for the SnapToZones actions. Plain JS, no build step.
 * Talks to Stream Deck over its WebSocket (connectElgatoStreamDeckSocket) and asks the plugin for
 * monitors, SnapToZones layouts and running apps with sendToPlugin {request: "data"}.
 * Each page lists the sections it shows in <body data-sections="...">.
 */
(() => {
	const MAX = "__max__";
	const CURRENT = "current";
	let socket = null;
	let context = null;
	let settings = {};
	let data = { monitors: [], layouts: [], apps: [], settingsFile: { path: null, error: null } };
	const sections = (document.body.dataset.sections || "").split(",").map((s) => s.trim()).filter(Boolean);
	const has = (name) => sections.includes(name);

	const $ = (id) => document.getElementById(id);
	const el = (tag, attrs = {}, ...children) => {
		const e = document.createElement(tag);
		for (const [k, v] of Object.entries(attrs)) {
			if (k === "text") e.textContent = v;
			else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
			else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
		}
		for (const c of children) if (c) e.append(c);
		return e;
	};

	function send(event, payload) {
		if (socket && socket.readyState === 1) socket.send(JSON.stringify({ event, context, payload }));
	}
	function save(patch) {
		settings = { ...settings, ...patch };
		for (const k of Object.keys(settings)) if (settings[k] === undefined) delete settings[k];
		send("setSettings", settings);
		render();
	}
	function requestData() {
		send("sendToPlugin", { request: "data" });
	}

	window.connectElgatoStreamDeckSocket = (port, uuid, registerEvent, info, actionInfo) => {
		context = uuid;
		try {
			settings = JSON.parse(actionInfo).payload.settings || {};
		} catch {
			settings = {};
		}
		socket = new WebSocket(`ws://127.0.0.1:${port}`);
		socket.onopen = () => {
			socket.send(JSON.stringify({ event: registerEvent, uuid }));
			requestData();
		};
		socket.onmessage = (msg) => {
			const m = JSON.parse(msg.data);
			if (m.event === "didReceiveSettings") {
				settings = m.payload.settings || {};
				render();
			} else if (m.event === "sendToPropertyInspector" && m.payload && m.payload.type === "data") {
				data = m.payload;
				applyDefaults();
				render();
			}
		};
		render();
	};

	// ----- helpers over the data -----
	const monitorById = (id) => data.monitors.find((m) => m.id === id);
	const layoutById = (id) => data.layouts.find((l) => l.id === id);
	const monitorName = (m) => `Monitor ${m.number}${m.primary ? " (primary)" : ""} · ${m.width}×${m.height}`;
	const zoneName = (layout, zone) => (/^zone-\d+$/i.test(zone.id) ? `${layout.zones.indexOf(zone) + 1}/${layout.zones.length}` : zone.id);

	/** Layouts for the chosen monitor first (as SnapToZones shows them), then the rest. */
	function layoutGroups(monitorId) {
		const m = monitorById(monitorId);
		const mine = m ? m.layoutIds.map(layoutById).filter(Boolean) : [];
		const rest = data.layouts.filter((l) => !mine.includes(l));
		return { mine, rest };
	}

	/** Fills in monitor, layout and zone the first time, so a new key works right away. */
	function applyDefaults() {
		const patch = {};
		if (has("placement") || has("dial")) {
			if (!settings.monitor) patch.monitor = data.monitors[0] ? data.monitors[0].id : CURRENT;
			const monitor = patch.monitor || settings.monitor;
			if (!settings.layoutId || !layoutById(settings.layoutId)) {
				const { mine } = layoutGroups(monitor);
				const first = mine[0] || data.layouts[0];
				if (first && !settings.layoutId) patch.layoutId = first.id;
			}
			const layout = layoutById(patch.layoutId || settings.layoutId);
			if (layout && !settings.zoneId) patch.zoneId = layout.zones[0].id;
		}
		if (Object.keys(patch).length) save(patch);
	}

	// ----- sections -----
	function renderTarget(root) {
		const isApp = settings.target === "app";
		root.append(
			el("div", { class: "row" }, el("div", { class: "label", text: "Target" }),
				el("div", { class: "seg" },
					el("button", { type: "button", "aria-pressed": String(!isApp), text: "Active window", onclick: () => save({ target: "active" }) }),
					el("button", { type: "button", "aria-pressed": String(isApp), text: "Specific app", onclick: () => save({ target: "app" }) }))));
		if (!isApp) return;

		const current = settings.app;
		const currentKey = current ? (current.packageFamily ? `pkg:${current.packageFamily.toLowerCase()}` : `exe:${current.exeName}`) : "";
		const select = el("select", { id: "app", "aria-label": "App" });
		select.append(el("option", { value: "", text: "— Choose an app —" }));
		let found = false;
		for (const a of data.apps) {
			const title = a.title && a.title !== a.identity.displayName ? ` — ${a.title.slice(0, 40)}` : "";
			select.append(el("option", { value: a.key, text: `${a.identity.displayName}${title}`, selected: a.key === currentKey }));
			if (a.key === currentKey) found = true;
		}
		if (current && !found) select.append(el("option", { value: currentKey, text: `${current.displayName} (not running)`, selected: true }));
		select.addEventListener("change", () => {
			const a = data.apps.find((x) => x.key === select.value);
			if (a) save({ app: a.identity });
			else if (!select.value) save({ app: undefined });
		});
		root.append(
			el("div", { class: "row" }, el("label", { class: "label", for: "app", text: "App" }),
				el("div", { class: "inline" }, select, el("button", { type: "button", class: "btn small", title: "Refresh list", "aria-label": "Refresh list", text: "↻", onclick: requestData }))));
		if (current) {
			const id = current.packageFamily || current.exeName;
			const kind = current.packageFamily ? "Store package family (version-independent)" : `Program file name (folder path not used; fallback: “${current.stem}”)`;
			root.append(el("div", { class: "row top" }, el("div", { class: "label", text: "Match by" }), el("div", {}, el("div", { class: "mono", text: id }), el("div", { class: "hint", text: kind }))));
		}
		root.append(
			selectRow("multi", "Multiple windows", settings.multi || "recent", [["recent", "Most recently used window"], ["cycle", "Next window on each press"]], (v) => save({ multi: v })),
			selectRow("whenClosed", "If app is closed", settings.whenClosed || "alert", [["alert", "Show alert on key"], ["launch", "Launch, then move"]], (v) => save({ whenClosed: v })),
			el("div", { class: "row" }, el("div", { class: "label", text: "Bring to front" }),
				el("label", { class: "inline" }, el("input", { type: "checkbox", id: "front", checked: settings.bringToFront !== false, onchange: (e) => save({ bringToFront: e.target.checked }) }), el("span", { text: "Bring the window to front after moving" }))));
	}

	function selectRow(id, label, value, options, onChange) {
		const s = el("select", { id, onchange: (e) => onChange(e.target.value) });
		for (const [v, t] of options) s.append(el("option", { value: v, text: t, selected: v === value }));
		return el("div", { class: "row" }, el("label", { class: "label", for: id, text: label }), s);
	}

	function monitorSelect(allowCurrent) {
		const s = el("select", { id: "monitor", onchange: (e) => {
			const monitor = e.target.value;
			const { mine } = layoutGroups(monitor);
			const keep = mine.some((l) => l.id === settings.layoutId) || monitor === CURRENT;
			const layout = keep ? layoutById(settings.layoutId) : mine[0] || layoutById(settings.layoutId);
			save({ monitor, layoutId: layout ? layout.id : undefined, zoneId: keep ? settings.zoneId : layout ? layout.zones[0].id : undefined });
		} });
		for (const m of data.monitors) s.append(el("option", { value: m.id, text: monitorName(m), selected: m.id === settings.monitor }));
		if (settings.monitor && settings.monitor !== CURRENT && !monitorById(settings.monitor)) {
			s.append(el("option", { value: settings.monitor, text: "Disconnected monitor", selected: true }));
		}
		if (allowCurrent) s.append(el("option", { value: CURRENT, text: "Window's current monitor", selected: settings.monitor === CURRENT }));
		return el("div", { class: "row" }, el("label", { class: "label", for: "monitor", text: "Monitor" }), s);
	}

	function layoutSelect(monitorId, withDefault) {
		const s = el("select", { id: "layout", onchange: (e) => {
			const l = layoutById(e.target.value);
			save({ layoutId: e.target.value || undefined, zoneId: l ? (settings.zoneId === MAX ? MAX : l.zones[0].id) : settings.zoneId });
		} });
		if (withDefault) s.append(el("option", { value: "", text: withDefault, selected: !settings.layoutId }));
		const { mine, rest } = monitorId && monitorId !== CURRENT ? layoutGroups(monitorId) : { mine: [], rest: data.layouts };
		const add = (parent, l) => parent.append(el("option", { value: l.id, text: l.name, selected: l.id === settings.layoutId }));
		if (mine.length) {
			const g = el("optgroup", { label: "Layouts for this monitor" });
			mine.forEach((l) => add(g, l));
			s.append(g);
			if (rest.length) {
				const g2 = el("optgroup", { label: "Other layouts" });
				rest.forEach((l) => add(g2, l));
				s.append(g2);
			}
		} else rest.forEach((l) => add(s, l));
		if (settings.layoutId && !layoutById(settings.layoutId)) s.append(el("option", { value: settings.layoutId, text: "Deleted layout", selected: true }));
		return el("div", { class: "row" }, el("label", { class: "label", for: "layout", text: "Layout" }), s);
	}

	function zonePicker(label, allowMax) {
		const layout = layoutById(settings.layoutId);
		const map = el("div", { class: "map", role: "group", "aria-label": "Zone map" });
		if (layout) {
			layout.zones.forEach((z, i) => {
				map.append(el("button", {
					type: "button",
					"aria-pressed": String(settings.zoneId === z.id),
					"aria-label": `Zone ${zoneName(layout, z)}`,
					style: `left:${z.x * 100}%;top:${z.y * 100}%;width:${z.width * 100}%;height:${z.height * 100}%`,
					text: String(i + 1),
					onclick: () => save({ zoneId: z.id }),
				}));
			});
		}
		const chosen = layout && layout.zones.find((z) => z.id === settings.zoneId);
		const info = settings.zoneId === MAX ? "Selected: maximize" : chosen ? `Selected: ${zoneName(layout, chosen)}` : layout ? "Click an area on the map" : "Choose a layout first";
		const extra = allowMax
			? el("button", { type: "button", class: "btn small", "aria-pressed": String(settings.zoneId === MAX), text: "Maximize", onclick: () => save({ zoneId: MAX }) })
			: null;
		return el("div", { class: "row top" }, el("div", { class: "label", text: label }),
			el("div", {}, map, el("div", { class: "inline", style: "margin-top:4px;justify-content:space-between" }, el("span", { class: "hint", text: info }), extra)));
	}

	function textRow(id, label, key, placeholder) {
		return el("div", { class: "row" }, el("label", { class: "label", for: id, text: label }),
			el("input", { type: "text", id, value: settings[key] || "", placeholder, onchange: (e) => save({ [key]: e.target.value || undefined }) }));
	}

	const DISPLAY_MODES = [["internal", "PC screen only"], ["clone", "Duplicate"], ["extend", "Extend"], ["external", "Second screen only"]];

	function displayHint() {
		return el("div", { class: "status", text: "Same modes as the Windows Win+P menu." });
	}

	function statusLine() {
		const f = data.settingsFile || {};
		return el("div", { class: "status" },
			f.path ? el("span", {}, "Settings file: ", f.path, " ", el("span", { class: "ok", text: "· found" })) : el("span", { class: "bad", text: f.error || "Waiting for SnapToZones settings…" }));
	}

	function render() {
		const root = $("root");
		const focusedId = document.activeElement && document.activeElement.id;
		root.replaceChildren();
		if (has("dial")) {
			root.append(selectRow("mode", "Dial mode", settings.mode || "zones", [["zones", "Pick a zone and place"], ["monitors", "Move window between monitors"]], (v) => save({ mode: v })));
		}
		if (has("target")) renderTarget(root);
		if (has("placement")) {
			root.append(monitorSelect(true), layoutSelect(settings.monitor), zonePicker("Zone", true), textRow("label", "Key label", "label", "Empty: zone number"));
		}
		if (has("dial") && settings.mode !== "monitors") {
			root.append(monitorSelect(true), layoutSelect(settings.monitor), zonePicker("Start zone", false),
				selectRow("longTouch", "Long touch", settings.longTouch || "maximize", [["maximize", "Maximize"], ["none", "Nothing"]], (v) => save({ longTouch: v })));
		}
		if (has("dial")) root.append(textRow("title", "Title", "title", "Empty: monitor name"));
		if (has("next")) {
			root.append(layoutSelect(undefined, "First layout of the window's monitor"),
				selectRow("direction", "Direction", settings.direction || "next", [["next", "Next zone"], ["previous", "Previous zone"]], (v) => save({ direction: v })),
				textRow("label", "Key label", "label", ""));
		}
		if (has("restore")) root.append(textRow("label", "Key label", "label", "Prev. size"));
		if (has("display")) {
			root.append(selectRow("mode", "Mode", settings.mode || "extend", DISPLAY_MODES, (v) => save({ mode: v })),
				textRow("label", "Key label", "label", "Empty: mode name"), displayHint());
		}
		if (has("displaytoggle")) {
			root.append(selectRow("modeA", "Mode 1", settings.modeA || "extend", DISPLAY_MODES, (v) => save({ modeA: v })),
				selectRow("modeB", "Mode 2", settings.modeB || "clone", DISPLAY_MODES, (v) => save({ modeB: v })),
				textRow("label", "Key label", "label", "Empty: current mode"), displayHint());
		}
		if (has("displaycycle")) {
			const ticked = Array.isArray(settings.modes) ? settings.modes : ["clone", "extend"];
			const boxes = DISPLAY_MODES.map(([v, t]) =>
				el("label", { class: "inline" },
					el("input", { type: "checkbox", id: `mode-${v}`, checked: ticked.includes(v), onchange: (e) => save({ modes: DISPLAY_MODES.map(([m]) => m).filter((m) => (m === v ? e.target.checked : ticked.includes(m))) }) }),
					el("span", { text: t })));
			root.append(el("div", { class: "row top" }, el("div", { class: "label", text: "Modes" }), el("div", {}, ...boxes,
					ticked.length < 2 ? el("div", { class: "hint", style: "color:#fbbf24", text: "Tick at least two modes." }) : null)),
				textRow("label", "Key label", "label", "Empty: current mode"), displayHint());
		}
		if (!has("display") && !has("displaytoggle") && !has("displaycycle")) root.append(statusLine());
		if (focusedId && $(focusedId)) $(focusedId).focus();
	}
})();
