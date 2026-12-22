/** An agent works on the drawing that is open in the browser. */
import { TABLET, run } from "./run.mjs";

const MCP = "http://127.0.0.1:3003";

await run(TABLET, async ({ page, check, open, shot, stroke }) => {
  await open();
  await page.keyboard.press("p");
  await stroke([300, 300], [420, 340]);
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Ajan bağla (MCP)").click();
  await page.getByRole("button", { name: "Oturum başlat" }).click();
  const field = page.locator(".mms-agents-dialog input").first();
  const address = await field.inputValue();
  check(
    "the dialog gives an address",
    /\/mcp\/[\w-]+\/[\w-]{22}$/.test(address),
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
});
