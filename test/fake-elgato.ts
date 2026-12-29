/** Stands in for Elgato's software: runs the real plugin, and has a device with keys. */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";

const UUID = "com.quillianne.bakingrl";
const built = fileURLToPath(new URL(`../dist/deck/${UUID}.sdPlugin`, import.meta.url));

type Settings = { key?: string };
type Message = { event: string; context?: string; payload?: Record<string, unknown> };

export class FakeElgato {
  /** The last image of each key. */
  readonly images = new Map<string, string>();
  readonly alerts: string[] = [];
  /** What the settings page received last. */
  inspector: { state: string; groups: { name: string; keys: { id: string; title: string }[] }[] } | null = null;
  readonly #settings = new Map<string, Settings>();
  readonly #waiting = new Set<() => void>();
  #socket: WebSocket | undefined;
  #stop: () => Promise<void> = async () => {};

  static async start(language = "en"): Promise<FakeElgato> {
    const elgato = new FakeElgato();
    // The plugin writes its log next to itself.
    const folder = await mkdtemp(join(tmpdir(), "elgato-"));
    await cp(built, folder, { recursive: true });
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    await once(server, "listening");
    const info = {
      application: { font: "Arial", language, platform: "windows", platformVersion: "11", version: "7.1.0" },
      colors: {},
      devicePixelRatio: 1,
      devices: [{ id: "device", name: "Test", size: { columns: 5, rows: 3 }, type: 0 }],
      plugin: { uuid: UUID, version: "0.1.0.0" },
    };
    const port = String((server.address() as AddressInfo).port);
    const plugin = spawn(
      process.execPath,
      ["bin/plugin.js", "-port", port, "-pluginUUID", "plugin", "-registerEvent", "registerPlugin", "-info", JSON.stringify(info)],
      { cwd: folder, stdio: ["ignore", "ignore", "inherit"] },
    );
    elgato.#stop = async () => {
      plugin.kill();
      if (plugin.exitCode === null && plugin.signalCode === null) await once(plugin, "exit");
      server.close();
      await rm(folder, { recursive: true });
    };
    const [socket] = (await once(server, "connection")) as [WebSocket];
    elgato.#socket = socket;
    socket.on("message", (data) => elgato.#receive(JSON.parse(String(data)) as Message));
    await elgato.until(() => elgato.#registered);
    elgato.#send({ event: "deviceDidConnect", device: "device", deviceInfo: info.devices[0] });
    return elgato;
  }

  #registered = false;

  stop(): Promise<void> {
    return this.#stop();
  }

  /** Puts a key on the device. */
  place(context: string, settings: Settings = {}): void {
    this.#settings.set(context, settings);
    this.#about(context, "willAppear");
  }

  remove(context: string): void {
    this.#about(context, "willDisappear");
    this.images.delete(context);
  }

  /** As the settings page does. */
  choose(context: string, settings: Settings): void {
    this.#settings.set(context, settings);
    this.#about(context, "didReceiveSettings");
  }

  press(context: string): void {
    this.#about(context, "keyDown");
    this.#about(context, "keyUp");
  }

  openSettings(context: string): void {
    this.#about(context, "propertyInspectorDidAppear");
    this.#send({ ...this.#base(context), event: "sendToPlugin", payload: { ask: "groups" } });
  }

  /** The SVG of a key, or the name of a file of the plugin. */
  image(context: string): string {
    const image = this.images.get(context) ?? "";
    return image.startsWith("data:") ? decodeURIComponent(image) : image;
  }

  async until(condition: () => boolean, what = condition.toString()): Promise<void> {
    if (condition()) return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`never happened: ${what}`)), 15_000);
      const check = () => {
        if (!condition()) return;
        clearTimeout(timer);
        this.#waiting.delete(check);
        resolve();
      };
      this.#waiting.add(check);
    });
  }

  #receive({ event, context = "", payload }: Message): void {
    if (event === "registerPlugin") this.#registered = true;
    else if (event === "setImage") this.images.set(context, String(payload?.image ?? ""));
    else if (event === "showAlert") this.alerts.push(context);
    else if (event === "sendToPropertyInspector") this.inspector = payload as never;
    for (const check of this.#waiting) check();
  }

  #base(context: string) {
    return { action: `${UUID}.key`, context, device: "device" };
  }

  #about(context: string, event: string): void {
    this.#send({
      ...this.#base(context),
      event,
      payload: {
        controller: "Keypad",
        coordinates: { column: 0, row: 0 },
        isInMultiAction: false,
        resources: {},
        settings: this.#settings.get(context) ?? {},
        state: 0,
      },
    });
  }

  #send(message: object): void {
    this.#socket?.send(JSON.stringify(message));
  }
}
