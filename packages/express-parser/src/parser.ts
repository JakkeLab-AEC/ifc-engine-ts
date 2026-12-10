import { ExpressSyntaxError, tokenize, type Token } from "./lexer.js";

export interface AttributeDeclaration {
  name: string;
  optional: boolean;
  typeExpression: string;
  line: number;
}

export interface DerivedAttributeDeclaration {
  name: string;
  /** Original left-hand side, including SELF\Supertype when redeclared. */
  declaration: string;
  typeExpression: string;
  expression: string;
  line: number;
}

export interface InverseAttributeDeclaration {
  name: string;
  typeExpression: string;
  forAttribute: string;
  line: number;
}

export interface ConstraintDeclaration {
  label: string;
  expression: string;
  line: number;
}

export interface EntityDeclaration {
  name: string;
  abstract: boolean;
  supertypes: string[];
  header: string;
  attributes: AttributeDeclaration[];
  derivedAttributes: DerivedAttributeDeclaration[];
  inverseAttributes: InverseAttributeDeclaration[];
  uniqueRules: ConstraintDeclaration[];
  whereRules: ConstraintDeclaration[];
  /** Exact section text retained alongside the declaration AST. */
  trailingClauses: string;
  line: number;
}

export interface TypeDeclaration {
  name: string;
  kind: "defined" | "enumeration" | "select";
  definition: string;
  members: string[];
  whereRules: ConstraintDeclaration[];
  /** Exact section text retained alongside the declaration AST. */
  trailingClauses: string;
  line: number;
}

export interface Schema {
  name: string;
  entities: EntityDeclaration[];
  types: TypeDeclaration[];
}

const entitySections = new Set(["DERIVE", "INVERSE", "UNIQUE", "WHERE", "END_ENTITY"]);
const entitySectionNames = ["DERIVE", "INVERSE", "UNIQUE", "WHERE"] as const;
const statementBoundaries = new Set(["END_ENTITY", "END_TYPE", "END_SCHEMA"]);
const otherDeclarations = new Map([
  ["FUNCTION", "END_FUNCTION"],
  ["RULE", "END_RULE"],
  ["PROCEDURE", "END_PROCEDURE"],
  ["CONSTANT", "END_CONSTANT"],
  ["SUBTYPE_CONSTRAINT", "END_SUBTYPE_CONSTRAINT"],
]);

function upper(token: Token | undefined): string {
  return token?.text.toUpperCase() ?? "";
}

