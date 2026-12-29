/** Says whether the Stream Deck is there, and shows every key as it would be on it. */

import { connect } from "@bakingcore/sdk";
import { CONTRACT, type KeysEntry, type Status } from "../contract.ts";
import { Keys } from "../keys.ts";
import { language, text } from "./text.ts";

const baking = await connect();

function find<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`no #${id}`);
  return element as T;
}

document.documentElement.lang = text.keys === "Available keys" ? "en" : "fr";
find("keys-title").textContent = text.keys;
find("keys-note").textContent = text.keysNote;

const problem = find("problem");
async function attempt(action: () => Promise<unknown>): Promise<void> {
  problem.hidden = true;
  try {
    await action();
  } catch (error) {
    problem.textContent = text.failed(error instanceof Error ? error.message : String(error));
    problem.hidden = false;
  }
}

const install = find<HTMLButtonElement>("install");
install.addEventListener("click", () => void attempt(() => baking.call(`${CONTRACT}/install`)));

baking.watch<Status>(`${CONTRACT}/status`, (status) => {
  const { connected, installed, offered, listening, supported } = status;
  const [state, advice] = connected
    ? installed === offered
      ? [text.connected, text.connectedAdvice]
      : [text.outdated, text.outdatedAdvice]
    : !supported
      ? [text.unsupported, text.unsupportedAdvice]
      : !listening
        ? [text.taken, text.takenAdvice]
        : [text.absent, text.absentAdvice];
  find("state").textContent = state;
  find("advice").textContent = advice;
  install.hidden = !supported || !listening || (connected && installed === offered);
  install.textContent = connected ? text.update : text.install;
});

const pictures = new Map<string, HTMLImageElement>();
const keys: Keys = new Keys(
  {
    watch: (item, plugin, listener) => baking.watch(item, listener, { for: plugin }),
    call: (item, input, plugin) => baking.call(item, input, { for: plugin }),
  },
  (changed) => {
    for (const id of changed) paint(id);
  },
);

function paint(id: string): void {
  const picture = pictures.get(id);
  if (picture) picture.src = keys.image(id, language);
}

baking.extensions<KeysEntry>(`${CONTRACT}/keys`, (entries) => {
  keys.setEntries(entries);
  pictures.clear();
  find("groups").replaceChildren(
    ...keys.groups(language).flatMap((group) => {
      const title = document.createElement("h3");
      title.textContent = group.name;
      const list = document.createElement("div");
      list.className = "keys";
      list.append(...group.keys.map(({ id, title }) => createKey(id, title)));
      return [title, list];
    }),
  );
});

function createKey(id: string, title: string): HTMLElement {
  const picture = document.createElement("img");
  picture.alt = "";
  pictures.set(id, picture);
  paint(id);
  const name = document.createElement("span");
  name.textContent = title;
  const canPress = keys.canPress(id);
  const key = document.createElement(canPress ? "button" : "div");
  key.className = "key";
  key.append(picture, name);
  if (canPress) key.addEventListener("click", () => void attempt(() => keys.press(id)));
  return key;
}
