/**
 * What the two halves say to each other, as JSON in a WebSocket of this computer.
 *
 * The half in Elgato's software is updated by hand, by the user. So it only shows
 * images and says which key was pressed: everything else is decided on this side.
 */

import type { Group } from "./keys.ts";

/** Goes up when an older half could not work any more. */
export const PROTOCOL = 1;
export const HOST = "127.0.0.1";
/** The first free one. Windows sometimes reserves ports by itself. */
export const PORTS = [17650, 17651, 17652, 17653, 17654];

export type FromDeck =
  /** Comes first. */
  | { type: "hello"; protocol: number; version: string; language: string }
  /** The keys on the device now. */
  | { type: "show"; keys: string[] }
  | { type: "press"; key: string; id: number };

export type ToDeck =
  | { type: "welcome" }
  /** The other half has to be updated. */
  | { type: "outdated" }
  /** What the user can choose. */
  | { type: "groups"; groups: Group[] }
  | { type: "draw"; key: string; image: string }
  | { type: "pressed"; id: number; error?: string };
