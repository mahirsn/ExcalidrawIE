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
  /**
   * The same for many places at once, much faster: `look` may give a list for
   * a name. What comes back is only good until this is called again.
   */
  readonly values: (look: (name: string) => Many, count: number) => Many;
};
/** one number for all places, or one for each */
export type Many = number | Float64Array;

const MOST_LETTERS = 1000;
const DEEPEST = 40;

const choose = (condition: number, yes: number, no: number) =>
  condition ? yes : no;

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
  // Math.hypot is several times slower, for lengths no drawing has
  hypot: [2, 2, (a, b) => Math.sqrt(a * a + b * b)],
  min: [2, 8, Math.min],
  max: [2, 8, Math.max],
  mod: [2, 2, (a, b) => a - b * Math.floor(a / b)],
  clamp: [3, 3, (value, least, most) => Math.min(most, Math.max(least, value))],
  /** `if(condition, then, else)`: anything but 0 is true */
  if: [3, 3, choose],
};

type Reckon = { value: Formula["value"]; values: Formula["values"] };

const constant = (value: number): Reckon => ({
  value: () => value,
  values: () => value,
});

/** What an operation makes of its parts. */
const operation = (
  run: (...values: number[]) => number,
  parts: readonly Reckon[],
): Reckon => {
  let made = new Float64Array(0);
  const [first, second] = parts;
  return {
    value:
      parts.length === 1
        ? (look) => run(first.value(look))
        : parts.length === 2
        ? (look) => run(first.value(look), second.value(look))
        : (look) => run(...parts.map((part) => part.value(look))),
    values: (look, count) => {
      if (run === choose) {
        const which = first.values(look, count);
        if (typeof which === "number") {
          // alike everywhere: the other half needn't be reckoned
          return parts[which ? 1 : 2].values(look, count);
        }
      }
      const given = parts.map((part) => part.values(look, count));
      if (given.every((many) => typeof many === "number")) {
        return run(...(given as number[]));
      }
      if (made.length !== count) {
        made = new Float64Array(count);
      }
      const [a, b] = given;
      if (given.length === 1) {
        for (let i = 0; i < count; i++) {
          made[i] = run((a as Float64Array)[i]);
        }
      } else if (given.length === 2) {
        if (typeof a === "number") {
          for (let i = 0; i < count; i++) {
            made[i] = run(a, (b as Float64Array)[i]);
          }
        } else if (typeof b === "number") {
          for (let i = 0; i < count; i++) {
            made[i] = run(a[i], b);
          }
        } else {
          for (let i = 0; i < count; i++) {
            made[i] = run(a[i], b[i]);
          }
        }
      } else {
        const values = given.map(Number);
        for (let i = 0; i < count; i++) {
          for (let k = 0; k < given.length; k++) {
            const many = given[k];
            values[k] = typeof many === "number" ? many : many[i];
          }
          made[i] = run(...values);
        }
      }
      return made;
    },
  };
};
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
      left = operation(operate, [left, level(index + 1)]);
    }
  };
  const unary = (): Reckon => {
    if (++deep > DEEPEST) {
      throw new Wrong("too deep");
    }
    try {
      if (isNext("-")) {
        at++;
        return operation((value) => -value, [unary()]);
      }
      if (isNext("+")) {
        at++;
        return unary();
      }
      if (isNext("!")) {
        at++;
        return operation((value) => (value ? 0 : 1), [unary()]);
      }
      const base = single();
      if (isNext("^")) {
        at++;
        return operation((a, b) => a ** b, [base, unary()]);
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
      return constant(Number(token.text));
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
        return operation(run, values);
      }
      if (Object.hasOwn(CONSTANTS, text)) {
        return constant(CONSTANTS[text]);
      }
      names.add(text);
      return { value: (look) => look(text), values: (look) => look(text) };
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
      formula: { text: String(given), names: [], ...constant(given) },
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
    const reckon = parse(tokens, names);
    return { formula: { text: given.trim(), names: [...names], ...reckon } };
  } catch (error) {
    if (error instanceof Wrong) {
      return { wrong: error.message };
    }
    throw error;
  }
};
