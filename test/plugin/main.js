// What another plugin has to do to have its own keys.
import { connect } from "@bakingcore/sdk";

const baking = await connect();
let count = 0;
const publish = () =>
  baking.publish("test.keys@1/keys", {
    count: { title: String(count), subtitle: { en: "presses", fr: "appuis" } },
    fail: { title: "Fail" },
  });

baking.handle("test.keys@1/pressKey", async ({ key }) => {
  if (key === "fail") throw new Error("this key always fails");
  count++;
  await publish();
});
await publish();
await baking.ready();
