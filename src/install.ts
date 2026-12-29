/** Hands the other half to Elgato's software, as a double click on its file does. */

import { spawn } from "node:child_process";
import { access } from "node:fs/promises";

const OPENERS: Partial<Record<NodeJS.Platform, string>> = { win32: "explorer.exe", darwin: "open" };

export const isSupported = process.platform in OPENERS;

export async function install(file: string): Promise<void> {
  const opener = OPENERS[process.platform];
  if (!opener) throw new Error("Elgato has no Stream Deck software for this system");
  await access(file);
  await new Promise<void>((resolve, reject) => {
    const program = spawn(opener, [file], { stdio: "ignore" });
    program.once("error", reject);
    program.once("exit", (code) => {
      // `explorer.exe` gives 1 even when all went well.
      if (code === 0 || process.platform === "win32") resolve();
      else reject(new Error("Elgato's Stream Deck software was not found"));
    });
  });
}
