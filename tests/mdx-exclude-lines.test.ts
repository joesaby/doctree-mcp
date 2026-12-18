/**
 * Line numbers against the file (frontmatter counted), MDX pages, and
 * exclude globs. Fixture: tests/fixtures/mdx-corpus. Ported from treenav.
 */

import { describe, test, expect, beforeAll } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { indexCollection, indexFile, stripMdxSyntax } from "../src/indexer";
import { DocumentStore } from "../src/store";
import type { IndexedDocument } from "../src/types";

const ROOT = join(import.meta.dir, "fixtures", "mdx-corpus");

/** 1-based line of the first line in `file` that contains `needle`. */
function lineOf(file: string, needle: string): number {
  const lines = readFileSync(join(ROOT, file), "utf8").split("\n");
  return lines.findIndex((l) => l.includes(needle)) + 1;
}

let docs: IndexedDocument[];
let store: DocumentStore;

beforeAll(async () => {
  docs = await indexCollection({
    name: "pf",
    root: ROOT,
    weight: 1,
    glob_patterns: ["**/*.md", "**/*.mdx"],
    exclude_patterns: ["_state/**", "**/drafts/**"],
  });
  store = new DocumentStore();
  store.load(docs);
});

describe("line numbers count the frontmatter", () => {
  test("heading line_start matches the file in a page with frontmatter", async () => {
    const doc = await indexFile(join(ROOT, "plain.md"), ROOT, "pf");
    const node = doc.tree.find((n) => n.title === "Commercial rules")!;
    expect(node.line_start).toBe(lineOf("plain.md", "## Commercial rules"));
    expect(node.line_end).toBe(readFileSync(join(ROOT, "plain.md"), "utf8").split("\n").length);
  });

  test("grep line_no points at the matching file line", () => {
    const { hits } = store.grepDocuments({ pattern: "never pooled" });
    expect(hits).toHaveLength(1);
    expect(hits[0].line_no).toBe(lineOf("plain.md", "never pooled"));
  });

  test("search results carry the section's file line range", () => {
    const [top] = store.searchDocuments("minutes billed tenant");
    expect(top.file_path).toBe("plain.md");
    expect(top.line_start).toBe(lineOf("plain.md", "## Commercial rules"));
  });
});

describe("MDX pages", () => {
  test("are indexed, with the extension dropped from the doc id", () => {
    expect(docs.map((d) => d.meta.doc_id).sort()).toEqual(["pf:component", "pf:crlf", "pf:plain"]);
  });

  test("prose inside JSX components is searchable", () => {
    const porting = store.searchDocuments("number porting carrier gateway");
    expect(porting[0]?.file_path).toBe("component.mdx");
    const tabs = store.searchDocuments("provisioning windows");
    expect(tabs[0]?.file_path).toBe("component.mdx");
  });

  test("import/export lines, JSX tag lines and MDX comments are not indexed", () => {
    expect(store.grepDocuments({ pattern: "@astrojs/starlight" }).hits).toHaveLength(0);
    expect(store.grepDocuments({ pattern: "reviewer note" }).hits).toHaveLength(0);
    expect(store.grepDocuments({ pattern: "<Aside" }).hits).toHaveLength(0);
  });

  test("code fences keep their import lines", () => {
    const { hits } = store.grepDocuments({ pattern: "carrier-gateway" });
    expect(hits).toHaveLength(1);
  });

  test("line numbers still match the .mdx file", () => {
    const doc = docs.find((d) => d.meta.doc_id === "pf:component")!;
    const example = doc.tree.find((n) => n.title === "Example")!;
    expect(example.line_start).toBe(lineOf("component.mdx", "## Example"));
    const { hits } = store.grepDocuments({ pattern: "Number porting" });
    expect(hits[0].line_no).toBe(lineOf("component.mdx", "Number porting"));
  });

  test("stripMdxSyntax preserves the line count", () => {
    const src = readFileSync(join(ROOT, "component.mdx"), "utf8");
    expect(stripMdxSyntax(src).split("\n").length).toBe(src.split("\n").length);
  });

  test("an unterminated export block ends at the next blank line", () => {
    const out = stripMdxSyntax("export const x = {\n  a: 1\n}\n\n# Title\n\nBody");
    expect(out.split("\n").slice(4)).toEqual(["# Title", "", "Body"]);
  });
});

describe("CRLF pages", () => {
  test("index headings, frontmatter title and file line numbers", () => {
    const doc = docs.find((d) => d.meta.doc_id === "pf:crlf")!;
    expect(doc.meta.title).toBe("CRLF page");
    expect(doc.tree.find((n) => n.title === "Rules")!.line_start).toBe(7);
    expect(store.grepDocuments({ pattern: "midnight" }).hits[0].line_no).toBe(9);
  });
});

describe("exclude globs", () => {
  test("excluded folders are left out of the index", () => {
    expect(docs.some((d) => d.meta.file_path.startsWith("_state/"))).toBe(false);
    expect(docs.some((d) => d.meta.file_path.includes("drafts/"))).toBe(false);
    expect(store.grepDocuments({ pattern: "generated state" }).hits).toHaveLength(0);
  });

});
