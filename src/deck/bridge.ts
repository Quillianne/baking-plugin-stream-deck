/** The link with BakingCore, which may start before or after Elgato's software. */

import WebSocket from "ws";
import { HOST, PORTS, PROTOCOL, type FromDeck, type ToDeck } from "../protocol.ts";

const RETRY_MS = 2000;
/** Another program may use one of the ports, and never answer. */
const ANSWER_MS = 2000;

export type State = "off" | "outdated" | "on";

export interface Options {
  version: string;
  language: string;
  receive(message: ToDeck): void;
  stateChanged(state: State): void;
  ports?: number[];
}

export class Bridge {
  readonly #options: Options;
  readonly #ports: number[];
  #next = 0;
  #socket: WebSocket | null = null;
  #timer: NodeJS.Timeout | undefined;
  #stopped = false;
  state: State = "off";

  constructor(options: Options) {
    this.#options = options;
    this.#ports = options.ports ?? PORTS;
  }

  start(): void {
    const { version, language, receive } = this.#options;
    const port = this.#ports[this.#next] ?? 0;
    const socket = new WebSocket(`ws://${HOST}:${port}`, { handshakeTimeout: ANSWER_MS });
    const patience = setTimeout(() => socket.terminate(), 2 * ANSWER_MS);
    let answered = false;
    socket.on("open", () => {
      const hello: FromDeck = { type: "hello", protocol: PROTOCOL, version, language };
      socket.send(JSON.stringify(hello));
    });
    socket.on("message", (data) => {
      let message: ToDeck;
      try {
        message = JSON.parse(String(data)) as ToDeck;
      } catch {
        socket.terminate();
        return;
      }
      if (message.type === "welcome" || message.type === "outdated") {
        answered = true;
        clearTimeout(patience);
        this.#socket = socket;
        this.#setState(message.type === "welcome" ? "on" : "outdated");
      }
      if (answered) receive(message);
    });
    socket.on("error", () => {});
    socket.on("close", () => {
      clearTimeout(patience);
      this.#socket = null;
      this.#setState("off");
      if (this.#stopped) return;
      // The same port first, once it was the right one.
      if (!answered) this.#next = (this.#next + 1) % this.#ports.length;
      const wait = answered || this.#next === 0 ? RETRY_MS : 0;
      this.#timer = setTimeout(() => this.start(), wait);
    });
  }

  stop(): void {
    this.#stopped = true;
    clearTimeout(this.#timer);
    this.#socket?.close();
  }

  /** Lost when BakingCore is off: it is told everything again when it comes back. */
  send(message: FromDeck): boolean {
    if (!this.#socket || this.state !== "on") return false;
    this.#socket.send(JSON.stringify(message));
    return true;
  }

  #setState(state: State): void {
    if (state !== this.state) {
      this.state = state;
      this.#options.stateChanged(state);
    }
  }
}
