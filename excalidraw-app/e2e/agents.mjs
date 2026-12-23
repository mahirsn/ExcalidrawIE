/** An agent works on the drawing that is open in the browser. */
import { TABLET, run } from "./run.mjs";

const MCP = "http://127.0.0.1:3003";

await run(TABLET, async ({ page, check, open, shot, stroke }) => {
  await open();
  await page.keyboard.press("p");
  await stroke([300, 300], [420, 340]);
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Tercihler", { exact: true }).click();
  await page.getByText("Ajan bağla (MCP)").click();
  await page.getByRole("button", { name: "Bu notu ajana aç" }).click();
  await page.locator('.mms-agents-dialog [data-open="true"]').waitFor();
  const field = page.locator(".mms-agents-dialog input").first();
  const address = await field.inputValue();
  check(
    "the dialog gives an address",
    /\/mcp\/me\/[\w-]+\/[\w-]{22}$/.test(address),
  );
  await shot("agents");

  const call = async (name, input = {}) => {
    const response = await fetch(MCP + new URL(address).pathname, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: input },
      }),
    });
    const { result } = await response.json();
    return result.isError
      ? { error: result.content[0].text }
      : JSON.parse(result.content.find((c) => c.type === "text").text);
  };

  await page.waitForTimeout(1000);
  const note = await call("read_note");
  check(
    "the agent reads what is drawn",
    note.elements?.map((el) => el.type).join() === "freedraw",
    JSON.stringify(note).slice(0, 200),
  );
  await call("add_simulation", {
    source:
      "<!doctype html><title>Ajan</title><p id='agent'>ajan</p><script>document.title='x'</script>",
    x: 500,
    y: 300,
  });
  const added = await call("add_elements", {
    elements: [{ type: "rectangle", x: 100, y: 500, text: "Ajandan" }],
  });
  const frame = await page
    .locator("iframe.mms-simulation")
    .elementHandle({ timeout: 10000 })
    .catch(() => null);
  await page.waitForTimeout(1000);
  const content = await frame?.contentFrame();
  check(
    "its simulation runs on the screen",
    !!(await content?.$("#agent").catch(() => null)),
  );
  await page.mouse.click(150, 700);
  await page.locator(".Modal").waitFor({ state: "detached" });
  await shot("agents-drawing");

  // what the person does then keeps what the agent did
  await stroke([300, 400], [420, 440]);
  await page.waitForTimeout(1500);
  const after = await call("read_note");
  check(
    "both go on in one drawing",
    after.elements?.filter((el) => el.type === "freedraw").length === 2 &&
      after.elements.some(
        (el) => el.text === "Ajandan" && el.in === added.ids[0],
      ),
    after.elements?.map((el) => el.type).join() ?? after.error,
  );

  // frames and tied arrows are the editor's own, and everything is the person's
  const { ids } = await call("add_elements", {
    elements: [
      { id: "f", type: "frame", name: "Ajan", x: 700, y: 100, width: 420 },
      { id: "a", type: "rectangle", x: 730, y: 150, width: 100, frameId: "f" },
      { id: "b", type: "ellipse", x: 960, y: 250, width: 100, frameId: "f" },
      { type: "arrow", start: "a", end: "b", frameId: "f" },
    ],
  });
  await page.waitForTimeout(800);
  await shot("agents-frame");
  await page.keyboard.press("Escape");

  // an agent's step is one of the person's
  const types = async () => {
    await page.waitForTimeout(1200);
    const { elements } = await call("read_note");
    return elements.map((el) => el.type).sort();
  };
  const all = await types();
  await page.keyboard.press("Control+z");
  const without = await types();
  await shot("agents-undone");
  await page.keyboard.press("Control+Shift+z");
  const again = await types();
  check(
    "a person takes back what the agent did last, in one step",
    without.length === all.length - 4 &&
      !without.includes("frame") &&
      without.filter((type) => type === "freedraw").length === 2,
    `${all} → ${without}`,
  );
  check("and brings it again", again.join() === all.join(), again.join());
  await page.keyboard.press("1");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(1200);
  const moved = await call("read_note");
  const arrow = moved.elements?.find((el) => el.id === ids[3]);
  check(
    "an arrow stays tied and in its frame when a person moves things",
    arrow?.start === ids[1] &&
      arrow.end === ids[2] &&
      arrow.frameId === ids[0] &&
      moved.elements.find((el) => el.id === ids[1]).y > 150,
    JSON.stringify(arrow),
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.waitForTimeout(1200);
  const empty = await call("read_note");
  check(
    "a person can delete everything an agent made",
    empty.count === 0,
    empty.elements?.map((el) => el.type).join() ?? empty.error,
  );
});
