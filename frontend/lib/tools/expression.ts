/**
 * A calculator that parses what was typed instead of evaluating it: a tokenizer, a
 * precedence-climbing parser into a small tree, and an evaluator over that tree.
 * Nothing here can reach `eval`, `Function` or the page, whatever the text says.
 *
 * Besides the usual operators it reads percentages the way people say them
 * (`20% of 150`, `80 + 15%`), bitwise operators on integers, hex/binary/octal
 * literals and the common maths functions.
 */

export class ExpressionError extends Error {}

type Token =
  | { type: "number"; value: number }
  | { type: "name"; value: string }
  | { type: "op"; value: string };

type Node =
  | { type: "number"; value: number }
  | { type: "percent"; of: Node }
  | { type: "negate"; of: Node }
  | { type: "factorial"; of: Node }
  | { type: "binary"; op: string; left: Node; right: Node }
  | { type: "call"; name: string; args: Node[] };

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

const FUNCTIONS: Record<string, { arity: number | "any"; run: (...args: number[]) => number }> = {
  sqrt: { arity: 1, run: Math.sqrt },
  cbrt: { arity: 1, run: Math.cbrt },
  abs: { arity: 1, run: Math.abs },
  ln: { arity: 1, run: Math.log },
  log: { arity: 1, run: Math.log10 },
  log10: { arity: 1, run: Math.log10 },
  log2: { arity: 1, run: Math.log2 },
  exp: { arity: 1, run: Math.exp },
  sin: { arity: 1, run: Math.sin },
  cos: { arity: 1, run: Math.cos },
  tan: { arity: 1, run: Math.tan },
  asin: { arity: 1, run: Math.asin },
  acos: { arity: 1, run: Math.acos },
  atan: { arity: 1, run: Math.atan },
  floor: { arity: 1, run: Math.floor },
  ceil: { arity: 1, run: Math.ceil },
  round: { arity: 1, run: Math.round },
  trunc: { arity: 1, run: Math.trunc },
  sign: { arity: 1, run: Math.sign },
  deg: { arity: 1, run: (radians) => (radians * 180) / Math.PI },
  rad: { arity: 1, run: (degrees) => (degrees * Math.PI) / 180 },
  pow: { arity: 2, run: Math.pow },
  min: { arity: "any", run: Math.min },
  max: { arity: "any", run: Math.max },
  avg: { arity: "any", run: (...values) => values.reduce((sum, v) => sum + v, 0) / values.length },
  sum: { arity: "any", run: (...values) => values.reduce((sum, v) => sum + v, 0) },
};

/** The words that join operands; everything else non-numeric must be a constant or function. */
const WORD_OPERATORS = new Set(["mod", "xor", "of"]);

const OPERATOR_SYMBOLS = ["<<", ">>", "**", "+", "-", "*", "/", "%", "^", "(", ")", ",", "!", "&", "|"];

function tokenize(source: string): Token[] {
  const text = source.toLowerCase().replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-");
  const tokens: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const rest = text.slice(at);
    const space = /^\s+/.exec(rest);
    if (space) {
      at += space[0].length;
      continue;
    }
    const prefixed = /^0([xbo])([0-9a-f_]+)/.exec(rest);
    const decimal = /^(?:\d[\d_]*\.?\d*|\.\d+)(?:e[-+]?\d+)?/.exec(rest);
    const name = /^[a-z][a-z0-9]*/.exec(rest);
    if (prefixed) {
      const radix = { x: 16, b: 2, o: 8 }[prefixed[1] as "x" | "b" | "o"];
      const digits = prefixed[2].replace(/_/g, "");
      const value = parseInt(digits, radix);
      if (Number.isNaN(value) || digits.toLowerCase().split("").some((d) => parseInt(d, 16) >= radix)) throw new ExpressionError("bad number");
      tokens.push({ type: "number", value });
      at += prefixed[0].length;
    } else if (decimal) {
      tokens.push({ type: "number", value: Number(decimal[0].replace(/_/g, "")) });
      at += decimal[0].length;
    } else if (name) {
      tokens.push({ type: "name", value: name[0] });
      at += name[0].length;
    } else {
      const symbol = OPERATOR_SYMBOLS.find((s) => rest.startsWith(s));
      if (!symbol) throw new ExpressionError(`unexpected "${rest[0]}"`);
      tokens.push({ type: "op", value: symbol === "**" ? "^" : symbol });
      at += symbol.length;
    }
  }
  return tokens;
}

/** Binary operators by binding strength, weakest first. Each level is left-associative. */
const LEVELS: string[][] = [["|"], ["xor"], ["&"], ["<<", ">>"], ["+", "-"], ["*", "/", "mod", "%", "of"]];

