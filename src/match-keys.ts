/** The keys of this plugin itself: what BakingCore says of the main match. */

import type { Match, Player } from "@bakingcore/sdk";
import type { Look, Looks, Text } from "./contract.ts";

const PLACES = [1, 2, 3, 4];
const TEAMS = [
  { team: 0, id: "Blue", name: { en: "Blue", fr: "Bleu" } },
  { team: 1, id: "Orange", name: { en: "Orange", fr: "Orange" } },
];

export function matchKeys(match: Match | null): Looks {
  const looks: Looks = { score: score(match), clock: clock(match), boost: boost(match, followed(match)) };
  for (const { team, id, name } of TEAMS) {
    const players = (match?.players ?? [])
      .filter((player) => player.team === team)
      .sort((a, b) => a.shortcut - b.shortcut);
    for (const place of PLACES) {
      const player = players[place - 1];
      const label = { en: `${name.en} ${place}`, fr: `${name.fr} ${place}` };
      looks[`boost${id}${place}`] = match && !player ? null : boost(match, player, label);
    }
  }
  return looks;
}

/** The player that the camera follows, or else the one of this PC. */
function followed(match: Match | null): Player | undefined {
  const find = (wanted: number | null | undefined) =>
    match?.players.find(({ shortcut }) => shortcut === wanted);
  return find(match?.target?.shortcut) ?? find(match?.localPlayer);
}

function score(match: Match | null): Look {
  const subtitle = "Score";
  if (!match) return { title: "–", subtitle, disabled: true };
  const of = (team: number) => match.teams.find(({ number }) => number === team)?.score ?? 0;
  return { title: `${of(0)} - ${of(1)}`, subtitle };
}

function clock(match: Match | null): Look {
  if (!match) return { title: "–", subtitle: { en: "Clock", fr: "Temps" }, disabled: true };
  const { seconds, overtime } = match.clock;
  const whole = Math.max(0, Math.floor(seconds));
  const time = `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  return overtime
    ? { title: `+${time}`, subtitle: { en: "Overtime", fr: "Prolongation" }, color: "#ffd166" }
    : { title: time, subtitle: { en: "Clock", fr: "Temps" } };
}

function boost(match: Match | null, player: Player | undefined, label: Text = "Boost"): Look {
  if (!player) return { title: "–", subtitle: label, disabled: true };
  const color = match?.teams.find(({ number }) => number === player.team)?.primaryColor;
  const look = { subtitle: player.name || label, ...(color !== undefined && { color }) };
  const { car } = player;
  // The game hides the boost of opponents from those who play.
  if ("missing" in car && car.missing === "hidden") return { ...look, title: "–", disabled: true };
  const amount = "missing" in car || car.value.demolished ? 0 : Math.round(car.value.boost);
  return { ...look, title: String(amount) };
}
