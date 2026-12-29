/** Every key that the plugins offer, and how each one looks now. */

import type { ExtensionEntry, Stop } from "@bakingcore/sdk";
import { say, type KeysEntry, type Look, type Text } from "./contract.ts";
import { imageOf } from "./draw.ts";

/** The parts of BakingCore used here, on behalf of the plugin that has the key. */
export interface Outside {
  watch(item: string, plugin: string, listener: (value: unknown) => void): Stop;
  call(item: string, input: unknown, plugin: string): Promise<unknown>;
}

interface Key {
  id: string;
  plugin: string;
  /** Its name in the plugin. */
  name: string;
  title: Text;
  group: Text;
  state: string;
  press: string | undefined;
}

export interface Group {
  name: string;
  keys: { id: string; title: string }[];
}

const GONE: Look = {
  title: { en: "Missing", fr: "Absente" },
  subtitle: { en: "Its plugin is off", fr: "Son plugin est arrêté" },
  disabled: true,
};

export class Keys {
  readonly #outside: Outside;
  readonly #changed: (keys: string[]) => void;
  #keys = new Map<string, Key>();
  /** What is watched, by plugin and item. */
  readonly #watched = new Map<string, { stop: Stop; value: unknown }>();

  /** `changed` receives the keys whose look may have changed. */
  constructor(outside: Outside, changed: (keys: string[]) => void) {
    this.#outside = outside;
    this.#changed = changed;
  }

  /** The plugins that are on, at each change. */
  setEntries(entries: ExtensionEntry<KeysEntry>[]): void {
    const before = this.#keys;
    this.#keys = new Map();
    for (const { plugin, pluginName, entry } of entries) {
      for (const { id: name, title, displayOnly } of entry.keys) {
        const id = `${plugin}/${name}`;
        if (this.#keys.has(id)) continue;
        this.#keys.set(id, {
          id,
          plugin,
          name,
          title,
          group: entry.group ?? pluginName,
          state: entry.state,
          press: displayOnly ? undefined : entry.press,
        });
      }
    }
    this.#follow();
    this.#changed([...new Set([...before.keys(), ...this.#keys.keys()])]);
  }

  groups(language: string): Group[] {
    const groups = new Map<string, Group>();
    for (const { id, plugin, title, group } of this.#keys.values()) {
      const name = say(group, language);
      const place = `${plugin} ${name}`;
      const found = groups.get(place) ?? { name, keys: [] };
      groups.set(place, found);
      found.keys.push({ id, title: say(title, language) });
    }
    return [...groups.values()];
  }

  image(id: string, language: string): string {
    const key = this.#keys.get(id);
    if (!key) return imageOf(GONE, { language, displayOnly: true });
    const looks = this.#watched.get(watchedBy(key))?.value;
    // Until the plugin says more, at least show which key it is.
    const look = looks === undefined ? { title: key.title, disabled: true } : readLook(looks, key.name);
    return imageOf(look, { language, displayOnly: key.press === undefined });
  }

  canPress(id: string): boolean {
    return this.#keys.get(id)?.press !== undefined;
  }

  async press(id: string): Promise<void> {
    const key = this.#keys.get(id);
    if (!key) throw new Error("the plugin of this key is off");
    if (key.press) await this.#outside.call(key.press, { key: key.name }, key.plugin);
  }

  #follow(): void {
    const wanted = new Map([...this.#keys.values()].map((key) => [watchedBy(key), key]));
    for (const [place, { stop }] of this.#watched) {
      if (!wanted.has(place)) {
        stop();
        this.#watched.delete(place);
      }
    }
    for (const [place, { state, plugin }] of wanted) {
      if (this.#watched.has(place)) continue;
      const watched = { stop: () => {}, value: undefined as unknown };
      this.#watched.set(place, watched);
      watched.stop = this.#outside.watch(state, plugin, (value) => {
        const before = watched.value;
        watched.value = value;
        const changed = [...this.#keys.values()].filter(
          (key) => watchedBy(key) === place && !isSame(before, value, key.name),
        );
        if (changed.length > 0) this.#changed(changed.map(({ id }) => id));
      });
    }
  }
}

const watchedBy = ({ plugin, state }: Key) => `${plugin} ${state}`;

function isSame(before: unknown, after: unknown, name: string): boolean {
  return before !== undefined && JSON.stringify(readLook(before, name)) === JSON.stringify(readLook(after, name));
}

/** The contract of the other plugin says what it publishes, so nothing is certain here. */
function readLook(looks: unknown, name: string): Look | null {
  if (!isObject(looks) || !Object.hasOwn(looks, name)) return null;
  const look = looks[name];
  if (!isObject(look)) return null;
  const { title, subtitle, color, lit, disabled, image } = look;
  return {
    title: isText(title) ? title : "",
    ...(isText(subtitle) && { subtitle }),
    ...(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) && { color }),
    ...(lit === true && { lit }),
    ...(disabled === true && { disabled }),
    ...(typeof image === "string" && /^data:image\/(png|jpeg|svg\+xml)[;,]/.test(image) && { image }),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isText(value: unknown): value is Text {
  return (
    typeof value === "string" ||
    (isObject(value) &&
      typeof value.en === "string" &&
      Object.values(value).every((text) => typeof text === "string"))
  );
}
