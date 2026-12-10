export type StepValue =
  | { kind: "null" }
  | { kind: "derived" }
  | { kind: "integer"; value: number }
  | { kind: "real"; value: number }
  | { kind: "string"; value: string }
  | { kind: "reference"; id: number }
  | { kind: "enum"; value: string }
  | { kind: "aggregate"; values: StepValue[] }
  | { kind: "typed"; type: string; value: StepValue };

const identifier = /^[A-Za-z_][A-Za-z_0-9]*$/;
const MAX_DEPTH = 64;

/** IFC4-compatible ASCII STEP string; non-ASCII code points use X2/X4 controls. */
export function encodeStepString(value: string): string {
  let encoded = "'";
  for (let index = 0; index < value.length;) {
    const code = value.codePointAt(index)!;
    if (code >= 0xd800 && code <= 0xdfff) throw new Error("Unpaired UTF-16 surrogate");
    index += code > 0xffff ? 2 : 1;
    if (code === 0x27) encoded += "''";
    else if (code === 0x5c) encoded += "\\\\";
    else if (code >= 0x20 && code <= 0x7e) encoded += String.fromCodePoint(code);
    else if (code <= 0xffff) encoded += "\\X2\\" + code.toString(16).toUpperCase().padStart(4, "0") + "\\X0\\";
    else encoded += "\\X4\\" + code.toString(16).toUpperCase().padStart(8, "0") + "\\X0\\";
  }
  return encoded + "'";
}

/** Decode a single quoted STEP string token. Legacy \S\ and code-page controls are not supported. */
export function decodeStepString(token: string): string {
  if (!token.startsWith("'") || !token.endsWith("'")) throw new Error("Invalid STEP string token");
  let value = "";
  for (let index = 1; index < token.length - 1;) {
    const char = token[index];
    if (char === "'") {
      if (token[index + 1] !== "'") throw new Error("Unescaped apostrophe");
      value += "'";
      index += 2;
    } else if (char === "\\") {
      if (token[index + 1] === "\\") {
        value += "\\";
        index += 2;
        continue;
      }
      const kind = token.slice(index + 1, index + 3).toUpperCase();
      if ((kind === "X2" || kind === "X4") && token[index + 3] === "\\") {
        const end = token.toUpperCase().indexOf("\\X0\\", index + 4);
        if (end < 0) throw new Error("Unterminated STEP Unicode control");
        const hex = token.slice(index + 4, end);
        const width = kind === "X2" ? 4 : 8;
        if (!hex || hex.length % width !== 0 || !/^[0-9A-F]+$/i.test(hex)) {
          throw new Error("Invalid STEP Unicode control");
        }
        for (let offset = 0; offset < hex.length; offset += width) {
          const code = Number.parseInt(hex.slice(offset, offset + width), 16);
          if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
            throw new Error("Invalid STEP Unicode code point");
          }
          value += String.fromCodePoint(code);
        }
        index = end + 4;
      } else if (token.slice(index + 1, index + 3).toUpperCase() === "X\\") {
        const hex = token.slice(index + 3, index + 5);
        if (!/^[0-9A-F]{2}$/i.test(hex)) throw new Error("Invalid STEP byte control");
        value += String.fromCharCode(Number.parseInt(hex, 16));
        index += 5;
      } else {
        throw new Error("Unsupported STEP string control");
      }
    } else {
      if (char.charCodeAt(0) < 0x20 || char.charCodeAt(0) > 0x7e) {
        throw new Error("Non-ASCII STEP string character");
      }
      value += char;
      index++;
    }
  }
  return value;
}

