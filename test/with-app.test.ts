/** Both halves, with the real BakingCore, a simulated match and a stand-in for Elgato's software. */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { FakeElgato } from "./fake-elgato.ts";

const program = process.env.BAKING;
const options = { skip: program ? false : "set BAKING to the path of `baking`", timeout: 60_000 };
const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url));

async function openApp(context: TestContext) {
  assert.ok(program);
  const home = await mkdtemp(join(tmpdir(), "deck-home-"));
  const command = ["dev", folder(".."), folder("plugin"), "--scenario", "spectator", "--port", "4821"];
  const app = spawn(program, command, {
    env: { ...process.env, HOME: home, USERPROFILE: home },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const close = async () => {
    if (app.exitCode !== null) return;
    app.kill("SIGINT");
    await once(app, "exit");
  };
  context.after(async () => {
    await close();
    await rm(home, { recursive: true });
  });
  return close;
}

test("the keys live with the match, whatever starts first", options, async (context) => {
  const elgato = await FakeElgato.start("fr");
  context.after(() => elgato.stop());
  elgato.place("a", { key: "test.keys/count" });
  elgato.place("b", { key: "baking.stream-deck/score" });
  elgato.place("c");
  await elgato.until(() => elgato.image("a") === "imgs/off.svg");

  const close = await openApp(context);
  await elgato.until(() => elgato.image("a").includes(">0<"));
  assert.match(elgato.image("a"), />appuis</);
  await elgato.until(() => />\d+ - \d+</.test(elgato.image("b")));

  elgato.press("a");
  await elgato.until(() => elgato.image("a").includes(">1<"));

  elgato.openSettings("c");
  await elgato.until(() => (elgato.inspector?.groups.length ?? 0) >= 3);
  assert.deepEqual(elgato.inspector?.groups.map(({ name }) => name), ["Match", "Boost", "Test keys"]);
  elgato.choose("c", { key: "baking.stream-deck/boostBlue1" });
  await elgato.until(() => /font-weight="bold"[^>]*>\d+</.test(elgato.image("c")));

  // The same key twice, and one that fails.
  elgato.place("d", { key: "test.keys/count" });
  await elgato.until(() => elgato.image("d").includes(">1<"));
  elgato.choose("d", { key: "test.keys/fail" });
  await elgato.until(() => elgato.image("d").includes(">Fail<"));
  elgato.press("d");
  await elgato.until(() => elgato.alerts.includes("d"));

  await close();
  await elgato.until(() => elgato.image("a") === "imgs/off.svg");
  elgato.press("a");
  await elgato.until(() => elgato.alerts.includes("a"));
});
