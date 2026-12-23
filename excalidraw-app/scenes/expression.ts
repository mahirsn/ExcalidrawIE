/**
 * Formulas in a document, such as `r * cos(theta)`. They are read into a tree
 * of the few things known here and reckoned from that: nothing of a document
 * is ever run as a program.
 */
export type Formula = {
  readonly text: string;
  /** the names it asks for */
  readonly names: readonly string[];
  readonly value: (look: (name: string) => number) => number;
};

const MOST_LETTERS = 1000;
const DEEPEST = 40;

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
};
/** by name: how many arguments, at least and at most, and what it does */
const FUNCTIONS: Record<
  string,
  readonly [number, number, (...values: number[]) => number]
> = {
  sin: [1, 1, Math.sin],
  cos: [1, 1, Math.cos],
  tan: [1, 1, Math.tan],
  asin: [1, 1, Math.asin],
  acos: [1, 1, Math.acos],
  atan: [1, 1, Math.atan],
  atan2: [2, 2, Math.atan2],
  sqrt: [1, 1, Math.sqrt],
  abs: [1, 1, Math.abs],
  exp: [1, 1, Math.exp],
  ln: [1, 1, Math.log],
  log: [1, 1, Math.log10],
  sign: [1, 1, Math.sign],
  floor: [1, 1, Math.floor],
  round: [1, 1, Math.round],
  hypot: [2, 2, Math.hypot],
  min: [2, 8, Math.min],
  max: [2, 8, Math.max],
  mod: [2, 2, (a, b) => a - b * Math.floor(a / b)],
  clamp: [3, 3, (value, least, most) => Math.min(most, Math.max(least, value))],
  /** `if(condition, then, else)`: anything but 0 is true */
  if: [3, 3, (condition, yes, no) => (condition ? yes : no)],
};

type Reckon = Formula["value"];
type Token = { kind: "number" | "name" | "sign"; text: string };

const TOKENS =
  /\s*(?:(\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([A-Za-z_][A-Za-z_\d]*)|(<=|>=|==|!=|&&|\|\||[-+*/^(),<>!]))/iy;

const tokensOf = (text: string): Token[] | null => {
  const tokens: Token[] = [];
  TOKENS.lastIndex = 0;
  let end = 0;
  while (end < text.trimEnd().length) {
    const match = TOKENS.exec(text);
    if (!match) {
      return null;
    }
    end = TOKENS.lastIndex;
    const [, number, name, sign] = match;
    tokens.push(
      number !== undefined
        ? { kind: "number", text: number }
        : name !== undefined
        ? { kind: "name", text: name }
        : { kind: "sign", text: sign },
    );
  }
  return tokens;
};

/** From the loosest to the tightest. */
const LEVELS: Record<string, (a: number, b: number) => number>[] = [
  { "||": (a, b) => (a || b ? 1 : 0) },
  { "&&": (a, b) => (a && b ? 1 : 0) },
  {
    "<": (a, b) => (a < b ? 1 : 0),
    ">": (a, b) => (a > b ? 1 : 0),
    "<=": (a, b) => (a <= b ? 1 : 0),
    ">=": (a, b) => (a >= b ? 1 : 0),
    "==": (a, b) => (a === b ? 1 : 0),
    "!=": (a, b) => (a !== b ? 1 : 0),
  },
  { "+": (a, b) => a + b, "-": (a, b) => a - b },
  { "*": (a, b) => a * b, "/": (a, b) => a / b },
];

class Wrong extends Error {}

const parse = (tokens: readonly Token[], names: Set<string>): Reckon => {
  let at = 0;
  let deep = 0;
  const isNext = (sign: string) =>
    tokens[at]?.kind === "sign" && tokens[at].text === sign;
  const take = (sign: string) => {
    if (!isNext(sign)) {
      throw new Wrong(`"${sign}"`);
    }
    at++;
  };

  const level = (index: number): Reckon => {
    if (index === LEVELS.length) {
      return unary();
    }
    let left = level(index + 1);
    for (;;) {
      const token = tokens[at];
      const operate =
        token?.kind === "sign" && Object.hasOwn(LEVELS[index], token.text)
          ? LEVELS[index][token.text]
          : null;
      if (!operate) {
        return left;
      }
      at++;
      const [a, b] = [left, level(index + 1)];
      left = (look) => operate(a(look), b(look));
    }
  };
  const unary = (): Reckon => {
    if (++deep > DEEPEST) {
      throw new Wrong("too deep");
    }
    try {
      if (isNext("-")) {
        at++;
        const inner = unary();
        return (look) => -inner(look);
      }
      if (isNext("+")) {
        at++;
        return unary();
      }
      if (isNext("!")) {
        at++;
        const inner = unary();
        return (look) => (inner(look) ? 0 : 1);
      }
      const base = single();
      if (isNext("^")) {
        at++;
        const power = unary();
        return (look) => base(look) ** power(look);
      }
      return base;
    } finally {
      deep--;
    }
  };
  const single = (): Reckon => {
    const token = tokens[at++];
    if (!token) {
      throw new Wrong("it ends too early");
    }
    if (token.kind === "number") {
      const value = Number(token.text);
      return () => value;
    }
    if (token.kind === "name") {
      const { text } = token;
      if (isNext("(")) {
        if (!Object.hasOwn(FUNCTIONS, text)) {
          throw new Wrong(`${text}()`);
        }
        const [least, most, run] = FUNCTIONS[text];
        at++;
        const values: Reckon[] = [];
        if (!isNext(")")) {
          values.push(level(0));
          while (isNext(",")) {
            at++;
            values.push(level(0));
          }
        }
        take(")");
        if (values.length < least || values.length > most) {
          throw new Wrong(`${text}()`);
        }
        return (look) => run(...values.map((value) => value(look)));
      }
      if (Object.hasOwn(CONSTANTS, text)) {
        const value = CONSTANTS[text];
        return () => value;
      }
      names.add(text);
      return (look) => look(text);
    }
    if (token.text === "(") {
      if (++deep > DEEPEST) {
        throw new Wrong("too deep");
      }
      const inner = level(0);
      deep--;
      take(")");
      return inner;
    }
    throw new Wrong(`"${token.text}"`);
  };

  const whole = level(0);
  if (at < tokens.length) {
    throw new Wrong(`"${tokens[at].text}"`);
  }
  return whole;
};

/** The formula, or what is wrong with it. */
export const readFormula = (
  given: unknown,
): { formula: Formula } | { wrong: string } => {
  if (typeof given === "number" && Number.isFinite(given)) {
    return {
      formula: { text: String(given), names: [], value: () => given },
    };
  }
  if (typeof given !== "string" || !given.trim()) {
    return { wrong: "empty" };
  }
  if (given.length > MOST_LETTERS) {
    return { wrong: "too long" };
  }
  const tokens = tokensOf(given);
  if (!tokens) {
    return { wrong: "unknown sign" };
  }
  const names = new Set<string>();
  try {
    const value = parse(tokens, names);
    return { formula: { text: given.trim(), names: [...names], value } };
  } catch (error) {
    if (error instanceof Wrong) {
      return { wrong: error.message };
    }
    throw error;
  }
};