class Parser {
  private at = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    const node = this.level(0);
    if (this.at < this.tokens.length) throw new ExpressionError("unexpected input");
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.at];
  }

  private isOperator(token: Token | undefined, ops: string[]): token is Token {
    if (!token) return false;
    if (token.type === "op") return ops.includes(token.value);
    return token.type === "name" && WORD_OPERATORS.has(token.value) && ops.includes(token.value);
  }

  /** Whether the token after the current `%` begins an operand, which makes `%` a remainder rather than "percent". */
  private startsOperand(token: Token | undefined): boolean {
    if (!token) return false;
    if (token.type === "number") return true;
    if (token.type === "name") return !WORD_OPERATORS.has(token.value);
    return token.value === "(" || token.value === "-" || token.value === "+";
  }

  private level(depth: number): Node {
    if (depth === LEVELS.length) return this.unary();
    let left = this.level(depth + 1);
    for (;;) {
      const token = this.peek();
      if (!this.isOperator(token, LEVELS[depth])) return left;
      this.at += 1;
      const op = String(token.value);
      left = { type: "binary", op, left, right: this.level(depth + 1) };
    }
  }

  private unary(): Node {
    const token = this.peek();
    if (token?.type === "op" && (token.value === "-" || token.value === "+")) {
      this.at += 1;
      const operand = this.unary();
      return token.value === "-" ? { type: "negate", of: operand } : operand;
    }
    return this.power();
  }

  /** Right-associative, and tighter than a leading minus: `-2^2` is `-4`. */
  private power(): Node {
    const base = this.postfix();
    const token = this.peek();
    if (token?.type === "op" && token.value === "^") {
      this.at += 1;
      return { type: "binary", op: "^", left: base, right: this.unary() };
    }
    return base;
  }

  private postfix(): Node {
    let node = this.primary();
    for (;;) {
      const token = this.peek();
      if (token?.type !== "op") return node;
      if (token.value === "!") {
        this.at += 1;
        node = { type: "factorial", of: node };
      } else if (token.value === "%" && !this.startsOperand(this.tokens[this.at + 1])) {
        this.at += 1;
        node = { type: "percent", of: node };
      } else {
        return node;
      }
    }
  }

  private primary(): Node {
    const token = this.tokens[this.at++];
    if (!token) throw new ExpressionError("incomplete");
    if (token.type === "number") return token;
    if (token.type === "name") {
      if (token.value in CONSTANTS) return { type: "number", value: CONSTANTS[token.value] };
      if (!(token.value in FUNCTIONS)) throw new ExpressionError(`unknown "${token.value}"`);
      return this.call(token.value);
    }
    if (token.value !== "(") throw new ExpressionError("unexpected operator");
    const inside = this.level(0);
    this.expect(")");
    return inside;
  }

  private call(name: string): Node {
    this.expect("(");
    const args: Node[] = [];
    if (!this.isOperator(this.peek(), [")"])) {
      do args.push(this.level(0));
      while (this.accept(","));
    }
    this.expect(")");
    const { arity } = FUNCTIONS[name];
    if ((arity === "any" && args.length === 0) || (arity !== "any" && args.length !== arity)) throw new ExpressionError(`${name} takes ${arity} arguments`);
    return { type: "call", name, args };
  }

  private accept(op: string): boolean {
    const token = this.peek();
    if (token?.type === "op" && token.value === op) {
      this.at += 1;
      return true;
    }
    return false;
  }

  private expect(op: string) {
    if (!this.accept(op)) throw new ExpressionError(`expected "${op}"`);
  }
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new ExpressionError("factorial needs a whole number from 0 to 170");
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

function wholeNumber(value: number): bigint {
  if (!Number.isSafeInteger(value)) throw new ExpressionError("bitwise operators need whole numbers");
  return BigInt(value);
}

function bitwise(op: string, left: number, right: number): number {
  const a = wholeNumber(left);
  const b = wholeNumber(right);
  switch (op) {
    case "&":
      return Number(a & b);
    case "|":
      return Number(a | b);
    case "xor":
      return Number(a ^ b);
    case "<<":
      return Number(a << b);
    default:
      return Number(a >> b);
  }
}

function binary(op: string, left: Node, right: Node): number {
  // "80 + 15%" means 15% *of 80* added on; "20% of 150" is a share of the right side.
  if ((op === "+" || op === "-") && right.type === "percent") {
    const base = evaluateNode(left);
    const share = evaluateNode(right.of) / 100;
    return op === "+" ? base * (1 + share) : base * (1 - share);
  }
  const a = evaluateNode(left);
  const b = evaluateNode(right);
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
    case "of":
      return a * b;
    case "/":
      if (b === 0) throw new ExpressionError("division by zero");
      return a / b;
    case "%":
    case "mod":
      if (b === 0) throw new ExpressionError("division by zero");
      return a % b;
    case "^":
      return Math.pow(a, b);
    default:
      return bitwise(op, a, b);
  }
}

function evaluateNode(node: Node): number {
  switch (node.type) {
    case "number":
      return node.value;
    case "percent":
      return evaluateNode(node.of) / 100;
    case "negate":
      return -evaluateNode(node.of);
    case "factorial":
      return factorial(evaluateNode(node.of));
    case "binary":
      return binary(node.op, node.left, node.right);
    case "call":
      return FUNCTIONS[node.name].run(...node.args.map(evaluateNode));
  }
}

/** Whether the tree does anything: a lone number is not a calculation worth answering. */
function isCalculation(node: Node): boolean {
  return node.type !== "number";
}

/**
 * The value of a typed expression, or `null` when the text is not one (a word, a
 * lone number, an unknown name) or has no answer (dividing by zero).
 */
export function evaluateExpression(source: string): number | null {
  try {
    const tree = new Parser(tokenize(source)).parse();
    if (!isCalculation(tree)) return null;
    const value = evaluateNode(tree);
    return Number.isFinite(value) ? value : null;
  } catch (error) {
    if (error instanceof ExpressionError) return null;
    throw error;
  }
}
