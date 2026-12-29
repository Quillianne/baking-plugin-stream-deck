// The settings of a key, inside Elgato's software. It calls the function below.
const texts = {
  en: {
    label: "What this key shows or does",
    choose: "Choose…",
    gone: "(plugin is off)",
    off: "BakingCore is not open, or its Stream Deck plugin is off.",
    outdated: "Update this plugin from the Stream Deck page of BakingCore.",
  },
  fr: {
    label: "Ce que cette touche affiche ou fait",
    choose: "Choisir…",
    gone: "(plugin arrêté)",
    off: "BakingCore n’est pas ouvert, ou son plugin Stream Deck est arrêté.",
    outdated: "Mettez ce plugin à jour depuis la page Stream Deck de BakingCore.",
  },
};

function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const { language } = JSON.parse(info).application;
  const text = texts[language.split(/[-_]/)[0]] ?? texts.en;
  const { action, payload } = JSON.parse(actionInfo);
  let { settings } = payload;

  const select = document.getElementById("key");
  const note = document.getElementById("note");
  document.documentElement.lang = text === texts.fr ? "fr" : "en";
  document.getElementById("label").textContent = text.label;

  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  const send = (event, payload) =>
    socket.send(JSON.stringify({ event, action, context: uuid, payload }));

  function show({ state, groups }) {
    const known = groups.flatMap(({ keys }) => keys.map(({ id }) => id));
    const options = [new Option(text.choose, "")];
    // The choice stays while BakingCore or the plugin of the key is off.
    if (settings.key && !known.includes(settings.key)) {
      options.push(new Option(`${settings.title ?? settings.key} ${text.gone}`, settings.key));
    }
    select.replaceChildren(
      ...options,
      ...groups.map(({ name, keys }) => {
        const group = document.createElement("optgroup");
        group.label = name;
        group.append(...keys.map(({ id, title }) => new Option(title, id)));
        return group;
      }),
    );
    select.value = settings.key ?? "";
    note.textContent = text[state] ?? "";
  }

  select.addEventListener("change", () => {
    const [option] = select.selectedOptions;
    settings = option.value ? { key: option.value, title: option.text } : {};
    send("setSettings", settings);
  });
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    send("sendToPlugin", { ask: "groups" });
  });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.event === "sendToPropertyInspector") {
      show(message.payload);
    } else if (message.event === "didReceiveSettings") {
      settings = message.payload.settings;
      select.value = settings.key ?? "";
    }
  });
  show({ state: "", groups: [] });
}
