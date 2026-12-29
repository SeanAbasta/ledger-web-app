/** As a ref on a panel: focus moves into it when it opens, unless something inside already took it.
    One function for every render, so it runs only when the panel is new. */
export function focusInto(el: HTMLElement | null) {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
}
