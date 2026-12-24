/**
 * An agent makes a scene, steps it on the screen, measures copies of it, and
 * puts it back: from outside, with nothing but the address of the drawing.
 */
import fs from "node:fs";

import { run, TABLET } from "./run.mjs";

const MCP = "http://127.0.0.1:3003";
const acceptance = JSON.parse(
  fs.readFileSync(
    new URL("../scenes/fixtures/acceptance.json", import.meta.url),
  ),
);
const G = 9.81;
const TICK = 1 / 120;

await run(TABLET, async ({ page, check, open, shot }) => {
  await open();
  await page.locator(".main-menu-trigger").click();
  await page.getByText("Tercihler", { exact: true }).click();
  await page.getByText("Ajan bağla (MCP)").click();
  await page.getByRole("button", { name: "Bu notu ajana aç" }).click();
  await page.locator('.mms-agents-dialog [data-open="true"]').waitFor();
  const address = await page
    .locator(".mms-agents-dialog input")
    .first()
    .inputValue();
  await page.mouse.click(150, 700);
  await page.locator(".Modal").waitFor({ state: "detached" });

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
    const text = result.content.find((c) => c.type === "text").text;
    return result.isError
      ? { error: text }
      : { ...JSON.parse(text), content: result.content };
  };
  await page.waitForTimeout(1000);

  // what the prompt's own scenes say, moved to where the screen is
  const make = async (number, dx = 0) => {
    const [frame] = acceptance[number];
    const [x, y] = [dx - frame.x + 60, -frame.y + 120];
    const { ids, error } = await call("add_elements", {
      elements: acceptance[number].map((element) => ({
        ...element,
        font: undefined,
        ...("x" in element && { x: element.x + x, y: element.y + y }),
        ...(element.points && {
          points: element.points.map((point) => [point[0] + x, point[1] + y]),
        }),
      })),
    });
    return error ? { error } : call("convert_to_scene", { frameId: ids[0] });
  };
  const fall = await make("10");
  check("a scene is made of a frame", !!fall.sceneId, fall.error);
  const { sceneId } = fall;
  const bar = page.locator(`[data-scene="${sceneId}"]`);
  await bar.waitFor();
  await page.waitForTimeout(1000);

  const list = await call("list_scenes");
  check(
    "it is listed, and seen on the device",
    list.scenes[0].sceneId === sceneId &&
      list.live.status === "done" &&
      list.live.scenes[0].now === "ready",
    JSON.stringify(list.live),
  );

  // ---- a copy is measured ----
  const { revision } = await call("read_note");
  const start = Date.now();
  const test = await call("run_scene_test", {
    sceneId,
    steps: 120,
    every: 30,
    idempotencyKey: "fall",
  });
  const times = Object.values(test.measured?.firstContact ?? {});
  const formula = Math.sqrt((2 * 2.8) / G);
  check(
    "10: three things fall 2.80 m alike, whatever they weigh",
    times.length === 3 &&
      times.every((time) => Math.abs(time - formula) <= TICK + 1e-4),
    `${times.join(", ")} s, by the formula ${formula.toFixed(4)} s; asked ${
      Date.now() - start
    } ms ago`,
  );
  const same = await call("run_scene_test", {
    sceneId,
    steps: 120,
    every: 30,
    idempotencyKey: "fall",
  });
  check("asked twice, it is one test", same.testId === test.testId);
  const moon = await call("run_scene_test", {
    sceneId,
    steps: 240,
    changes: Object.fromEntries(
      test.measured.samples[0].bodies.map(({ id }) => [id, { gravity: 1.62 }]),
    ),
  });
  const late = Object.values(moon.measured?.firstContact ?? {});
  check(
    "with another gravity, only for the test",
    late.length === 3 &&
      late.every((time) => Math.abs(time - Math.sqrt(5.6 / 1.62)) <= 0.0085),
    late.join(),
  );
  check(
    "the note knows nothing of the tests",
    (await call("read_note")).revision === revision &&
      (await bar.getAttribute("data-status")) === "ready",
  );

  // ---- on the screen, step by step ----
  const stepped = await call("step_scene", { sceneId, count: 60 });
  const [ball] = stepped.state?.bodies ?? [];
  const fallen = (G * 0.5 ** 2) / 2;
  const begun = test.measured.samples[0].bodies.find(
    ({ id }) => id === ball?.id,
  );
  check(
    "60 steps are half a second",
    stepped.status === "done" && stepped.now === "paused",
    JSON.stringify({ ...stepped, state: undefined, content: undefined }),
  );
  check(
    "it fell as far as the formula says",
    ball && Math.abs((ball.y - begun.y) / 100 - fallen) < 0.01,
    `${((ball?.y - begun.y) / 100).toFixed(
      4,
    )} m, by the formula ${fallen.toFixed(4)} m`,
  );
  await shot("scene-agents-stepped");
  const picture = await call("snapshot_scene", { sceneId });
  check(
    "a picture of it says that it is live",
    picture.source === "live" &&
      picture.content[0].type === "image" &&
      picture.content[0].data.length > 2000,
    `${picture.source} ${picture.content?.[0]?.data?.length}`,
  );
  fs.writeFileSync(
    `${process.argv[3]}/scene-agents-snapshot.png`,
    Buffer.from(picture.content[0].data ?? "", "base64"),
  );
  await call("play_scene", { sceneId });
  await page.waitForTimeout(300);
  check(
    "it plays when it is told to",
    (await bar.getAttribute("data-status")) === "playing",
  );
  await call("pause_scene", { sceneId });
  check(
    "and stops",
    (await bar.getAttribute("data-status")) === "paused",
    await bar.getAttribute("data-status"),
  );
  await call("reset_scene", { sceneId });
  const back = await call("get_scene_state", { sceneId });
  check(
    "back at the start, all is where it was",
    back.state?.time === 0 &&
      back.state.bodies.every(
        ({ id, y }) =>
          y === test.measured.samples[0].bodies.find((one) => one.id === id).y,
      ),
    JSON.stringify(back.state?.time),
  );
  check(
    "all of that left the note as it was",
    (await call("read_note")).revision === revision,
  );

  // ---- in the document ----
  await call("set_scene_parameter", {
    sceneId,
    parameter: "gravity",
    value: 1.62,
    ifRevision: revision,
  });
  const light = await call("run_scene_test", { sceneId, steps: 240 });
  check(
    "a parameter that is set stays, and is tested",
    Object.values(light.measured?.firstContact ?? {}).every(
      (time) => time > 1.8 && time < 1.9,
    ),
    JSON.stringify(light.measured?.firstContact),
  );

  // ---- opened again: the same scene ----
  await page.reload();
  await bar.waitFor({ timeout: 90000 });
  await page.waitForTimeout(3000);
  const again = await call("get_scene_state", { sceneId });
  check(
    "opened again, it answers for the same scene",
    (await bar.getAttribute("data-status")) === "ready" &&
      again.state?.bodies?.length === 3,
    JSON.stringify(again).slice(0, 200),
  );

  // ---- a control that the agent makes and moves, on the device ----
  await call("create_control", {
    ...{ sceneId, kind: "slider", name: "g", label: "g" },
    ...{ min: 0, max: 20, step: 0.5, value: 4 },
  });
  const tied = await call("create_binding", {
    ...{ sceneId, controlId: "g" },
    to: [{ of: "scene", property: "gravity" }],
  });
  check(
    "a slider of the agent is tied to gravity",
    !!tied.bindingId && !tied.problems?.length,
    JSON.stringify(tied).slice(0, 200),
  );
  await call("reset_scene", { sceneId });
  const [{ id: falling }] = (await call("get_scene_state", { sceneId })).state
    .bodies;
  const speedNow = () =>
    call("get_property_value", { sceneId, of: falling, property: "speed" });
  const { revision: tiedAt } = await call("read_note");
  await call("step_scene", { sceneId, count: 60 });
  const slow = await speedNow();
  check(
    "half a second at 4 m/s² makes 2 m/s, read from the device",
    slow.source === "live" && Math.abs(slow.value - 2) < 0.02,
    JSON.stringify(slow),
  );
  await call("set_control_value", { sceneId, controlId: "g", value: 10 });
  await call("step_scene", { sceneId, count: 30 });
  const fast = await speedNow();
  check(
    "moved to 10 while it falls, it goes on with that: 4.5 m/s",
    fast.source === "live" && Math.abs(fast.value - 4.5) < 0.03,
    JSON.stringify(fast),
  );
  const shown = await call("get_control_value", { sceneId, controlId: "g" });
  check(
    "the control shows it, and the note doesn't know",
    shown.source === "live" &&
      shown.value === 10 &&
      (await call("read_note")).revision === tiedAt,
    JSON.stringify(shown),
  );
  await shot("scene-agents-control");

  // ---- what is set is what is seen, whatever happened in between ----
  const seen = async (name) => {
    const { content, ...picture } = await call("snapshot_scene", { sceneId });
    fs.writeFileSync(
      `${process.argv[3]}/scene-agents-${name}.png`,
      Buffer.from(content[0].data, "base64"),
    );
    return {
      ...picture,
      image: content[0].data,
      value: Object.values(picture.controls ?? {}).find(
        ({ name }) => name === "g",
      )?.value,
    };
  };
  await call("reset_scene", { sceneId });
  await call("set_control_value", { sceneId, controlId: "g", value: 4 });
  const low = await seen("ready-4");
  await call("set_control_value", { sceneId, controlId: "g", value: 16 });
  const high = await seen("ready-16");
  check(
    "a picture shows what a control was set to before it plays",
    low.image !== high.image && low.value === 4 && high.value === 16,
    JSON.stringify([low.value, high.value, high.now]),
  );
  const slid = await page.evaluate((id) => {
    const element = document.querySelector(`[data-scene="${id}"]`);
    const { x, y, height } = element.getBoundingClientRect();
    return [x + 10, y + height + 60];
  }, sceneId);
  // somebody touches it with the selection: it leaves the screen
  await page.keyboard.press("1");
  await page.mouse.click(...slid);
  await page.waitForTimeout(300);
  const away = await seen("touched-16");
  check(
    "and still when somebody has touched the scene since",
    away.image === high.image && away.value === 16,
    JSON.stringify([away.value, away.now, away.image === high.image]),
  );
  await call("step_scene", { sceneId, count: 12 });
  const paused = await seen("paused-16");
  check(
    "state, controls and picture are of the same step",
    paused.value === 16 && paused.state.step === 12 && paused.now === "paused",
    JSON.stringify([paused.value, paused.state?.step, paused.now]),
  );
  await call("reset_scene", { sceneId });
  const kept = await call("get_control_value", { sceneId, controlId: "g" });
  check("back at the start, controls stay as set", kept.value === 16);

  // ---- a page of HTML is no simulation of ours ----
  const { id: html } = await call("add_simulation", {
    ...{ source: "<title>Dalga</title><p>a", x: 60, y: 1500 },
  });
  const { sceneId: pageScene } = await call("convert_to_scene", {
    ids: [html],
  });
  const empty = await call("run_scene_test", { sceneId: pageScene, steps: 30 });
  check(
    "a test of HTML says that nothing was tested",
    empty.measured?.outcome === "unsupported_mechanism",
    JSON.stringify(empty.measured?.outcome),
  );
  const box = await call("snapshot_scene", { sceneId: pageScene });
  check(
    "and its picture that the page isn't seen in it",
    box.source === "placeholder" && box.unseen?.[0]?.title === "Dalga",
    JSON.stringify([box.source, box.unseen]),
  );
  fs.writeFileSync(
    `${process.argv[3]}/scene-agents-html.png`,
    Buffer.from(box.content[0].data, "base64"),
  );
  await call("delete_elements", { ids: [pageScene], contents: true });

  // ---- what an agent expects ----
  const orbit = await make("10", 900);
  const [first] = (await call("get_scene_state", { sceneId: orbit.sceneId }))
    .state.bodies;
  const proved = await call("run_scene_test", {
    sceneId: orbit.sceneId,
    steps: 60,
    expect: [
      { of: first.id, property: "speed", value: G / 2, tolerance: 0.05 },
      { of: first.id, property: "speed", value: 1, tolerance: 0.05, at: 0.25 },
    ],
  });
  check(
    "what was expected is compared, each on its own",
    proved.measured?.outcome === "failed" &&
      proved.measured.expected[0].passed &&
      !proved.measured.expected[1].passed,
    JSON.stringify(proved.measured?.expected),
  );
  await call("delete_elements", { ids: [orbit.sceneId], contents: true });

  // ---- the other scenes of the prompt, as measured on this machine ----
  const measured = async (number, steps, every) => {
    const scene = await make(number, 900);
    let test = await call("run_scene_test", {
      sceneId: scene.sceneId,
      steps,
      every,
    });
    while (test.status === "running") {
      test = await call("get_test_result", { testId: test.testId });
    }
    await call("delete_elements", { ids: [scene.sceneId], contents: true });
    if (!test.measured) {
      check(`${number}: it is measured`, false, JSON.stringify(test));
    }
    return test.measured;
  };
  const tower = await measured("13", 120 * 120, 1200);
  const [, settled] = tower.samples;
  const last = tower.samples.at(-1);
  const way = Math.max(
    ...last.bodies.map(({ x, y }, i) =>
      Math.hypot(x - settled.bodies[i].x, y - settled.bodies[i].y),
    ),
  );
  check(
    "13: 28 blocks stand still for two minutes",
    last.bodies.length === 28 && last.time === 120 && way < 0.5,
    `moved ${way.toFixed(4)} units, ${tower.cost.half} ms a step, 95 % under ${
      tower.cost.most
    } ms`,
  );
  for (let i = 1; i <= 4; i++) {
    const thin = await measured("14", 480, 8);
    const ids = thin.samples[0].bodies.map(({ id }) => id);
    const ways = ids.map((id) =>
      thin.samples.map(({ time, bodies }) => {
        const { x, y } = bodies.find((body) => body.id === id);
        return [time, x, y];
      }),
    );
    // 1965 where it was drawn, moved up by 1460
    const fell = ways.filter((way) => way.some(([, , y]) => y > 1967 - 1460));
    check(
      `14: nothing falls through floors of 2, 6 and 18 units, time ${i}`,
      ids.length === 3 && !fell.length,
      fell.length
        ? JSON.stringify(fell.map((way) => way.filter(([, , y]) => y > 440)))
        : Math.max(...ways.flat().map(([, , y]) => y)),
    );
  }

  // ---- the same on the screen, where people see it; its slider says 4 m/s² ----
  {
    await call("reset_scene", { sceneId });
    const calm = (await call("read_note")).revision;
    const wanted = {
      sceneId,
      steps: 120,
      every: 30,
      expect: [
        {
          ...{ of: ball.id, property: "vy", at: 0.5 },
          ...{ value: -2, tolerance: 0.01 },
        },
      ],
    };
    const over = async (testId) => {
      for (let i = 0; i < 60; i++) {
        const now = await call("get_test_progress", { testId });
        if (now.status !== "running") {
          break;
        }
        await page.waitForTimeout(100);
      }
      return call("get_test_result", { testId });
    };
    const apart = await call("run_scene_test", wanted);
    const live = await call("start_live_test", {
      ...wanted,
      title: "Serbest düşüş",
    });
    await bar.getByRole("button", { name: "Testi durdur" }).waitFor();
    check(
      "a test on the screen says so, and what it is",
      live.status === "running" &&
        (await bar.textContent()).includes("Test: Serbest düşüş"),
      live.error,
    );
    await shot("live-test");
    const refused = await call("play_scene", { sceneId });
    check(
      "nothing else is done with the scene meanwhile",
      JSON.stringify(refused).includes("A test is running"),
      JSON.stringify(refused).slice(0, 200),
    );
    const watched = await over(live.testId);
    check(
      "it measures what the copy measured, to the last digit",
      watched.measured?.outcome === "passed" &&
        JSON.stringify(watched.measured.samples) ===
          JSON.stringify(apart.measured.samples),
      JSON.stringify(watched.measured?.expected ?? watched),
    );
    check(
      "then the scene is at its start, and the note as it was",
      (await bar.getAttribute("data-status")) === "ready" &&
        (await call("read_note")).revision === calm,
    );
    const stays = await call("replay_test", {
      ...{ testId: live.testId, back: false, speed: 4 },
    });
    const there = await over(stays.testId);
    const still = await call("snapshot_scene", { sceneId, size: 300 });
    check(
      "played again, it can stay where it ended, for a picture of that moment",
      there.measured?.outcome === "passed" &&
        still.time === 1 &&
        still.state.bodies[0].y === there.measured.samples.at(-1).bodies[0].y,
      `${still.time} s`,
    );
    const slow = await call("start_live_test", { ...wanted, steps: 6000 });
    await bar.getByRole("button", { name: "Testi durdur" }).click();
    const ended = await over(slow.testId);
    check(
      "a person ends it with one tap, and is told to have done so",
      ended.status === "stopped" &&
        ended.by === "person" &&
        ended.measured.outcome === "interrupted",
      `${ended.status} by ${ended.by} after ${ended.measured?.steps} steps`,
    );
    const other = await call("start_live_test", { ...wanted, steps: 6000 });
    const stopped = await call("stop_live_test", { testId: other.testId });
    check(
      "an agent ends its own",
      stopped.status === "stopped" && stopped.by === "agent",
      stopped.status,
    );
    await call("focus_scene", { sceneId });
    const active = await call("get_active_scene");
    check(
      "which scene is on the screen is known",
      active.active === sceneId && active.scenes[0].seen > 0,
      JSON.stringify(active).slice(0, 200),
    );
    const proofs = await call("get_validation_results", { where: "device" });
    const proven = proofs.measured
      ? proofs
      : await call("get_test_result", { testId: proofs.testId });
    check(
      "the experiments with a known outcome hold on this device",
      proven.measured?.of > 15 && proven.measured.passed === proven.measured.of,
      `${proven.measured?.passed} of ${proven.measured?.of}`,
    );
  }

  {
    // a carrier takes a load along a line and lets it go
    const { ids } = await call("add_elements", {
      elements: [
        { type: "frame", id: "f", x: 2000, y: 0, width: 600, height: 400 },
        {
          ...{ type: "line", id: "way", frameId: "f" },
          points: [
            [2100, 300],
            [2300, 300],
            [2300, 100],
          ],
        },
        {
          ...{ type: "ellipse", id: "carrier", frameId: "f" },
          ...{ x: 2080, y: 280, width: 40, height: 40 },
          animation: [{ at: 0, for: 4, along: "way", ease: "linear" }],
        },
        {
          ...{ type: "rectangle", frameId: "f" },
          ...{ x: 2090, y: 240, width: 20, height: 20 },
          animation: [
            { at: 0, for: 2, hold: "carrier" },
            { at: 3, for: 1, opacity: 0 },
          ],
        },
      ],
    });
    const [frame, , carrier, load] = ids;
    const made = await call("convert_to_scene", {
      frameId: frame,
      stages: [
        { at: 0, name: "Carried" },
        { at: 2, name: "Let go" },
      ],
    });
    check(
      "steps somebody gave are told apart from physics",
      made.mechanism?.kind === "native_animation" &&
        !made.mechanism.bodies.length,
      JSON.stringify(made.mechanism),
    );
    const seek = async (time) => {
      const { state } = await call("seek_scene", {
        sceneId: made.sceneId,
        time,
      });
      return Object.fromEntries(state.animated.map((one) => [one.id, one]));
    };
    const [later, sooner] = [await seek(3.5), await seek(1)];
    check(
      "an agent goes to any moment, and back",
      later[carrier].x === 2300 &&
        later[carrier].y === 150 &&
        later[load].x === 2300 &&
        later[load].opacity === 0.5 &&
        sooner[carrier].x === 2200 &&
        sooner[load].x === 2200,
      JSON.stringify([later, sooner]),
    );
    const told = await call("run_scene_test", {
      ...{ sceneId: made.sceneId, steps: 480 },
      expect: [
        { of: carrier, property: "y", at: 3, value: 200, tolerance: 0.01 },
        { of: load, property: "opacity", at: 4, value: 0, tolerance: 0.01 },
      ],
    });
    check(
      "and tests it like any other",
      told.measured?.outcome === "passed",
      JSON.stringify(told.measured?.expected ?? told),
    );
    await call("delete_elements", { ids: [frame], contents: true });
  }

  const gone = await call("run_scene_test", { sceneId, steps: 14_400 });
  check(
    "a long test ends, too",
    ["done", "running"].includes(gone.status),
    gone.status,
  );

  await page.close();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  check(
    "with the app closed, that is what it says",
    (await call("play_scene", { sceneId })).status === "client_closed",
  );
  check(
    "and a picture is told to be only of the drawing",
    (await call("snapshot_scene", { sceneId })).source === "placeholder",
  );
});
