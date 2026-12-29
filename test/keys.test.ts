import assert from "node:assert/strict";
import { test } from "node:test";
import type { KeysEntry } from "../src/contract.ts";
import { Keys } from "../src/keys.ts";

function setUp() {
  const watched = new Map<string, (value: unknown) => void>();
  const calls: unknown[] = [];
  const changes: string[][] = [];
  const keys = new Keys(
    {
      watch: (item, plugin, listener) => {
        watched.set(`${plugin} ${item}`, listener);
        return () => watched.delete(`${plugin} ${item}`);
      },
      call: async (...call) => calls.push(call),
    },
    (changed) => changes.push(changed),
  );
  const add = (...entries: [string, KeysEntry][]) =>
    keys.setEntries(
      entries.map(([plugin, entry]) => ({ plugin, pluginName: plugin.toUpperCase(), pluginVersion: "1.0.0", baseUrl: "/", entry })),
    );
  return { keys, watched, calls, changes, add, svg: (id: string) => decodeURIComponent(keys.image(id, "en")) };
}

const entry = (changes: Partial<KeysEntry> = {}): KeysEntry => ({
  state: "a.b@1/keys",
  press: "a.b@1/pressKey",
  keys: [{ id: "one", title: "One" }, { id: "two", title: "Two", displayOnly: true }],
  ...changes,
});

test("follows the plugins that come and go", () => {
  const { keys, watched, add, svg } = setUp();
  add(["a.b", entry()], ["a.b", entry({ group: "More", keys: [{ id: "three", title: "Three" }] })]);
  assert.deepEqual([...watched.keys()], ["a.b a.b@1/keys"]);
  assert.deepEqual(keys.groups("en").map(({ name }) => name), ["A.B", "More"]);
  // Nothing was published yet.
  assert.match(svg("a.b/one"), />One</);
  watched.get("a.b a.b@1/keys")?.({ one: { title: "Hello" }, two: null });
  assert.match(svg("a.b/one"), />Hello</);
  assert.doesNotMatch(svg("a.b/two"), /<text/);
  add();
  assert.equal(watched.size, 0);
  assert.match(svg("a.b/one"), /Missing/);
});

test("only tells which keys changed", () => {
  const { watched, add, changes } = setUp();
  add(["a.b", entry()]);
  const publish = watched.get("a.b a.b@1/keys");
  publish?.({ one: { title: "1" }, two: { title: "2" } });
  changes.length = 0;
  publish?.({ one: { title: "1" }, two: { title: "3" } });
  publish?.({ one: { title: "1" }, two: { title: "3" } });
  assert.deepEqual(changes, [["a.b/two"]]);
});

test("presses on behalf of the plugin, and never a key that only shows", async () => {
  const { keys, calls, add } = setUp();
  add(["a.b", entry()]);
  await keys.press("a.b/one");
  await keys.press("a.b/two");
  assert.deepEqual(calls, [["a.b@1/pressKey", { key: "one" }, "a.b"]]);
  await assert.rejects(keys.press("a.b/none"));
});

test("ignores what does not look like a key", () => {
  const { watched, add, svg } = setUp();
  add(["a.b", entry()]);
  for (const value of [null, 3, [], { one: 4 }, { one: { title: 3, color: "red", image: "http://x" } }]) {
    watched.get("a.b a.b@1/keys")?.(value);
    assert.match(svg("a.b/one"), /^data:image\/svg/);
  }
});
