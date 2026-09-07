/**
 * Rendering the legal documents the repository already keeps as Markdown.
 *
 * The alternative was a second copy of the copy in JSX, which is exactly how a
 * privacy policy and the thing it describes drift apart. These pages read the
 * canonical file, so the served text and the reviewed text cannot disagree.
 *
 * The parser handles only what these two documents use — headings, paragraphs,
 * lists, one table, a blockquote, bold, links and code. That is deliberate: a
 * general Markdown dependency to render two files we control ourselves would be
 * more surface than the job needs. If a document later grows a construct that
 * is not here, it renders as plain text rather than as broken markup.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

export type LegalDocument = {
  title: string;
  effective: string | null;
  updated: string | null;
  blocks: Block[];
};

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

export type Block =
  | { kind: "heading"; level: 2 | 3; id: string; text: Inline[] }
  | { kind: "paragraph"; text: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/;

function parseInline(raw: string): Inline[] {
  return raw
    .split(INLINE)
    .filter(Boolean)
    .map((piece): Inline => {
      if (piece.startsWith("**") && piece.endsWith("**")) {
        return { kind: "strong", text: piece.slice(2, -2) };
      }
      if (piece.startsWith("`") && piece.endsWith("`")) {
        return { kind: "code", text: piece.slice(1, -1) };
      }
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece);
      if (link) {
        return { kind: "link", text: link[1], href: link[2] };
      }
      return { kind: "text", text: piece };
    });
}

/** A stable anchor, so a section can be linked to and the contents list can jump. */
function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function cells(line: string) {
  return line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));
}

export function parseLegalMarkdown(source: string): LegalDocument {
  const lines = source.split("\n");
  const blocks: Block[] = [];
  let title = "";
  let effective: string | null = null;
  let updated: string | null = null;
  let index = 0;

  const meta = /^\*\*(Effective date|Last updated):\*\*\s*(.+?)\s*$/;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    // The blocker note is written to whoever is publishing this, not to a
    // reader, so it does not belong on the page.
    if (line.startsWith("> ")) {
      index += 1;
      continue;
    }

    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
      index += 1;
      continue;
    }

    const metaMatch = meta.exec(line.trim());
    if (metaMatch) {
      if (metaMatch[1] === "Effective date") effective = metaMatch[2];
      else updated = metaMatch[2];
      index += 1;
      continue;
    }

    if (line.startsWith("### ") || line.startsWith("## ")) {
      const level = line.startsWith("### ") ? 3 : 2;
      const text = line.slice(level + 1).trim();
      blocks.push({ kind: "heading", level, id: slug(text), text: parseInline(text) });
      index += 1;
      continue;
    }

    if (line.startsWith("|")) {
      const head = cells(line);
      index += 2; // the header row and its divider
      const rows: Inline[][][] = [];
      while (index < lines.length && lines[index].startsWith("|")) {
        rows.push(cells(lines[index]));
        index += 1;
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }

    const bullet = /^[-*] (.*)$/.exec(line);
    const numbered = /^\d+\. (.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      const items: Inline[][] = [];
      while (index < lines.length) {
        const item = ordered ? /^\d+\. (.*)$/.exec(lines[index]) : /^[-*] (.*)$/.exec(lines[index]);
        if (!item) break;
        items.push(parseInline(item[1]));
        index += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    // A paragraph runs until a blank line. Trailing double spaces are Markdown
    // line breaks; the documents use them for the address block only.
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !/^[#|>]|^[-*] |^\d+\. /.test(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ kind: "paragraph", text: parseInline(paragraph.join(" ")) });
  }

  return { title, effective, updated, blocks };
}

export async function loadLegalDocument(name: "PRIVACY_POLICY" | "TERMS_OF_SERVICE") {
  const source = await readFile(
    path.join(process.cwd(), "content", "legal", `${name}.md`),
    "utf8",
  );
  return parseLegalMarkdown(source);
}
