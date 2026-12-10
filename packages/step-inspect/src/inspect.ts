export interface HeaderStatement {
  name: string;
  arguments: string;
  raw: string;
  line: number;
}

export interface StepRecord {
  id: number;
  type: string;
  arguments: string;
  raw: string;
  /** Exact statement span from first code character through semicolon, when requested. */
  sourceRaw?: string;
  line: number;
  references: number[];
}

export interface InspectionIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  line?: number;
  recordId?: number;
}

export interface IfcInspection {
  schemaIdentifiers: string[];
  fileName: string | null;
  header: HeaderStatement[];
  records: StepRecord[];
  typeCounts: Array<{ type: string; count: number }>;
  referenceCount: number;
  issues: InspectionIssue[];
  truncated: boolean;
}

export interface InspectOptions {
  maxRecords?: number;
  maxChars?: number;
  preserveRecordSource?: boolean;
}

export class StepSyntaxError extends SyntaxError {
  constructor(message: string, readonly line: number) {
    super(message + " at line " + line);
    this.name = "StepSyntaxError";
  }
}

interface Statement {
  code: string;
  line: number;
  sourceRaw: string;
}

/** Splits a STEP aggregate or entity argument list without breaking nested values or strings. */
export function splitStepArguments(source: string): string[] {
  if (!source.trim()) return [];
  const values: string[] = [];
  let start = 0;
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === "'") {
      if (quoted && source[index + 1] === "'") {
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted) {
      if (char === "(") depth++;
      if (char === ")") depth--;
      if (depth < 0) throw new StepSyntaxError("Unbalanced argument list", 1);
      if (char === "," && depth === 0) {
        values.push(source.slice(start, index).trim());
        start = index + 1;
      }
    }
  }
  if (quoted || depth !== 0) throw new StepSyntaxError("Unclosed argument list", 1);
  values.push(source.slice(start).trim());
  return values;
}

function* scanStatements(source: string): Generator<Statement> {
  let code = "";
  let line = 1;
  let startLine = 1;
  let startOffset = 0;
  let hasCode = false;
  let depth = 0;
  let quoted = false;
  let comment = false;

  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === "\r" || (char === "\n" && source[index - 1] !== "\r")) line++;

    if (comment) {
      if (char === "*" && source[index + 1] === "/") {
        index++;
        comment = false;
      }
      continue;
    }
    if (quoted) {
      code += char;
      if (char === "'") {
        if (source[index + 1] === "'") {
          code += source[++index];
        } else {
          quoted = false;
        }
      }
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      code += " ";
      index++;
      comment = true;
      continue;
    }
    if (!hasCode && !/\s|\uFEFF/.test(char)) {
      startLine = line;
      startOffset = index;
      hasCode = true;
    }
    if (char === "'") {
      quoted = true;
      code += char;
    } else if (char === "(") {
      depth++;
      code += char;
    } else if (char === ")") {
      depth--;
      if (depth < 0) throw new StepSyntaxError("Unmatched closing parenthesis", line);
      code += char;
    } else if (char === ";" && depth === 0) {
      const trimmed = code.trim();
      if (trimmed) yield { code: trimmed, line: startLine, sourceRaw: source.slice(startOffset, index + 1) };
      code = "";
      hasCode = false;
      startLine = line;
    } else {
      code += char;
    }
  }
  if (quoted) throw new StepSyntaxError("Unterminated STEP string", line);
  if (comment) throw new StepSyntaxError("Unterminated STEP comment", line);
  if (depth !== 0) throw new StepSyntaxError("Unclosed parenthesis", line);
  if (code.trim()) throw new StepSyntaxError("Missing final semicolon", line);
}

function quotedValues(source: string): string[] {
  const values: string[] = [];
  const pattern = /'((?:''|[^'])*)'/g;
  for (const match of source.matchAll(pattern)) values.push(match[1].replaceAll("''", "'"));
  return values;
}

function referencesOf(source: string): number[] {
  const withoutStrings = source.replace(/'(?:''|[^'])*'/g, "''");
  const references: number[] = [];
  for (const match of withoutStrings.matchAll(/#([1-9]\d*)/g)) {
    references.push(Number(match[1]));
  }
  return references;
}

/**
 * Inspects the lexical structure of a STEP Physical File. This does not validate
 * EXPRESS attribute types, IFC relationships, or geometry placements.
 */
