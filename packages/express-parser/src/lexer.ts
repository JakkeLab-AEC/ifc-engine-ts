export type TokenKind = "identifier" | "number" | "string" | "symbol";

export interface Token {
  kind: TokenKind;
  text: string;
  offset: number;
  endOffset: number;
  line: number;
  column: number;
}

export class ExpressSyntaxError extends SyntaxError {
  constructor(message: string, readonly line: number, readonly column: number) {
    super(message + " at " + line + ":" + column);
    this.name = "ExpressSyntaxError";
  }
}

const identifierStart = /[A-Za-z_]/;
const identifierPart = /[A-Za-z_0-9]/;
const digit = /[0-9]/;
const symbols = new Set("()[]{}.,;:=?+-*/<>\\|!%");
// Longest first: the three- and four-character EXPRESS operators must win.
const multiSymbols = [":<>:", ":=:", "<*", "**", "<=", ">=", "<>", ":=", "||", ".."];

/** Tokenizes EXPRESS source without changing its spelling or source offsets. */
export function tokenize(source: string): Token[] {
  const result: Token[] = [];
  let offset = 0;
  let line = 1;
  let column = 1;

  function advance(): string {
    const char = source[offset++];
    if (char === "\r") {
      line++;
      column = 1;
    } else if (char === "\n") {
      if (source[offset - 2] !== "\r") line++;
      column = 1;
    } else {
      column++;
    }
    return char;
  }

  function error(message: string, atLine = line, atColumn = column): never {
    throw new ExpressSyntaxError(message, atLine, atColumn);
  }

  while (offset < source.length) {
    const char = source[offset];
    if (/\s|\uFEFF/.test(char)) {
      advance();
      continue;
    }

    if (source.startsWith("--", offset)) {
      while (offset < source.length && source[offset] !== "\r" && source[offset] !== "\n") advance();
      continue;
    }

    if (source.startsWith("(*", offset)) {
      const startLine = line;
      const startColumn = column;
      advance();
      advance();
      let depth = 1;
      while (offset < source.length && depth > 0) {
        if (source.startsWith("(*", offset)) {
          advance();
          advance();
          depth++;
        } else if (source.startsWith("*)", offset)) {
          advance();
          advance();
          depth--;
        } else {
          advance();
        }
      }
      if (depth !== 0) error("Unterminated comment", startLine, startColumn);
      continue;
    }

    const start = offset;
    const startLine = line;
    const startColumn = column;
    let kind: TokenKind;

    if (identifierStart.test(char)) {
      kind = "identifier";
      advance();
      while (offset < source.length && identifierPart.test(source[offset])) advance();
    } else if (digit.test(char) || (char === "." && digit.test(source[offset + 1] ?? ""))) {
      kind = "number";
      if (char !== ".") {
        while (offset < source.length && digit.test(source[offset])) advance();
      }
      if (source[offset] === ".") {
        advance();
        while (offset < source.length && digit.test(source[offset])) advance();
      }
      if (source[offset] === "E" || source[offset] === "e") {
        advance();
        if (source[offset] === "+" || source[offset] === "-") advance();
        if (!digit.test(source[offset] ?? "")) error("Invalid exponent", startLine, startColumn);
        while (offset < source.length && digit.test(source[offset])) advance();
      }
    } else if (char === "'" || char === '"') {
      kind = "string";
      const quote = advance();
      let closed = false;
      while (offset < source.length) {
        const next = advance();
        if (next === quote) {
          if (source[offset] === quote) {
            advance();
          } else {
            closed = true;
            break;
          }
        }
      }
      if (!closed) error("Unterminated string", startLine, startColumn);
    } else if (symbols.has(char)) {
      kind = "symbol";
      const operator = multiSymbols.find((candidate) => source.startsWith(candidate, offset));
      for (let index = 0; index < (operator?.length ?? 1); index++) advance();
    } else {
      error("Unexpected character " + JSON.stringify(char));
    }

    result.push({
      kind,
      text: source.slice(start, offset),
      offset: start,
      endOffset: offset,
      line: startLine,
      column: startColumn,
    });
  }
  return result;
}