export function encodeStepValue(value: StepValue): string {
  function encode(item: StepValue, depth: number): string {
    if (depth > MAX_DEPTH) throw new Error("STEP value nesting limit exceeded");
    switch (item.kind) {
      case "null": return "$";
      case "derived": return "*";
      case "integer":
        if (!Number.isSafeInteger(item.value)) throw new Error("Invalid STEP integer");
        return String(item.value);
      case "real":
        if (!Number.isFinite(item.value)) throw new Error("Invalid STEP real");
        { const text = String(item.value); return /[.Ee]/.test(text) ? text : text + "."; }
      case "string": return encodeStepString(item.value);
      case "reference":
        if (!Number.isSafeInteger(item.id) || item.id < 1) throw new Error("Invalid STEP reference");
        return "#" + item.id;
      case "enum":
        if (!identifier.test(item.value)) throw new Error("Invalid STEP enumeration");
        return "." + item.value.toUpperCase() + ".";
      case "aggregate": return "(" + item.values.map((entry) => encode(entry, depth + 1)).join(",") + ")";
      case "typed":
        if (!identifier.test(item.type)) throw new Error("Invalid STEP type name");
        return item.type.toUpperCase() + "(" + encode(item.value, depth + 1) + ")";
      default:
        throw new Error("Unsupported STEP value kind");
    }
  }
  return encode(value, 0);
}

/** Parse one supported STEP value. Enumeration and logical tokens share a lexical form. */
export function decodeStepValue(source: string, options: { maxChars?: number } = {}): StepValue {
  if (source.length > (options.maxChars ?? 1_000_000)) throw new Error("STEP value exceeds size limit");
  let index = 0;
  const skip = () => { while (/\s/.test(source[index] ?? "") && index < source.length) index++; };
  const fail = (message: string): never => { throw new Error(message + " at offset " + index); };
  const take = (char: string) => { skip(); if (source[index] !== char) fail("Expected " + char); index++; };

  function parse(depth: number): StepValue {
    if (depth > MAX_DEPTH) fail("STEP value nesting limit exceeded");
    skip();
    const char = source[index];
    if (char === "$" || char === "*") {
      index++;
      return { kind: char === "$" ? "null" : "derived" };
    }
    if (char === "'") {
      const start = index++;
      while (index < source.length) {
        if (source[index] === "'" && source[index + 1] === "'") { index += 2; continue; }
        if (source[index++] === "'") return { kind: "string", value: decodeStepString(source.slice(start, index)) };
      }
      return fail("Unclosed STEP string");
    }
    if (char === "#") {
      index++;
      const match = /^\d+/.exec(source.slice(index));
      if (!match) return fail("Invalid STEP reference");
      index += match[0].length;
      const id = Number(match[0]);
      if (!Number.isSafeInteger(id) || id < 1) fail("Invalid STEP reference");
      return { kind: "reference", id };
    }
    if (char === "(") {
      index++;
      const values: StepValue[] = [];
      skip();
      if (source[index] === ")") { index++; return { kind: "aggregate", values }; }
      while (true) {
        values.push(parse(depth + 1));
        skip();
        if (source[index] === ")") { index++; break; }
        take(",");
      }
      return { kind: "aggregate", values };
    }
    if (char === ".") {
      const match = /^\.([A-Za-z_][A-Za-z_0-9]*)\./.exec(source.slice(index));
      if (match) {
        index += match[0].length;
        return { kind: "enum", value: match[1].toUpperCase() };
      }
    }
    const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?/.exec(source.slice(index));
    if (number) {
      index += number[0].length;
      const value = Number(number[0]);
      if (!Number.isFinite(value)) fail("Invalid STEP number");
      if (/[.Ee]/.test(number[0])) return { kind: "real", value };
      if (!Number.isSafeInteger(value)) fail("Invalid STEP integer");
      return { kind: "integer", value };
    }
    const name = /^[A-Za-z_][A-Za-z_0-9]*/.exec(source.slice(index));
    if (name) {
      index += name[0].length;
      take("(");
      const value = parse(depth + 1);
      take(")");
      return { kind: "typed", type: name[0].toUpperCase(), value };
    }
    return fail("Unsupported STEP value");
  }
  const value = parse(0);
  skip();
  if (index !== source.length) fail("Trailing STEP input");
  return value;
}
