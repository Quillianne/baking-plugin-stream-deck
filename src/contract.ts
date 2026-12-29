/** What the plugins declare and publish for their keys. See `contracts/stream-deck.json`. */

export const CONTRACT = "baking.stream-deck@1";

/** One text, or one per language with at least English. */
export type Text = string | ({ en: string } & Record<string, string>);

/** An entry added to `baking.stream-deck@1/keys`. */
export interface KeysEntry {
  group?: Text;
  state: string;
  press?: string;
  keys: { id: string; title: Text; displayOnly?: boolean }[];
}

/** How a key looks now. */
export interface Look {
  title: Text;
  subtitle?: Text;
  color?: string;
  lit?: boolean;
  disabled?: boolean;
  image?: string;
}

/** Published by each plugin. Null for a key that has nothing to show. */
export type Looks = Record<string, Look | null>;

export interface Status {
  connected: boolean;
  installed: string | null;
  offered: string;
  listening: boolean;
  supported: boolean;
}

/** The text in the closest language, or in English. */
export function say(text: Text, language: string): string {
  if (typeof text === "string") return text;
  return text[language] ?? text[language.split(/[-_]/)[0] ?? ""] ?? text.en;
}