export function parseSchema(source: string): Schema {
  const tokens = tokenize(source);
  let cursor = 0;

  function peek(): Token | undefined {
    return tokens[cursor];
  }

  function fail(message: string, token = peek()): never {
    if (token) throw new ExpressSyntaxError(message, token.line, token.column);
    throw new ExpressSyntaxError(message, tokens.at(-1)?.line ?? 1, tokens.at(-1)?.column ?? 1);
  }

  function take(expected?: string): Token {
    const token = tokens[cursor++];
    if (!token) fail("Unexpected end of schema");
    if (expected && upper(token) !== expected) fail("Expected " + expected + ", found " + token.text, token);
    return token;
  }

  function identifier(): Token {
    const token = take();
    if (token.kind !== "identifier") fail("Expected identifier", token);
    return token;
  }

  function statement(): Token[] {
    const parts: Token[] = [];
    let round = 0;
    let square = 0;
    while (peek()) {
      const token = take();
      if (parts.length > 0 && round === 0 && square === 0 &&
        statementBoundaries.has(upper(token))) {
        fail("Missing semicolon before " + token.text, token);
      }
      if (token.text === "(") round++;
      if (token.text === ")") round--;
      if (token.text === "[") square++;
      if (token.text === "]") square--;
      if (round < 0 || square < 0) fail("Unbalanced delimiter", token);
      if (token.text === ";" && round === 0 && square === 0) return parts;
      parts.push(token);
    }
    fail("Missing semicolon");
  }

  function sourceOf(parts: Token[]): string {
    if (parts.length === 0) return "";
    return source.slice(parts[0].offset, parts[parts.length - 1].endOffset).trim();
  }

  function membersOf(parts: Token[], start: number): string[] {
    const open = parts.findIndex((part, index) => index >= start && part.text === "(");
    if (open < 0) fail("Expected member list", parts[start]);
    const members: string[] = [];
    let depth = 0;
    for (let index = open; index < parts.length; index++) {
      const part = parts[index];
      if (part.text === "(") {
        depth++;
      } else if (part.text === ")") {
        depth--;
        if (depth === 0) return members;
      } else if (depth === 1 && part.kind === "identifier") {
        members.push(part.text);
      } else if (depth === 1 && part.text !== ",") {
        fail("Invalid member list", part);
      }
    }
    fail("Unclosed member list", parts[open]);
  }

  function leftSide(): Token[] {
    const parts: Token[] = [];
    while (peek() && peek()!.text !== ":") {
      if (peek()!.text === ";" || entitySections.has(upper(peek()))) {
        fail("Expected colon in declaration");
      }
      parts.push(take());
    }
    take(":");
    if (parts.length === 0 || parts.at(-1)?.kind !== "identifier") {
      fail("Expected declaration name", parts[0]);
    }
    return parts;
  }

  function constraint(): ConstraintDeclaration {
    const label = identifier();
    take(":");
    const expression = sourceOf(statement());
    if (!expression) fail("Missing constraint expression", label);
    return { label: label.text, expression, line: label.line };
  }

  function derivedAttribute(): DerivedAttributeDeclaration {
    const declarationTokens = leftSide();
    const parts = statement();
    const assignment = parts.findIndex((part) => part.text === ":=");
    if (assignment < 1 || assignment === parts.length - 1) {
      fail("Expected derived type and assignment", declarationTokens[0]);
    }
    return {
      name: declarationTokens.at(-1)!.text,
      declaration: sourceOf(declarationTokens),
      typeExpression: sourceOf(parts.slice(0, assignment)),
      expression: sourceOf(parts.slice(assignment + 1)),
      line: declarationTokens[0].line,
    };
  }

  function inverseAttribute(): InverseAttributeDeclaration {
    const name = identifier();
    take(":");
    const parts = statement();
    const forIndex = parts.map(upper).lastIndexOf("FOR");
    if (forIndex < 1 || forIndex === parts.length - 1) {
      fail("Expected inverse type and FOR attribute", name);
    }
    return {
      name: name.text,
      typeExpression: sourceOf(parts.slice(0, forIndex)),
      forAttribute: sourceOf(parts.slice(forIndex + 1)),
      line: name.line,
    };
  }

  function parseType(): TypeDeclaration {
    take("TYPE");
    const name = identifier();
    take("=");
    const definitionTokens = statement();
    const keywords = definitionTokens.map(upper);
    const enumeration = keywords.indexOf("ENUMERATION");
    const select = keywords.indexOf("SELECT");
    const kind = enumeration >= 0 ? "enumeration" : select >= 0 ? "select" : "defined";
    const members = kind === "defined" ? [] : membersOf(definitionTokens, kind === "enumeration" ? enumeration : select);
    const trailingStart = peek();
    const whereRules: ConstraintDeclaration[] = [];
    if (upper(peek()) === "WHERE") {
      take("WHERE");
      while (peek() && upper(peek()) !== "END_TYPE") whereRules.push(constraint());
      if (whereRules.length === 0) fail("Empty WHERE section");
    }
    if (upper(peek()) !== "END_TYPE") fail("Unexpected TYPE section");
    const trailingClauses = trailingStart && peek()
      ? source.slice(trailingStart.offset, peek()!.offset).trim()
      : "";
    take("END_TYPE");
    take(";");
    return {
      name: name.text,
      kind,
      definition: sourceOf(definitionTokens),
      members,
      whereRules,
      trailingClauses,
      line: name.line,
    };
  }

  function parseEntity(): EntityDeclaration {
    take("ENTITY");
    const name = identifier();
    const headerTokens = statement();
    const headerKeywords = headerTokens.map(upper);
    const subtype = headerKeywords.findIndex((part, index) => part === "SUBTYPE" && headerKeywords[index + 1] === "OF");
    const supertypes = subtype >= 0 ? membersOf(headerTokens, subtype + 2) : [];
    const attributes: AttributeDeclaration[] = [];
    const derivedAttributes: DerivedAttributeDeclaration[] = [];
    const inverseAttributes: InverseAttributeDeclaration[] = [];
    const uniqueRules: ConstraintDeclaration[] = [];
    const whereRules: ConstraintDeclaration[] = [];

    while (peek() && !entitySections.has(upper(peek()))) {
      const attributeName = identifier();
      take(":");
      const typeTokens = statement();
      const optional = upper(typeTokens[0]) === "OPTIONAL";
      const expression = sourceOf(optional ? typeTokens.slice(1) : typeTokens);
      if (!expression) fail("Missing attribute type", attributeName);
      attributes.push({
        name: attributeName.text,
        optional,
        typeExpression: expression,
        line: attributeName.line,
      });
    }

    const trailingStart = peek();
    const seen = new Set<string>();
    while (peek() && upper(peek()) !== "END_ENTITY") {
      const section = upper(peek());
      if (!entitySectionNames.some((name) => name === section) || seen.has(section)) {
        fail("Unexpected or duplicate ENTITY section");
      }
      seen.add(section);
      take(section);
      let count = 0;
      while (peek() && !entitySections.has(upper(peek()))) {
        if (section === "DERIVE") derivedAttributes.push(derivedAttribute());
        if (section === "INVERSE") inverseAttributes.push(inverseAttribute());
        if (section === "UNIQUE") uniqueRules.push(constraint());
        if (section === "WHERE") whereRules.push(constraint());
        count++;
      }
      if (count === 0) fail("Empty " + section + " section");
    }
    const trailingClauses = trailingStart && peek() && upper(trailingStart) !== "END_ENTITY"
      ? source.slice(trailingStart.offset, peek()!.offset).trim()
      : "";
    take("END_ENTITY");
    take(";");
    return {
      name: name.text,
      abstract: headerKeywords.includes("ABSTRACT"),
      supertypes,
      header: sourceOf(headerTokens),
      attributes,
      derivedAttributes,
      inverseAttributes,
      uniqueRules,
      whereRules,
      trailingClauses,
      line: name.line,
    };
  }

  function skipDeclaration(start: string, end: string): void {
    take(start);
    let level = 1;
    while (level > 0) {
      const token = take();
      if (upper(token) === start) level++;
      if (upper(token) === end) level--;
    }
    take(";");
  }

  take("SCHEMA");
  const name = identifier().text;
  take(";");
  const schema: Schema = { name, entities: [], types: [] };

  while (peek() && upper(peek()) !== "END_SCHEMA") {
    const next = upper(peek());
    if (next === "TYPE") {
      schema.types.push(parseType());
    } else if (next === "ENTITY") {
      schema.entities.push(parseEntity());
    } else {
      const end = otherDeclarations.get(next);
      if (!end) fail("Unsupported top-level declaration " + peek()!.text);
      skipDeclaration(next, end);
    }
  }
  take("END_SCHEMA");
  take(";");
  if (peek()) fail("Unexpected content after END_SCHEMA");
  return schema;
}
