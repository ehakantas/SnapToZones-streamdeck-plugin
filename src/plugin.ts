import streamDeck from "@elgato/streamdeck";

import { displayCycleAction, displayModeAction, displayToggleAction } from "./actions/display-mode";
import { NextZoneAction } from "./actions/next-zone";
import { RestoreSizeAction } from "./actions/restore-size";
import { SnapToZoneAction } from "./actions/snap-to-zone";
import { ZoneDialAction } from "./actions/zone-dial";
import { snapService } from "./snap-service";
import { enablePerMonitorDpi } from "./win/win32";

streamDeck.logger.setLevel("info");

// Work in physical pixels on every monitor, like SnapToZones (PerMonitorV2), so zone rectangles match.
enablePerMonitorDpi();

// Read SnapToZones' settings.json (read-only) and follow its changes.
snapService.start();
const { path, error } = snapService.source.status;
streamDeck.logger.info(path ? `Using SnapToZones settings: ${path}` : `SnapToZones settings: ${error}`);

streamDeck.actions.registerAction(new SnapToZoneAction());
streamDeck.actions.registerAction(new NextZoneAction());
streamDeck.actions.registerAction(new RestoreSizeAction());
streamDeck.actions.registerAction(new ZoneDialAction());
streamDeck.actions.registerAction(displayModeAction);
streamDeck.actions.registerAction(displayToggleAction);
streamDeck.actions.registerAction(displayCycleAction);

streamDeck.connect();
