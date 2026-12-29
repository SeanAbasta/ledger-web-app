import { describe, expect, it } from "vitest";
import { blockOthers } from "../src/ui/blockOthers";

// Just enough of an element: a tag, a parent, children and attributes.
function el(tagName: string, ...children: any[]): any {
  const attrs = new Set<string>();
  const node: any = { tagName, children, parentElement: null, hasAttribute: (a: string) => attrs.has(a), setAttribute: (a: string) => attrs.add(a), removeAttribute: (a: string) => attrs.delete(a) };
  for (const c of children) c.parentElement = node;
  return node;
}
const inert = (...n: any[]) => n.map((x) => x.hasAttribute("inert"));

describe("blocking the page behind a sheet or cover", () => {
  it("blocks every sibling up to the body, and frees them again", () => {
    const cover = el("DIV"), nav = el("NAV"), main = el("MAIN"), toast = el("DIV");
    const win = el("DIV", nav, main, cover);
    el("BODY", el("DIV", win, toast));
    const undo = blockOthers(cover);
    expect(inert(nav, main, toast, cover, win)).toEqual([true, true, true, false, false]);
    undo();
    expect(inert(nav, main, toast)).toEqual([false, false, false]);
  });

  it("a second cover frees only what it blocked itself", () => {
    const first = el("DIV"), page = el("MAIN"), second = el("DIV");
    el("BODY", page, first, second);
    blockOthers(first);
    const undo = blockOthers(second);
    undo();
    expect(inert(page, first, second)).toEqual([true, false, true]);
  });
});
