// Puts everything the app loads in `dist`, and the half for Elgato's software in one
// file that the user opens. With `--watch`, does it again at each change, but this file.
import { execFile } from "node:child_process";
import { watch } from "node:fs";
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { build, context } from "esbuild";

const deck = JSON.parse(await readFile("deck/manifest.json", "utf8"));
/** Elgato's software wants the folder to have this name. */
const folder = `dist/deck/${deck.UUID}.sdPlugin`;

const node = {
  bundle: true,
  platform: "node",
  format: "esm",
  // Some packages still use `require`.
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
};
const logic = {
  ...node,
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.js",
  target: "node22",
  define: {
    DECK_VERSION: JSON.stringify(deck.Version),
    DECK_FILE: JSON.stringify("BakingRL.streamDeckPlugin"),
  },
};
const plugin = {
  ...node,
  entryPoints: ["src/deck/plugin.ts"],
  outfile: `${folder}/bin/plugin.js`,
  target: "node24",
};
const panel = {
  entryPoints: { panel: "src/panel/panel.ts", style: "src/panel/style.css" },
  outdir: "dist/web",
  bundle: true,
  format: "esm",
  target: "es2022",
  loader: { ".woff2": "file", ".woff": "empty" },
  // The app gives pages its own copy of the SDK.
  alias: { "@bakingcore/sdk": "/sdk.js" },
  external: ["/sdk.js"],
};
const copy = async () => {
  await cp("web", "dist/web", { recursive: true });
  await cp("deck", folder, { recursive: true });
  await writeFile(`${folder}/bin/package.json`, '{ "type": "module" }\n');
};

/** The licences of the packages that ended up in a bundle: they ask to go with it. */
async function licences(...bundles) {
  const outputs = bundles.flatMap(({ metafile }) => Object.values(metafile.outputs));
  const inputs = outputs.flatMap(({ inputs }) => Object.keys(inputs));
  const packages = new Set(
    inputs.map((path) => /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(path)?.[0]).filter(Boolean),
  );
  const texts = [...packages].sort().map(async (path) => {
    const { name, version } = JSON.parse(await readFile(`${path}/package.json`, "utf8"));
    const file = (await readdir(path)).find((file) => /^licen[cs]e/i.test(file));
    if (!file) throw new Error(`${name} comes without its licence`);
    return `${name} ${version}\n\n${(await readFile(`${path}/${file}`, "utf8")).trim()}\n`;
  });
  return (await Promise.all(texts)).join(`\n${"-".repeat(72)}\n\n`);
}

await rm("dist", { recursive: true, force: true });
const [ours, theirs, page] = await Promise.all(
  [logic, plugin, panel].map((options) => build({ ...options, metafile: true })),
);
await copy();
await writeFile("dist/web/licenses.txt", await licences(ours, page));
await writeFile(`${folder}/licenses.txt`, await licences(theirs));

// Checks the manifest and the images, then makes the file.
const cli = fileURLToPath(new URL("bin/streamdeck.mjs", import.meta.resolve("@elgato/cli/package.json")));
const pack = [cli, "pack", folder, "--output", "dist/deck", "--force", "--no-update-check"];
await promisify(execFile)(process.execPath, pack).catch((error) => {
  throw new Error(error.stdout || error.message);
});
await cp(`dist/deck/${deck.UUID}.streamDeckPlugin`, "dist/BakingRL.streamDeckPlugin");

if (process.argv.includes("--watch")) {
  for (const options of [logic, plugin, panel]) {
    await (await context({ ...options, logLevel: "info" })).watch();
  }
  for (const source of ["web", "deck"]) {
    watch(source, { recursive: true }, () => void copy().catch(console.error));
  }
}
