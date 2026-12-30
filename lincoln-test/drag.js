// Dragging busts between lists: the shelf, the tiers and the tray. A mouse drags at once; a finger holds for a moment
// first, so that lists and the page still scroll. The bust itself stays where it is until it is dropped: a copy
// follows the pointer and a gap shows where it will land.
export function draggable(root, { can, drop }) {
  let held = null, quiet = false;
  const lists = "[data-list]", ghost = (li) => { const g = li.cloneNode(true), r = li.getBoundingClientRect(); g.className += " ghost"; g.style.width = r.width + "px"; g.setAttribute("aria-hidden", "true"); return g; };

  function lift() {
    const h = held; h.up = true; clearTimeout(h.timer);
    const r = h.li.getBoundingClientRect(); h.dx = h.x - r.left; h.dy = h.y - r.top;
    h.ghost = ghost(h.li); document.body.append(h.ghost);
    h.gap = document.createElement("li"); h.gap.className = "gap"; h.w = r.width; h.tall = r.height / r.width;
    h.li.classList.add("lifted"); document.documentElement.classList.add("dragging");
    getSelection()?.removeAllRanges(); follow(); roll();
  }
  function follow() {
    const h = held; h.ghost.style.transform = `translate(${h.x - h.dx}px,${h.y - h.dy}px)`;
    const zone = document.elementFromPoint(h.x, h.y)?.closest("[data-drop]"), ul = zone && root.contains(zone) ? zone.querySelector(lists) : null;
    if (!ul) { h.gap.remove(); h.ul = null; return; }
    if (h.ul !== ul) { // a bust takes the size of the list it is held over, shrinking or growing under the pointer
      const w = parseFloat(getComputedStyle(ul).getPropertyValue("--chip")) || h.w;
      h.gap.style.width = w + "px"; h.gap.style.height = w * h.tall + "px";
      h.ghost.style.setProperty("--grow", w / h.w); h.ghost.style.setProperty("--at", `${h.dx}px ${h.dy}px`);
    }
    h.ul = ul;
    // Read past the gap: the first bust whose middle is still ahead of the pointer, on the pointer's line.
    const next = [...ul.children].find((li) => {
      if (li === h.li || li === h.gap) return false;
      const r = li.getBoundingClientRect(); return h.y < r.top || (h.y <= r.bottom && h.x < r.left + r.width / 2);
    }) ?? null;
    if (h.gap.parentNode !== ul || h.gap.nextElementSibling !== next) ul.insertBefore(h.gap, next);
  }
  function roll() { // near an edge, the list or the page moves along
    if (!held?.up) return;
    const h = held, near = (at, lo, hi, m) => (at < lo + m ? -Math.min(1, (lo + m - at) / m) : at > hi - m ? Math.min(1, (at - hi + m) / m) : 0);
    if (h.ul && h.ul.scrollWidth > h.ul.clientWidth) { const r = h.ul.getBoundingClientRect(); h.ul.scrollLeft += 12 * near(h.x, r.left, r.right, 60); }
    // Not before the pointer has been clear of the edges: a bust lifted out of the bar must not set the page moving.
    if (!root.dataset.fits && !h.ul?.closest("#bar")) { const v = near(h.y, 52, document.querySelector("#bar").getBoundingClientRect().top || innerHeight, 70); if (!v) h.free = true; else if (h.free) scrollBy(0, 14 * v); }
    follow(); requestAnimationFrame(roll);
  }
  function end(ok) {
    const h = held; held = null; if (!h) return; clearTimeout(h.timer);
    if (!h.up) return;
    let nth = 0; if (h.ul) for (const li of h.ul.children) { if (li === h.gap) break; if (li !== h.li) nth++; }
    h.ghost.remove(); h.gap.remove(); h.li.classList.remove("lifted"); document.documentElement.classList.remove("dragging");
    quiet = true; setTimeout(() => { quiet = false; }, 60);
    if (ok && h.ul) drop(h.li.dataset.id, h.ul.dataset.list, nth);
  }
  root.addEventListener("pointerdown", (e) => {
    const li = e.target.closest(`${lists} > li[data-id]`);
    if (!li || held || e.button || !can()) return;
    held = { li, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, touch: e.pointerType === "touch" };
    if (held.touch) held.timer = setTimeout(lift, 220);
  });
  addEventListener("pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    held.x = e.clientX; held.y = e.clientY;
    if (held.up) return follow();
    if (Math.hypot(held.x - held.x0, held.y - held.y0) > 6) held.touch ? end(false) : lift();
  });
  addEventListener("pointerup", (e) => { if (e.pointerId === held?.id) end(true); });
  addEventListener("pointercancel", (e) => { if (e.pointerId === held?.id) end(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") end(false); });
  root.addEventListener("touchmove", (e) => { if (held?.up) e.preventDefault(); }, { passive: false });
  root.addEventListener("contextmenu", (e) => { if (held?.touch) e.preventDefault(); });
  root.addEventListener("dragstart", (e) => e.preventDefault());
  root.addEventListener("click", (e) => { if (quiet) { e.preventDefault(); e.stopPropagation(); } }, true);
}
