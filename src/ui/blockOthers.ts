/**
 * Makes everything on the page except `node` (and what holds it) inert: no focus, taps or screen reader.
 * Returns the way back, which frees only what this call blocked, so a sheet over a sheet unwinds in turn.
 */
export function blockOthers(node: Element): () => void {
  const blocked: Element[] = [];
  for (let el = node; el.parentElement && el.tagName !== "BODY"; el = el.parentElement) {
    for (const other of Array.from(el.parentElement.children)) {
      if (other === el || other.hasAttribute("inert")) continue;
      other.setAttribute("inert", "");
      blocked.push(other);
    }
  }
  return () => blocked.forEach((b) => b.removeAttribute("inert"));
}
