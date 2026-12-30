/**
 * Draws a key as an SVG image.
 *
 * Elgato's software reads a small part of SVG only, and the image has to say where
 * each line of text goes. So only plain shapes are used, and the width of the text
 * is estimated here.
 */

import { say, type Look } from "./contract.ts";

const SIZE = 144;
const WIDTH = 128;
/** On every Windows and macOS. */
const FONT = "Arial";
const LINE = 1.08;

const COLORS = {
  action: "#231d1a",
  display: "#0b0908",
  border: "#3a322d",
  text: "#f6efe7",
  quiet: "#b9ada1",
  dark: "#14100d",
};

/** Thousandths of the size of the text, for bold Arial. The rest is wider. */
const WIDTHS: [string, number][] = [
  ["'", 238],
  [" ,./\\Iijl|’", 278],
  ["!-()[]:;ft`", 333],
  ["*r{}", 389],
  ['"', 474],
  ["#$0123456789_aceksvxyJ–", 556],
  ["z", 500],
  ["+<>=~^", 584],
  ["?FLTZbdghnopqu", 611],
  ["EPSVXY", 667],
  ["ABCDHKNRU&", 722],
  ["GOQw", 778],
  ["Mm%", 889],
  ["W@…", 1000],
];
const widths = new Map(WIDTHS.flatMap(([letters, width]) => [...letters].map((l) => [l, width])));

function widthOf(text: string, size: number): number {
  let total = 0;
  for (const letter of text.normalize("NFD")) {
    if (/\p{M}/u.test(letter)) continue;
    total += widths.get(letter) ?? ((letter.codePointAt(0) ?? 0) < 0x1100 ? 722 : 1000);
  }
  return (total * size) / 1000;
}

function wrap(text: string, size: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && widthOf(`${last} ${word}`, size) <= WIDTH) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

function shorten(text: string, size: number): string {
  if (widthOf(text, size) <= WIDTH) return text;
  const letters = [...text];
  while (letters.length > 1 && widthOf(`${letters.join("").trimEnd()}…`, size) > WIDTH) letters.pop();
  return `${letters.join("").trimEnd()}…`;
}

interface Block {
  lines: string[];
  size: number;
}

/** The largest size at which the text fits, or a shortened text at the smallest. */
function fit(text: string, largest: number, smallest: number, most: number): Block {
  for (let size = largest; size >= smallest; size -= 2) {
    const lines = wrap(text, size);
    if (lines.length <= most && lines.every((line) => widthOf(line, size) <= WIDTH)) {
      return { lines, size };
    }
  }
  const lines = wrap(text, smallest);
  const kept = [...lines.slice(0, most - 1), lines.slice(most - 1).join(" ")];
  return { lines: kept.map((line) => shorten(line, smallest)), size: smallest };
}

/** Names come from players, who can put anything in them. */
function clean(text: string): string {
  return text.replace(/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\uFFFE\uFFFF]/gu, " ").replace(/\s+/g, " ").trim();
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

type Rgb = [number, number, number];

function parse(color: string): Rgb {
  const value = Number.parseInt(color.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

const format = (rgb: Rgb) =>
  `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;

function luminance(rgb: Rgb): number {
  const [red, green, blue] = rgb.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(one: string, other: string): number {
  const [low, high] = [luminance(parse(one)), luminance(parse(other))].sort((a, b) => a - b) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
}

/** The colors of the teams are made for the game, and can be too dark for a text. */
export function readable(color: string, background: string): string {
  const from = parse(color);
  for (let share = 0; share < 1; share += 0.05) {
    const lighter = format(from.map((part) => part + (255 - part) * share) as Rgb);
    if (contrast(lighter, background) >= 5) return lighter;
  }
  return "#ffffff";
}

export interface Drawing {
  language: string;
  /** Nothing happens when it is pressed. */
  displayOnly: boolean;
}

export function drawKey(look: Look | null, { language, displayOnly }: Drawing): string {
  const parts: string[] = [];
  if (!look) {
    parts.push(rectangle(0, "#000000"));
  } else {
    const color = look.color ?? COLORS.text;
    const isLit = look.lit === true && !look.disabled;
    const background = isLit ? color : displayOnly ? COLORS.display : COLORS.action;
    const onColor =
      contrast(COLORS.dark, background) >= contrast("#ffffff", background) ? COLORS.dark : "#ffffff";
    if (displayOnly && !isLit) {
      parts.push(rectangle(0, COLORS.border), rectangle(2, background));
    } else {
      parts.push(rectangle(0, background));
    }

    const subtitle = clean(say(look.subtitle ?? "", language));
    const small = subtitle ? fit(subtitle, 22, 20, 2) : undefined;
    const large = fit(clean(say(look.title, language)), 46, 20, small?.lines.length === 2 ? 1 : 2);
    const heights = [large, small].map((block) => (block ? block.lines.length * block.size * LINE : 0));
    const gap = small ? 8 : 0;
    let top = (SIZE - (heights[0] ?? 0) - (heights[1] ?? 0) - gap) / 2;

    const opacity = look.disabled ? 0.4 : 1;
    const write = ({ lines, size }: Block, fill: string, weight: string) => {
      for (const line of lines) {
        const y = (top + size * 0.88).toFixed(1);
        parts.push(
          `<text x="${SIZE / 2}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" text-anchor="middle" fill="${fill}" fill-opacity="${opacity}">${escape(line)}</text>`,
        );
        top += size * LINE;
      }
    };
    write(large, isLit ? onColor : readable(color, background), "bold");
    top += gap;
    if (small) write(small, isLit ? onColor : COLORS.quiet, "normal");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${parts.join("")}</svg>`;
}

/** The keys have round corners already. */
function rectangle(inset: number, fill: string): string {
  const side = SIZE - 2 * inset;
  return `<rect x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${inset ? 18 : 0}" fill="${fill}"/>`;
}

/** As an address, for Elgato's software and for a page. */
export function imageOf(look: Look | null, drawing: Drawing): string {
  return look?.image ?? `data:image/svg+xml,${encodeURIComponent(drawKey(look, drawing))}`;
}
