import fs from "node:fs";
import path from "node:path";
import { globSync } from "glob";
import type { ParsedEmail } from "../models/types.js";

const HEADER_LINE =
  /^(From|To|Cc|Date|Subject):\s*(.+)$/i;

/**
 * Parses plain-text `.txt` emails from manifest glob or directory.
 */
export class EmailIngestor {
  ingestFromGlob(pattern: string): ParsedEmail[] {
    const files = globSync(pattern, { absolute: true, nodir: true });
    return files
      .map((f) => this.parseFile(f))
      .sort((a, b) => a.sentDate.localeCompare(b.sentDate));
  }

  parseFile(filePath: string): ParsedEmail {
    const raw = fs.readFileSync(filePath, "utf8");
    const lines = raw.split(/\r?\n/);
    const headers: Record<string, string> = {};
    let i = 0;
    for (; i < lines.length; i++) {
      const m = lines[i].match(HEADER_LINE);
      if (!m) break;
      headers[m[1].toLowerCase()] = m[2].trim();
    }
    const body = lines.slice(i + 1).join("\n").trim();

    const from = headers.from ?? "";
    const fromMatch = from.match(/^(.*?)\s*<([^>]+)>$/);
    const fromName = fromMatch?.[1]?.trim() ?? from;
    const fromEmail = (fromMatch?.[2] ?? from).toLowerCase();

    return {
      id: path.basename(filePath, path.extname(filePath)),
      fromName,
      fromEmail,
      to: parseAddressList(headers.to),
      cc: parseAddressList(headers.cc),
      sentDate: parseEmailDate(headers.date),
      subject: headers.subject ?? "",
      body,
      filePath,
    };
  }
}

function parseAddressList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => {
      const m = part.match(/<([^>]+)>/);
      return (m?.[1] ?? part).trim().toLowerCase();
    })
    .filter(Boolean);
}

function parseEmailDate(raw?: string): string {
  if (!raw) return "1970-01-01";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toISOString().slice(0, 10);
}