export function inspectIfc(source: string, options: InspectOptions = {}): IfcInspection {
  const maxChars = options.maxChars ?? 40_000_000;
  const maxRecords = options.maxRecords ?? 150_000;
  if (source.length > maxChars) throw new Error("IFC text exceeds inspection size limit");
  const result: IfcInspection = {
    schemaIdentifiers: [], fileName: null, header: [], records: [],
    typeCounts: [], referenceCount: 0, issues: [], truncated: false,
  };
  const ids = new Set<number>();
  const counts = new Map<string, number>();
  let section: "none" | "header" | "data" = "none";
  let started = false;
  let ended = false;
  let headerSeen = false;
  let dataSeen = false;

  function issue(code: string, severity: InspectionIssue["severity"], message: string, line?: number, recordId?: number): void {
    if (result.issues.length < 500) result.issues.push({ code, severity, message, line, recordId });
  }

  try {
    for (const statement of scanStatements(source)) {
      const code = statement.code;
      const keyword = code.toUpperCase();
      if (!started && keyword !== "ISO-10303-21") {
        issue("MISSING_START", "error", "ISO-10303-21 start marker is missing", statement.line);
        started = true;
      }
      if (keyword === "ISO-10303-21") {
        if (started) issue("DUPLICATE_START", "error", "Duplicate start marker", statement.line);
        started = true;
        continue;
      }
      if (keyword === "HEADER") {
        if (section !== "none" || headerSeen) issue("HEADER_ORDER", "error", "Unexpected HEADER section", statement.line);
        section = "header";
        headerSeen = true;
        continue;
      }
      if (keyword === "DATA") {
        if (section !== "none") issue("DATA_ORDER", "error", "DATA begins before ENDSEC", statement.line);
        section = "data";
        dataSeen = true;
        continue;
      }
      if (keyword === "ENDSEC") {
        if (section === "none") issue("ENDSEC_ORDER", "error", "ENDSEC has no open section", statement.line);
        section = "none";
        continue;
      }
      if (keyword === "END-ISO-10303-21") {
        if (section !== "none") issue("UNCLOSED_SECTION", "error", "Section is still open at file end", statement.line);
        ended = true;
        section = "none";
        continue;
      }
      if (ended) {
        issue("AFTER_END", "warning", "Statement appears after file end marker", statement.line);
        continue;
      }
      if (section === "header") {
        const match = /^([A-Za-z_][A-Za-z_0-9]*)\s*\(([\s\S]*)\)$/.exec(code);
        if (!match) {
          issue("HEADER_STATEMENT", "error", "Malformed header statement", statement.line);
          continue;
        }
        const name = match[1].toUpperCase();
        result.header.push({ name, arguments: match[2], raw: code + ";", line: statement.line });
        if (name === "FILE_SCHEMA") result.schemaIdentifiers = quotedValues(match[2]).map((value) => value.toUpperCase());
        if (name === "FILE_NAME") result.fileName = quotedValues(match[2])[0] ?? null;
      } else if (section === "data") {
        const match = /^#([1-9]\d*)\s*=\s*([A-Za-z_][A-Za-z_0-9]*)\s*\(([\s\S]*)\)$/.exec(code);
        if (!match) {
          issue("DATA_STATEMENT", "error", "Unsupported or malformed DATA record", statement.line);
          continue;
        }
        const id = Number(match[1]);
        if (!Number.isSafeInteger(id)) {
          issue("ID_RANGE", "error", "Record id exceeds safe integer range", statement.line);
          continue;
        }
        if (ids.has(id)) issue("DUPLICATE_ID", "error", "Duplicate record id #" + id, statement.line, id);
        ids.add(id);
        const type = match[2].toUpperCase();
        const references = referencesOf(match[3]);
        result.referenceCount += references.length;
        counts.set(type, (counts.get(type) ?? 0) + 1);
        if (result.records.length >= maxRecords) {
          if (!result.truncated) issue("RECORD_LIMIT", "error", "Record inspection limit exceeded", statement.line);
          result.truncated = true;
          continue;
        }
        result.records.push({
          id, type, arguments: match[3], raw: code + ";", line: statement.line, references,
          ...(options.preserveRecordSource ? { sourceRaw: statement.sourceRaw } : {}),
        });
      } else {
        issue("OUTSIDE_SECTION", "error", "Statement outside HEADER or DATA", statement.line);
      }
    }
  } catch (error) {
    if (error instanceof StepSyntaxError) issue("STEP_SYNTAX", "error", error.message, error.line);
    else throw error;
  }

  if (!started) issue("MISSING_START", "error", "ISO-10303-21 start marker is missing");
  if (!headerSeen) issue("MISSING_HEADER", "error", "HEADER section is missing");
  if (!dataSeen) issue("MISSING_DATA", "error", "DATA section is missing");
  if (section !== "none") issue("UNCLOSED_SECTION", "error", "Section is not closed by ENDSEC");
  if (!ended) issue("MISSING_END", "error", "END-ISO-10303-21 marker is missing");
  if (result.schemaIdentifiers.length === 0) issue("MISSING_SCHEMA", "error", "FILE_SCHEMA declaration is missing");

  for (const record of result.records) {
    for (const reference of record.references) {
      if (!ids.has(reference)) issue("DANGLING_REF", "error",
        "Record #" + record.id + " references missing #" + reference, record.line, record.id);
    }
  }
  result.typeCounts = Array.from(counts, ([type, count]) => ({ type, count }))
    .sort((left, right) => right.count - left.count || left.type.localeCompare(right.type));
  return result;
}
