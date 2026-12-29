/** Waits for Elgato's software, and keeps its keys up to date. */

import type { IncomingMessage } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { Keys } from "./keys.ts";
import { HOST, PORTS, PROTOCOL, type FromDeck, type ToDeck } from "./protocol.ts";

/** Elgato asks for ten changes per second at most. */
const DRAWING_MS = 100;

export class Server {
  readonly #keys: Pick<Keys, "groups" | "image" | "press">;
  readonly #changed: () => void;
  readonly #decks = new Set<Deck>();
  #server: WebSocketServer | null = null;

  /** `changed` is called when a Stream Deck comes or goes. */
  constructor(keys: Pick<Keys, "groups" | "image" | "press">, changed: () => void) {
    this.#keys = keys;
    this.#changed = changed;
  }

  get port(): number | null {
    const address = this.#server?.address();
    return address && typeof address === "object" ? address.port : null;
  }

  /** Version of the other half, when it is there. */
  get connected(): string | null {
    return [...this.#decks].find(({ version }) => version !== null)?.version ?? null;
  }

  /** Fails when no port is free. */
  async listen(ports: number[] = PORTS): Promise<void> {
    let problem: unknown;
    for (const port of ports) {
      try {
        this.#server = await open(port);
      } catch (error) {
        problem = error;
        continue;
      }
      this.#server.on("connection", (socket) => this.#welcome(socket));
      return;
    }
    throw problem;
  }

  close(): void {
    for (const deck of this.#decks) deck.close();
    this.#server?.close();
    this.#server = null;
  }

  /** Other keys can be chosen. */
  listChanged(): void {
    for (const deck of this.#decks) deck.sendGroups();
  }

  looksChanged(keys: string[]): void {
    for (const deck of this.#decks) deck.draw(keys);
  }

  #welcome(socket: WebSocket): void {
    const deck = new Deck(socket, this.#keys, this.#changed);
    this.#decks.add(deck);
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      this.#decks.delete(deck);
      deck.close();
      this.#changed();
    });
  }
}

function open(port: number): Promise<WebSocketServer> {
  return new Promise((resolve, reject) => {
    const server = new WebSocketServer({
      host: HOST,
      port,
      maxPayload: 64 * 1024,
      // Browsers always give the site that a page comes from. No site may use this.
      verifyClient: ({ req }: { req: IncomingMessage }) => req.headers.origin === undefined,
    });
    server.once("error", reject);
    server.once("listening", () => {
      server.off("error", reject);
      server.on("error", () => {});
      resolve(server);
    });
  });
}

class Deck {
  version: string | null = null;
  readonly #socket: WebSocket;
  readonly #keys: Pick<Keys, "groups" | "image" | "press">;
  readonly #changed: () => void;
  #language = "en";
  /** The keys on the device, with their last image. */
  #shown = new Map<string, string | null>();
  readonly #toDraw = new Set<string>();
  #timer: NodeJS.Timeout | null = null;
  #accepted = false;

  constructor(socket: WebSocket, keys: Pick<Keys, "groups" | "image" | "press">, changed: () => void) {
    this.#socket = socket;
    this.#keys = keys;
    this.#changed = changed;
    socket.on("message", (data) => {
      let message: FromDeck;
      try {
        message = JSON.parse(String(data)) as FromDeck;
        this.#receive(message);
      } catch {
        socket.close(1007);
      }
    });
  }

  close(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    this.#accepted = false;
    this.#socket.close();
  }

  sendGroups(): void {
    if (this.#accepted) this.#send({ type: "groups", groups: this.#keys.groups(this.#language) });
  }

  draw(keys: Iterable<string>): void {
    if (!this.#accepted) return;
    for (const key of keys) if (this.#shown.has(key)) this.#toDraw.add(key);
    if (this.#timer === null) this.#drawNow();
  }

  #drawNow(): void {
    this.#timer = null;
    if (this.#toDraw.size === 0) return;
    for (const key of this.#toDraw) {
      const image = this.#keys.image(key, this.#language);
      if (this.#shown.get(key) === image) continue;
      this.#shown.set(key, image);
      this.#send({ type: "draw", key, image });
    }
    this.#toDraw.clear();
    // What changes in the meantime is drawn together, at its last value.
    this.#timer = setTimeout(() => this.#drawNow(), DRAWING_MS);
  }

  #receive(message: FromDeck): void {
    if (message.type === "hello") {
      this.version = String(message.version);
      this.#language = String(message.language);
      this.#accepted = message.protocol === PROTOCOL;
      this.#send({ type: this.#accepted ? "welcome" : "outdated" });
      this.sendGroups();
      this.#changed();
    } else if (!this.#accepted) {
      return;
    } else if (message.type === "show") {
      const before = this.#shown;
      this.#shown = new Map(message.keys.map((key) => [String(key), before.get(key) ?? null]));
      this.draw([...this.#shown].filter(([, image]) => image === null).map(([key]) => key));
    } else if (message.type === "press") {
      void this.#press(message);
    }
  }

  async #press({ key, id }: { key: string; id: number }): Promise<void> {
    try {
      await this.#keys.press(key);
      this.#send({ type: "pressed", id });
    } catch (error) {
      this.#send({ type: "pressed", id, error: error instanceof Error ? error.message : String(error) });
    }
  }

  #send(message: ToDeck): void {
    if (this.#socket.readyState === this.#socket.OPEN) this.#socket.send(JSON.stringify(message));
  }
}
