import { aboveButtons, placeBeside, placeMenu } from "./place";

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const SCREEN = box(8, 8, 1184, 784);

describe("a menu", () => {
  it("stays below its button where it fits", () => {
    const place = placeMenu(
      box(500, 144, 200, 300),
      box(500, 100, 200, 40),
      SCREEN,
    );
    expect(place).toEqual({ x: 0, y: 0, maxHeight: 648 });
  });

  it("goes above when there is more room, and never over its button", () => {
    const button = box(500, 700, 200, 40);
    const menu = box(500, 744, 200, 300);
    const { y, maxHeight } = placeMenu(menu, button, SCREEN);
    expect(menu.bottom + y).toBe(696);
    expect(maxHeight).toBe(688);
  });

  it("is shortened where neither side has room", () => {
    const { y, maxHeight } = placeMenu(
      box(500, 444, 200, 900),
      box(500, 400, 200, 40),
      SCREEN,
    );
    // above: 388, below: 348
    expect(maxHeight).toBe(388);
    expect(444 + y).toBe(8);
  });

  it("moves in from the sides", () => {
    const button = box(0, 100, 40, 40);
    expect(placeMenu(box(-120, 144, 200, 100), button, SCREEN).x).toBe(128);
    expect(placeMenu(box(1100, 144, 200, 100), button, SCREEN).x).toBe(-108);
  });

  it("that opens upwards comes down where that is better", () => {
    const button = box(500, 60, 200, 40);
    const menu = box(500, -244, 200, 300);
    const { y } = placeMenu(menu, button, SCREEN);
    expect(menu.top + y).toBe(104);
  });
});

describe("a menu above the buttons in the corners", () => {
  const button = box(480, 395, 40, 40);
  const menu = box(312, 440, 280, 560);
  const free = box(8, 8, 584, 944);
  const help = box(548, 908, 36, 36);
  it("ends above those that it would lie on, and only those", () => {
    const to = (one: ReturnType<typeof box>) =>
      aboveButtons(menu, button, free, [one]).bottom;
    expect(to(help)).toBe(900);
    expect(to(box(16, 908, 100, 36))).toBe(952);
    // it opens downwards from a button that is lower than they are
    expect(aboveButtons(menu, help, free, [help]).bottom).toBe(952);
  });
});

describe("a menu of a scene", () => {
  const menu = box(800, 144, 280, 284);
  const bar = box(930, 100, 150, 40);
  const at = (scene: ReturnType<typeof box>) => {
    const place = placeBeside(menu, bar, SCREEN, scene);
    return place && [menu.left + place.x, menu.top + place.y];
  };

  it("goes where there is room beside it", () => {
    expect(at(box(300, 144, 580, 300))).toEqual([888, 144]);
    expect(at(box(500, 144, 580, 300))).toEqual([800, 452]);
    expect(at(box(500, 144, 580, 500))).toEqual([212, 144]);
  });

  it("goes nowhere when the scene fills the screen", () => {
    expect(at(box(0, 144, 1200, 700))).toBeUndefined();
  });
});
