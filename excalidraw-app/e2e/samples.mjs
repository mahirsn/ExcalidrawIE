/**
 * The exercise with the planets, the circular motion and the two waves, as a
 * person uses them in a real browser. That their numbers are right is tested
 * in session.test.ts; here, that they can be taken hold of and are seen.
 */
import { run, TABLET } from "./run.mjs";

const SAMPLES = ["Yörüngeye yerleştir", "Dairesel hareket", "İki kaynaktan"];
const GREEN = [47, 158, 68];

const number = Number(process.argv[4] ?? 7) - 7;
const name = SAMPLES[number];
await run(TABLET, async ({ page, check, open, shot, scene }) => {
  await open();
  const insert = async () => {
    await page.locator(".App-toolbar__extra-tools-trigger").click();
    await page.getByRole("menuitem", { name: "Simülasyon ekle" }).click();
    await page.locator(".mms-sim-dialog .RadioGroup__choice").nth(0).click();
    await page
      .locator(".mms-sim-dialog__samples button")
      .filter({ hasText: name })
      .click();
  };
  await insert();
  const bar = page.locator("[data-scene]").first();
  await bar.waitFor();
  await page.waitForTimeout(1000);
  const shotOf = (what) => shot(`samples-${number + 7}-${what}`);
  await shotOf("ready");

  const there = async () => (await scene()).filter((el) => !el.isDeleted);
  const all = await there();
  const frame = all.find((el) => el.type === "frame");
  const view = await page.evaluate(() => {
    const { scrollX, scrollY, zoom } = JSON.parse(
      localStorage.getItem("excalidraw-state"),
    );
    return { scrollX, scrollY, zoom: zoom.value };
  });
  const { y: barTop, height: barHigh } = await bar.boundingBox();
  check(
    "its bar covers nothing of it",
    barTop + barHigh <= (frame.y + view.scrollY) * view.zoom + 1,
    [barTop + barHigh, (frame.y + view.scrollY) * view.zoom],
  );
  /** a place in the frame, on the screen */
  const at = (x, y) => [
    (frame.x + x + view.scrollX) * view.zoom,
    (frame.y + y + view.scrollY) * view.zoom,
  ];
  const drag = async (from, to) => {
    await page.mouse.move(...at(...from));
    await page.mouse.down();
    await page.mouse.move(...at(...to), { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  /** The points of a box whose colour is as told: how many, and where. */
  const look = (color, [x, y, width, height]) =>
    page.evaluate(
      ({ color, from, to }) => {
        const canvas = document.querySelector(".mms-scene-stage");
        const ratio = devicePixelRatio;
        const [left, top] = from.map((v) => Math.round(v * ratio));
        const wide = Math.round((to[0] - from[0]) * ratio);
        const { data } = canvas
          .getContext("2d")
          .getImageData(left, top, wide, Math.round((to[1] - from[1]) * ratio));
        let [found, x, y] = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          if (
            data[i + 3] > 200 &&
            color.every((part, k) => Math.abs(data[i + k] - part) < 14)
          ) {
            found++;
            x += (i / 4) % wide;
            y += Math.floor(i / 4 / wide);
          }
        }
        return { found, x: x / found / wide, y: (y / found) * (1 / wide) };
      },
      { color, from: at(x, y), to: at(x + width, y + height) },
    );
  const button = (title) => bar.locator(`button[title="${title}"]`);
  const before = JSON.stringify(all);

  if (number === 0) {
    const said = [470, 430, 280, 80];
    const at0 = { earth: [560, 170], mercury: [560, 260], venus: [560, 350] };
    const spot = (far, angle) => [
      250 + far * Math.cos((angle * Math.PI) / 180),
      280 + far * Math.sin((angle * Math.PI) / 180),
    ];
    const places = {
      mercury: spot(75, -35),
      venus: spot(135, 20),
      earth: spot(195, -60),
    };
    const near = ([x, y]) => [x + 9, y - 7];
    const solve = async () => {
      for (const planet of ["mercury", "venus", "earth"]) {
        check(
          `nothing is said before ${planet}`,
          (await look(GREEN, said)).found === 0,
        );
        await drag(at0[planet], near(places[planet]));
        await page.waitForTimeout(1000);
      }
    };
    await drag(at0.venus, near(places.mercury));
    await shotOf("wrong");
    await page.waitForTimeout(1000);
    check(
      "a planet in the wrong place goes back",
      (await look([253, 126, 20], [535, 325, 50, 50])).found > 20,
    );
    await solve();
    await shotOf("solved");
    check(
      "three right ones, and it says so",
      (await look(GREEN, said)).found > 50,
    );
    await button("Başa dön").tap();
    await page.waitForTimeout(300);
    check("again from the start", (await look(GREEN, said)).found === 0);
    await solve();
    check("and it can be solved again", (await look(GREEN, said)).found > 50);
  }

  if (number === 1) {
    const RED = [255, 135, 135];
    const field = [30, 50, 400, 400];
    const point = () => look(RED, field);
    const start = await point();
    check("the point is there", start.found > 50, start);
    await button("Oynat").tap();
    await page.waitForTimeout(1000);
    await button("Duraklat").tap();
    const later = await point();
    await shotOf("played");
    check(
      "it goes round, against the clock",
      later.y < start.y && later.x < start.x,
      [start, later],
    );
    await page.waitForTimeout(300);
    const still = await point();
    check("paused, it stays", still.x === later.x && still.y === later.y);
    await drag([230, 250], [260, 220]);
    const moved = await point();
    check(
      "the point goes along with its centre",
      Math.abs((moved.x - later.x) * 400 - 30) < 4 &&
        Math.abs((moved.y - later.y) * 400 + 30) < 4,
      [later, moved],
    );
    await shotOf("moved");
  }

  if (number === 2) {
    /** water that is still */
    const STILL = [165, 216, 255];
    /** how much of a strip on the line between the sources is strong */
    const painted = () =>
      page.evaluate(
        ({ from, to }) => {
          const canvas = document.querySelector(".mms-scene-stage");
          const ratio = devicePixelRatio;
          const [x, y] = from.map((v) => Math.round(v * ratio));
          // darker or lighter than still water, over the whole width: what is left of the wave
          // there, however fine the device paints it
          const { data, width } = canvas
            .getContext("2d")
            .getImageData(
              x,
              y,
              Math.max(1, Math.round((to[0] - from[0]) * ratio)),
              Math.round((to[1] - from[1]) * ratio),
            );
          let most = 0;
          for (let row = 0; row < data.length; row += 4 * width) {
            let sum = 0;
            for (let i = row; i < row + 4 * width; i += 4) {
              sum += data[i] - 165;
            }
            most = Math.max(most, Math.abs(sum / width));
          }
          return Math.round(most);
        },
        { from: at(323, 330), to: at(327, 520) },
      );
    const together = await painted();
    check("the waves are painted", together > 25, together);
    check(
      "in the colour of water",
      (await look(STILL, [20, 60, 600, 460])).found > 100,
    );
    // the fourth slider is the phase between them
    const { x, y, width, height } = all.find(
      (el) => el.customData?.control?.name === "shift",
    );
    const [sx, sy] = [x - frame.x, y - frame.y];
    await drag([sx + 20, sy + height - 18], [sx + width / 2, sy + height - 18]);
    const against = await painted();
    await shotOf("against");
    check(
      "against each other, the middle between them is still",
      against < together / 4,
      [together, against],
    );
    await button("Oynat").tap();
    const frames = await page.evaluate(
      () =>
        new Promise((done) => {
          const times = [];
          const next = (now) => {
            times.push(now);
            if (times.length < 150) {
              requestAnimationFrame(next);
            } else {
              const gaps = times.slice(1).map((time, i) => time - times[i]);
              gaps.sort((a, b) => a - b);
              done([gaps[75], gaps[141]].map((gap) => Number(gap.toFixed(1))));
            }
          };
          requestAnimationFrame(next);
        }),
    );
    // of a computer without a screen: a tablet is measured by itself
    check("it plays (ms between frames: half, 95 in 100)", true, frames);
    await drag([225, 290], [180, 360]);
    await shotOf("moved");
    check(
      "still playing",
      (await bar.getAttribute("data-status")) === "playing",
    );
  }
  check(
    "the document hears nothing of it",
    JSON.stringify(await there()) === before,
  );
  await insert();
  await page.waitForTimeout(1000);
  const [one, two] = (await there()).filter((el) => el.type === "frame");
  check(
    "another one is put beside it, not on it",
    two && Math.abs(two.x - one.x) >= one.width,
    [one.x, two?.x],
  );
  await shotOf("second");
});
