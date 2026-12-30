import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, drawKey, imageOf, readable } from "../src/draw.ts";

const drawing = { language: "fr", displayOnly: false };
const linesOf = (svg: string) => [...svg.matchAll(/>([^<>]+)<\/text>/g)].map(([, line]) => line);
const sizesOf = (svg: string) => [...svg.matchAll(/font-size="(\d+)"/g)].map(([, size]) => Number(size));

test("writes in the language of the Stream Deck, or in English", () => {
  const look = { title: { en: "Resume", fr: "Reprendre" } };
  assert.deepEqual(linesOf(drawKey(look, drawing)), ["Reprendre"]);
  assert.deepEqual(linesOf(drawKey(look, { ...drawing, language: "fr_CA" })), ["Reprendre"]);
  assert.deepEqual(linesOf(drawKey(look, { ...drawing, language: "de" })), ["Resume"]);
});

test("a word of eleven letters stays whole", () => {
  assert.deepEqual(linesOf(drawKey({ title: "Automatique" }, drawing)), ["Automatique"]);
});

test("makes a long name smaller, then cuts it", () => {
  const [short] = sizesOf(drawKey({ title: "Zoé" }, drawing));
  const [long] = sizesOf(drawKey({ title: "Croissantissime" }, drawing));
  assert.ok(short && long && long < short);
  const [cut] = linesOf(drawKey({ title: "WWWWWWWWWWWWWWWWWWWWWWWW" }, drawing));
  assert.match(cut ?? "", /^W+…$/);
});

test("survives any name", () => {
  const title = `<a> & "b"\u0000\ud800\n日本語 👩‍🚀`;
  const svg = drawKey({ title }, drawing);
  assert.doesNotMatch(svg, /<a>|[\u0000\ud800]/);
  assert.ok(imageOf({ title }, drawing).startsWith("data:image/svg+xml,"));
  assert.ok(drawKey({ title: "" }, drawing));
});

test("dark colors of teams stay readable", () => {
  for (const color of ["#0c2340", "#1873ff", "#c26418", "#000000"]) {
    assert.ok(contrast(readable(color, "#231d1a"), "#231d1a") >= 5, color);
  }
});

test("a lit key takes the color as its background, unless it is disabled", () => {
  const look = { title: "Brioche", color: "#1873ff", lit: true };
  assert.match(drawKey(look, drawing), /<rect[^>]*fill="#1873ff"/);
  assert.doesNotMatch(drawKey({ ...look, disabled: true }, drawing), /<rect[^>]*fill="#1873ff"/);
});

test("an image of the plugin replaces the drawing, and nothing gives an empty key", () => {
  const image = "data:image/png;base64,AAAA";
  assert.equal(imageOf({ title: "x", image }, drawing), image);
  assert.deepEqual(linesOf(drawKey(null, drawing)), []);
});
