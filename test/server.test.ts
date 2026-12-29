import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { Bridge, type State } from "../src/deck/bridge.ts";
import type { ToDeck } from "../src/protocol.ts";
import { Server } from "../src/server.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function setUp(context: TestContext) {
  let count = 0;
  const keys = {
    groups: () => [],
    image: (key: string) => `${key} ${count}`,
    press: async (key: string) => {
      if (key === "bad") throw new Error("not now");
    },
  };
  const server = new Server(keys, () => {});
  await server.listen([0]);
  context.after(() => server.close());
  const change = (key: string) => {
    count++;
    server.looksChanged([key]);
  };
  return { server, change, port: server.port ?? 0 };
}

function link(context: TestContext, ports: number[]) {
  const received: ToDeck[] = [];
  const states: State[] = [];
  const bridge = new Bridge({
    version: "1.0.0.0",
    language: "fr",
    ports,
    receive: (message) => received.push(message),
    stateChanged: (state) => states.push(state),
  });
  bridge.start();
  context.after(() => bridge.stop());
  return { bridge, received, states };
}

test("a site cannot connect", async (context) => {
  const { port } = await setUp(context);
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: "https://example.com" });
  const [error] = (await once(socket, "error")) as [Error];
  assert.match(error.message, /401/);
});

test("finds BakingCore behind a port that something else uses", async (context) => {
  const other = createServer((socket) => void socket.on("error", () => {}).end("no")).listen(0, "127.0.0.1");
  await once(other, "listening");
  context.after(() => other.close());
  const { server, port } = await setUp(context);
  const { states } = link(context, [(other.address() as AddressInfo).port, port]);
  await pause(300);
  assert.deepEqual(states, ["on"]);
  assert.equal(server.connected, "1.0.0.0");
});

test("draws only the keys of the device, ten times per second at most", async (context) => {
  const { change, port } = await setUp(context);
  const { bridge, received } = link(context, [port]);
  await pause(200);
  bridge.send({ type: "show", keys: ["a"] });
  await pause(50);
  for (let i = 0; i < 40; i++) {
    change("a");
    change("b");
    await pause(10);
  }
  await pause(150);
  const drawn = received.filter((message) => message.type === "draw");
  assert.ok(drawn.every(({ key }) => key === "a"));
  assert.ok(drawn.length >= 3 && drawn.length <= 8, `${drawn.length} drawings`);
  assert.equal(drawn.at(-1)?.image, "a 80");
});

test("says when a press failed", async (context) => {
  const { port } = await setUp(context);
  const { bridge, received } = link(context, [port]);
  await pause(200);
  bridge.send({ type: "press", key: "good", id: 1 });
  bridge.send({ type: "press", key: "bad", id: 2 });
  await pause(100);
  assert.deepEqual(received.slice(-2), [
    { type: "pressed", id: 1 },
    { type: "pressed", id: 2, error: "not now" },
  ]);
});

test("refuses an older half, and says so", async (context) => {
  const { server, port } = await setUp(context);
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  await once(socket, "open");
  socket.send(JSON.stringify({ type: "hello", protocol: 0, version: "0.0.1.0", language: "en" }));
  const [data] = await once(socket, "message");
  assert.deepEqual(JSON.parse(String(data)), { type: "outdated" });
  assert.equal(server.connected, "0.0.1.0");
  socket.terminate();
});
