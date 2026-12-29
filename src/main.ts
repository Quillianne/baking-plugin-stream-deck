import { fileURLToPath } from "node:url";
import { connect } from "@bakingcore/sdk";
import { CONTRACT, type KeysEntry, type Status } from "./contract.ts";
import { install, isSupported } from "./install.ts";
import { Keys } from "./keys.ts";
import { matchKeys } from "./match-keys.ts";
import { Server } from "./server.ts";

/** Written by `build.js`. */
declare const DECK_VERSION: string;
declare const DECK_FILE: string;

const baking = await connect();

function report(error: Error): void {
  baking.log.error(error.message);
}

const keys: Keys = new Keys(
  {
    watch: (item, plugin, listener) => baking.watch(item, listener, { for: plugin }),
    call: (item, input, plugin) => baking.call(item, input, { for: plugin }),
  },
  (changed) => server.looksChanged(changed),
);
const server = new Server(keys, publishStatus);

function publishStatus(): void {
  const installed = server.connected;
  const status: Status = {
    connected: installed !== null,
    installed,
    offered: DECK_VERSION,
    listening: server.port !== null,
    supported: isSupported,
  };
  baking.publish(`${CONTRACT}/status`, status).catch(report);
}

let published = "";
function publishMatch(looks: ReturnType<typeof matchKeys>): void {
  const text = JSON.stringify(looks);
  if (text === published) return;
  published = text;
  baking.publish(`${CONTRACT}/matchKeys`, looks).catch(report);
}

baking.handle(`${CONTRACT}/install`, () => install(fileURLToPath(new URL(DECK_FILE, import.meta.url))));
baking.onStop(() => server.close());

publishMatch(matchKeys(null));
baking.game.onState(({ match }) => publishMatch(matchKeys(match)), { maxRate: 10 });
baking.extensions<KeysEntry>(`${CONTRACT}/keys`, (entries) => {
  keys.setEntries(entries);
  server.listChanged();
});
try {
  await server.listen();
} catch (error) {
  baking.log.error(`Elgato's software cannot be reached, since every port is taken: ${String(error)}`);
}
publishStatus();
await baking.ready();
