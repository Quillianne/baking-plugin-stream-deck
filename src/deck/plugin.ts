/** The half that Elgato's software runs. It shows what the other half draws. */

import streamDeck, {
  SingletonAction,
  type DidReceiveSettingsEvent,
  type KeyAction,
  type KeyDownEvent,
  type WillAppearEvent,
  type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { ToDeck } from "../protocol.ts";
import { Bridge } from "./bridge.ts";

/** Kept by Elgato's software for each key. */
type Settings = {
  /** Such as `baking.cast/pause`. */
  key?: string;
};

const OFF = "imgs/off.svg";
const OUTDATED = "imgs/outdated.svg";

const placed = new Map<string, { action: KeyAction<Settings>; key: string | undefined }>();
const images = new Map<string, string>();
/** The presses that BakingCore did not answer yet. */
const pressed = new Map<number, KeyAction<Settings>>();
let lastPress = 0;
let groups: unknown = [];

function log(error: unknown): void {
  streamDeck.logger.error(String(error));
}

const bridge = new Bridge({
  version: streamDeck.info.plugin.version,
  language: streamDeck.info.application.language,
  receive,
  stateChanged: (state) => {
    streamDeck.logger.info(`BakingCore: ${state}`);
    images.clear();
    pressed.clear();
    if (state === "on") show();
    else groups = [];
    for (const { action, key } of placed.values()) draw(action, key);
    tellInspector();
  },
});

function receive(message: ToDeck): void {
  if (message.type === "groups") {
    groups = message.groups;
    tellInspector();
  } else if (message.type === "draw") {
    images.set(message.key, message.image);
    for (const { action, key } of placed.values()) if (key === message.key) draw(action, key);
  } else if (message.type === "pressed") {
    const action = pressed.get(message.id);
    pressed.delete(message.id);
    if (message.error !== undefined && action) {
      streamDeck.logger.warn(message.error);
      action.showAlert().catch(log);
    }
  }
}

/** Without an image, a key shows the one of the manifest. */
function draw(action: KeyAction<Settings>, key: string | undefined): void {
  const image =
    key === undefined
      ? undefined
      : bridge.state === "on"
        ? images.get(key)
        : bridge.state === "off"
          ? OFF
          : OUTDATED;
  if (bridge.state === "on" && key !== undefined && image === undefined) return;
  action.setImage(image).catch(log);
}

function show(): void {
  const keys = new Set([...placed.values()].flatMap(({ key }) => (key === undefined ? [] : [key])));
  for (const key of images.keys()) if (!keys.has(key)) images.delete(key);
  bridge.send({ type: "show", keys: [...keys] });
}

function place(action: KeyAction<Settings>, { key }: Settings): void {
  placed.set(action.id, { action, key: key || undefined });
  show();
  draw(action, key || undefined);
}

function tellInspector(): void {
  streamDeck.ui.sendToPropertyInspector({ state: bridge.state, groups: groups as never }).catch(log);
}

class BakingKey extends SingletonAction<Settings> {
  override readonly manifestId = "com.quillianne.bakingrl.key";

  override onWillAppear({ action, payload }: WillAppearEvent<Settings>): void {
    if (action.isKey()) place(action, payload.settings);
  }

  override onWillDisappear({ action }: WillDisappearEvent<Settings>): void {
    placed.delete(action.id);
    show();
  }

  override onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent<Settings>): void {
    if (action.isKey()) place(action, payload.settings);
  }

  override async onKeyDown({ action, payload }: KeyDownEvent<Settings>): Promise<void> {
    const { key } = payload.settings;
    const id = ++lastPress;
    if (key && bridge.send({ type: "press", key, id })) pressed.set(id, action);
    else await action.showAlert();
  }

  override onSendToPlugin(): void {
    tellInspector();
  }
}

streamDeck.actions.registerAction(new BakingKey());
await streamDeck.connect();
bridge.start();
