/**
 * Changes that belong together. They are worked out on a draft, so that all
 * of them reach the drawing at once, or none: an error leaves it as it was.
 */
import { generateNKeysBetween } from "fractional-indexing";

import { boundsOf } from "./elements.mjs";

const BINDABLE = [
  "rectangle",
  "diamond",
  "ellipse",
  "text",
  "image",
  "frame",
  "embeddable",
  "iframe",
  "stickynote",
];
/** the middle; the editor keeps clear of exactly one half */
const MIDDLE = 0.5001;

const turn = ([x, y], [cx, cy], angle) => {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ];
};
const centerOf = (element) => {
  const [x1, y1, x2, y2] = boundsOf(element);
  return [(x1 + x2) / 2, (y1 + y2) / 2];
};

/** Around the element as it is seen, turned. */
const outerBounds = (element) => {
  const [x1, y1, x2, y2] = boundsOf(element);
  if (!element.angle) {
    return [x1, y1, x2, y2];
  }
  const corners = [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ].map((corner) => turn(corner, centerOf(element), element.angle));
  const [xs, ys] = [0, 1].map((i) => corners.map((corner) => corner[i]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const around = (all) => [
  Math.min(...all.map((b) => b[0])),
  Math.min(...all.map((b) => b[1])),
  Math.max(...all.map((b) => b[2])),
  Math.max(...all.map((b) => b[3])),
];

/** Where an arrow that comes from `from` and aims at `aim` meets a shape. */
const edgeOf = (shape, aim, from) => {
  const center = centerOf(shape);
  const [ax, ay] = turn(aim, center, -shape.angle);
  const [fx, fy] = turn(from, center, -shape.angle);
  const length = Math.hypot(fx - ax, fy - ay);
  if (!length) {
    return aim;
  }
  const [dx, dy] = [(fx - ax) / length, (fy - ay) / length];
  const gap = 5 + shape.strokeWidth / 2;
  const [w, h] = [shape.width / 2 + gap, shape.height / 2 + gap];
  const isInside = (t) => {
    const x = Math.abs(ax + dx * t - center[0]) / w;
    const y = Math.abs(ay + dy * t - center[1]) / h;
    return shape.type === "ellipse"
      ? x * x + y * y < 1
      : shape.type === "diamond"
      ? x + y < 1
      : x < 1 && y < 1;
  };
  if (isInside(length)) {
    return aim; // it starts inside
  }
  let [inside, outside] = [0, length];
  for (let i = 0; i < 40; i++) {
    const middle = (inside + outside) / 2;
    [inside, outside] = isInside(middle) ? [middle, outside] : [inside, middle];
  }
  return turn([ax + dx * outside, ay + dy * outside], center, shape.angle);
};

export class Draft {
  #note;
  #changed = new Map();
  #order;
  #moved = new Set();

  constructor(note) {
    this.#note = note;
    this.#order = note.all().map(({ id }) => id);
  }

  get(id) {
    const element = this.#changed.get(id) ?? this.#note.get(id);
    if (element.isDeleted) {
      throw new Error(`There is no element "${id}".`);
    }
    return element;
  }

  has(id) {
    try {
      return !!this.get(id);
    } catch {
      return false;
    }
  }

  /** Back to front, without those deleted. */
  elements() {
    return this.#order.filter((id) => this.has(id)).map((id) => this.get(id));
  }

  set(id, props) {
    this.#changed.set(id, { ...this.get(id), ...props });
  }

  add(elements, { behind = false } = {}) {
    const ids = elements.map((element) => {
      this.#changed.set(element.id, element);
      this.#moved.add(element.id);
      return element.id;
    });
    this.#order[behind ? "unshift" : "push"](...ids);
  }

  /** The same with the texts in them, and with what is in a frame. */
  whole(ids) {
    const wanted = new Set(ids.map((id) => this.get(id).id));
    for (const element of this.elements()) {
      if (wanted.has(element.frameId)) {
        wanted.add(element.id);
      }
    }
    for (const element of this.elements()) {
      if (wanted.has(element.containerId)) {
        wanted.add(element.id);
      }
    }
    return this.elements().filter(({ id }) => wanted.has(id));
  }

  /** Around all of them: left, top, right, bottom. */
  bounds(ids) {
    return around(ids.map((id) => outerBounds(this.get(id))));
  }

  /** What moves as one: groups stay together, texts go with their shapes. */
  #units(ids) {
    const units = new Map();
    for (const id of ids) {
      const element = this.get(id);
      const key = element.groupIds.at(-1) ?? element.containerId ?? id;
      const members = element.groupIds.length
        ? this.elements().filter((other) => other.groupIds.includes(key))
        : [this.get(key)];
      units.set(key, {
        ids: members.map((member) => member.id),
        bounds: around(members.map(outerBounds)),
      });
    }
    return [...units.values()];
  }

  move(ids, dx, dy) {
    for (const { id, x, y } of this.whole(ids)) {
      this.set(id, { x: x + dx, y: y + dy });
    }
  }

  transform(ids, { dx = 0, dy = 0, scale = 1, rotate = 0 }) {
    const elements = this.whole(ids);
    const [x1, y1, x2, y2] = around(elements.map(outerBounds));
    const pivot = [(x1 + x2) / 2, (y1 + y2) / 2];
    const angle = (rotate * Math.PI) / 180;
    if (angle && elements.some(({ type }) => type === "frame")) {
      throw new Error("Frames can't be turned.");
    }
    for (const element of elements) {
      const center = centerOf(element);
      const [cx, cy] = turn(center, pivot, angle);
      const props = {
        x: pivot[0] + (cx - pivot[0] + element.x - center[0]) * scale + dx,
        y: pivot[1] + (cy - pivot[1] + element.y - center[1]) * scale + dy,
        angle: (element.angle + angle + 4 * Math.PI) % (2 * Math.PI),
      };
      if (scale !== 1) {
        props.width = element.width * scale;
        props.height = element.height * scale;
        if (element.points) {
          props.points = element.points.map(([x, y]) => [x * scale, y * scale]);
        }
        if (element.fontSize) {
          props.fontSize = element.fontSize * scale;
        }
      }
      this.set(element.id, props);
    }
  }

  align(ids, to) {
    const units = this.#units(ids);
    const all = around(units.map(({ bounds }) => bounds));
    for (const { ids: members, bounds } of units) {
      const dx = {
        left: all[0] - bounds[0],
        center: (all[0] + all[2] - bounds[0] - bounds[2]) / 2,
        right: all[2] - bounds[2],
      }[to];
      const dy = {
        top: all[1] - bounds[1],
        middle: (all[1] + all[3] - bounds[1] - bounds[3]) / 2,
        bottom: all[3] - bounds[3],
      }[to];
      this.move(members, dx ?? 0, dy ?? 0);
    }
  }

  /** The same space between them, or `gap`. */
  distribute(ids, direction, gap) {
    const [from, to] = direction === "horizontal" ? [0, 2] : [1, 3];
    const units = this.#units(ids).sort(
      (a, b) => a.bounds[from] - b.bounds[from],
    );
    const all = around(units.map(({ bounds }) => bounds));
    const filled = units.reduce(
      (sum, { bounds }) => sum + bounds[to] - bounds[from],
      0,
    );
    const space =
      gap ?? (all[to] - all[from] - filled) / Math.max(1, units.length - 1);
    let at = all[from];
    for (const { ids: members, bounds } of units) {
      const by = at - bounds[from];
      this.move(members, from ? 0 : by, from ? by : 0);
      at += bounds[to] - bounds[from] + space;
    }
  }

  order(ids, to) {
    const moving = this.whole(ids).map(({ id }) => id);
    const wanted = new Set(moving);
    const rest = this.#order.filter((id) => !wanted.has(id));
    let at = to === "front" ? rest.length : 0;
    if (to === "forward" || to === "backward") {
      // past the next one that is there to see
      const seen = this.elements().map(({ id }) => id);
      const others = seen.filter((id) => !wanted.has(id));
      const below = others.filter(
        (id) =>
          seen.indexOf(id) <
          seen.indexOf(moving[to === "forward" ? moving.length - 1 : 0]),
      ).length;
      const next = Math.max(
        0,
        Math.min(others.length, below + (to === "forward" ? 1 : -1)),
      );
      at = next < others.length ? rest.indexOf(others[next]) : rest.length;
    }
    rest.splice(at, 0, ...moving);
    this.#order = rest;
    moving.forEach((id) => this.#moved.add(id));
  }

  /** Into a frame, just below it as the editor has it, or out of any. */
  putInFrame(ids, frameId) {
    const wanted = new Set(
      ids.flatMap((id) => [
        id,
        ...this.elements()
          .filter((element) => element.containerId === id)
          .map((element) => element.id),
      ]),
    );
    if (frameId && this.get(frameId).type !== "frame") {
      throw new Error(`"${frameId}" is not a frame.`);
    }
    for (const id of wanted) {
      if (this.get(id).type === "frame") {
        throw new Error("A frame can't be in a frame.");
      }
      this.set(id, { frameId });
      this.#moved.add(id);
    }
    if (frameId) {
      const moving = this.#order.filter((id) => wanted.has(id));
      const rest = this.#order.filter((id) => !wanted.has(id));
      rest.splice(rest.indexOf(frameId), 0, ...moving);
      this.#order = rest;
    }
  }

  /** Ties an end of an arrow to a shape, or with null sets it free. */
  bind(arrowId, end, shapeId) {
    const arrow = this.get(arrowId);
    if (arrow.type !== "arrow") {
      throw new Error("Only arrows can be tied to a shape.");
    }
    const key = `${end}Binding`;
    const other = arrow[end === "start" ? "endBinding" : "startBinding"];
    const old = arrow[key]?.elementId;
    if (old && old !== other?.elementId && this.has(old)) {
      this.set(old, {
        boundElements: (this.get(old).boundElements ?? []).filter(
          ({ id }) => id !== arrowId,
        ),
      });
    }
    if (!shapeId) {
      this.set(arrowId, { [key]: null });
      return;
    }
    const shape = this.get(shapeId);
    if (!BINDABLE.includes(shape.type) || shape.containerId) {
      throw new Error(`An arrow can't be tied to "${shapeId}".`);
    }
    this.set(arrowId, {
      [key]: {
        elementId: shapeId,
        fixedPoint: [MIDDLE, MIDDLE],
        mode: "orbit",
      },
    });
    const bound = shape.boundElements ?? [];
    if (!bound.some(({ id }) => id === arrowId)) {
      this.set(shapeId, {
        boundElements: [...bound, { id: arrowId, type: "arrow" }],
      });
    }
  }

  delete(ids, { contents = false } = {}) {
    const gone = new Set(
      ids
        .filter((id) => this.get(id))
        .flatMap((id) => {
          const element = this.get(id);
          return [
            id,
            ...this.elements()
              .filter(
                (other) =>
                  other.containerId === id ||
                  // what a control is drawn with is nothing without it
                  (element.customData?.control &&
                    other.customData?.controlShape === true &&
                    !!element.groupIds?.[0] &&
                    other.groupIds?.[0] === element.groupIds[0]) ||
                  (contents &&
                    element.type === "frame" &&
                    other.frameId === id),
              )
              .map((other) => other.id),
          ];
        }),
    );
    for (const element of this.elements()) {
      if (gone.has(element.containerId)) {
        gone.add(element.id);
      }
    }
    for (const element of this.elements()) {
      if (gone.has(element.id)) {
        continue;
      }
      const props = {};
      if (gone.has(element.frameId)) {
        props.frameId = null;
      }
      for (const key of ["startBinding", "endBinding"]) {
        if (gone.has(element[key]?.elementId)) {
          props[key] = null;
        }
      }
      if (element.boundElements?.some(({ id }) => gone.has(id))) {
        props.boundElements = element.boundElements.filter(
          ({ id }) => !gone.has(id),
        );
      }
      if (Object.keys(props).length) {
        this.set(element.id, props);
      }
    }
    for (const id of gone) {
      this.set(id, { isDeleted: true });
    }
    return gone.size;
  }

  /** Ends of arrows go where their shapes have gone. */
  #followShapes() {
    for (const arrow of this.elements()) {
      const ends = [arrow.startBinding, arrow.endBinding];
      if (
        arrow.type !== "arrow" ||
        arrow.elbowed ||
        !ends.some(
          (end) =>
            end &&
            (this.#changed.has(end.elementId) || this.#changed.has(arrow.id)),
        )
      ) {
        continue;
      }
      const points = arrow.points.map(([x, y]) => [arrow.x + x, arrow.y + y]);
      const last = points.length - 1;
      const aims = ends.map((end) => {
        const shape = end && this.has(end.elementId) && this.get(end.elementId);
        return (
          shape && {
            shape,
            inside: end.mode === "inside",
            at: turn(
              [
                shape.x + shape.width * end.fixedPoint[0],
                shape.y + shape.height * end.fixedPoint[1],
              ],
              centerOf(shape),
              shape.angle,
            ),
          }
        );
      });
      aims.forEach((aim, i) => {
        if (!aim) {
          return;
        }
        const other = aims[1 - i];
        const from = last === 1 && other ? other.at : points[i ? last - 1 : 1];
        points[i ? last : 0] = aim.inside
          ? aim.at
          : edgeOf(aim.shape, aim.at, from);
      });
      const [[x, y]] = points;
      const [xs, ys] = [0, 1].map((i) => points.map((point) => point[i]));
      this.set(arrow.id, {
        x,
        y,
        points: points.map(([px, py]) => [px - x, py - y]),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
      });
      const label = arrow.boundElements?.find(({ type }) => type === "text");
      if (label && this.has(label.id)) {
        const { width, height } = this.get(label.id);
        const [cx, cy] =
          points.length % 2
            ? points[(points.length - 1) / 2]
            : [0, 1].map(
                (i) =>
                  (points[points.length / 2 - 1][i] +
                    points[points.length / 2][i]) /
                  2,
              );
        this.set(label.id, { x: cx - width / 2, y: cy - height / 2 });
      }
    }
  }

  /** Everything that is different now. */
  finish() {
    this.#followShapes();
    const indexOf = (id) =>
      (this.#changed.get(id) ?? this.#note.find(id))?.index ?? null;
    const place = (ids, low, high) => {
      generateNKeysBetween(low, high, ids.length).forEach((index, i) =>
        this.#changed.set(ids[i], {
          ...(this.#changed.get(ids[i]) ?? this.#note.find(ids[i])),
          index,
        }),
      );
    };
    try {
      for (let i = 0; i < this.#order.length; i++) {
        const start = i;
        while (this.#moved.has(this.#order[i])) {
          i++;
        }
        if (i > start) {
          place(
            this.#order.slice(start, i),
            start ? indexOf(this.#order[start - 1]) : null,
            i < this.#order.length ? indexOf(this.#order[i]) : null,
          );
        }
      }
    } catch {
      place(this.#order, null, null); // two had the same place
    }
    return [...this.#changed.values()];
  }
}
