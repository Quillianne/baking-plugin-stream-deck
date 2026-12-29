const en = {
  connected: "The Stream Deck is connected",
  connectedAdvice:
    "In Elgato’s software, put a “BakingRL” key on the Stream Deck, then choose what it shows or does.",
  absent: "The Stream Deck is not connected",
  absentAdvice:
    "Install the BakingRL plugin in Elgato’s Stream Deck software, version 7.1 or later. If it is already there, open this software.",
  outdated: "The plugin in Elgato’s software can be updated",
  outdatedAdvice: "The keys that you placed stay where they are.",
  taken: "Elgato’s software cannot connect",
  takenAdvice: "Other programs use what this plugin needs. Restart the PC, then open BakingCore first.",
  unsupported: "There is no Stream Deck software for this system",
  unsupportedAdvice: "Elgato makes it for Windows and macOS only.",
  install: "Install in Stream Deck",
  update: "Update",
  keys: "Available keys",
  keysNote:
    "They come from the plugins that are on, and look the same here as on the Stream Deck. Click one to try it.",
  failed: (reason: string) => `This did not work: ${reason}`,
};

const fr: typeof en = {
  connected: "Le Stream Deck est relié",
  connectedAdvice:
    "Dans le logiciel d’Elgato, pose une touche « BakingRL » sur le Stream Deck, puis choisis ce qu’elle affiche ou fait.",
  absent: "Le Stream Deck n’est pas relié",
  absentAdvice:
    "Installe le plugin BakingRL dans le logiciel Stream Deck d’Elgato, version 7.1 ou plus récente. S’il y est déjà, ouvre ce logiciel.",
  outdated: "Le plugin du logiciel d’Elgato peut être mis à jour",
  outdatedAdvice: "Les touches déjà posées restent en place.",
  taken: "Le logiciel d’Elgato ne peut pas se relier",
  takenAdvice:
    "D’autres programmes occupent ce dont ce plugin a besoin. Redémarre le PC, puis ouvre BakingCore en premier.",
  unsupported: "Il n’y a pas de logiciel Stream Deck pour ce système",
  unsupportedAdvice: "Elgato ne le propose que pour Windows et macOS.",
  install: "Installer dans Stream Deck",
  update: "Mettre à jour",
  keys: "Touches disponibles",
  keysNote:
    "Elles viennent des plugins activés, et sont les mêmes ici que sur le Stream Deck. Clique sur l’une d’elles pour l’essayer.",
  failed: (reason) => `Cela n’a pas marché : ${reason}`,
};

export const language =
  new URLSearchParams(location.search).get("language") ?? navigator.language ?? "en";
export const text = language.toLowerCase().startsWith("fr") ? fr : en;
