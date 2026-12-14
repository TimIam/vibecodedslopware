// Slop TV chat: one room per channel, shown beside the stream and in the streamer's studio.
// Messages are fetched every couple of seconds (the CDN answers most of those), and everything a
// person typed goes on the page with textContent. The server decides who may speak and who may
// remove messages; the buttons here only ask.
import { api, el, post, token } from "./common.js";

// root: an empty element. handle: whose room. Returns { stop() }.
export async function mountChat(root, { handle }) {
  const log = el("div", { class: "chat-log", role: "log", "aria-live": "polite", "aria-label": "Chat messages", tabindex: "0" });
  const note = el("p", { class: "chat-note small dim" });
  const input = el("input", { type: "text", maxlength: 300, placeholder: "Say something", "aria-label": "Chat message", autocomplete: "off" });
  const form = el("form", { class: "chat-form", hidden: true }, input, el("button", { type: "submit", class: "primary", text: "Chat" }));
  root.replaceChildren(el("h2", { class: "chat-head", text: "Chat" }), log, note, form);

  const lines = new Map();   // message id → node
  let after = 0, live = false, stopped = false, who = null, canMod = false, problem = "";

  // Who is typing? Signed-out people read along.
  let setup = "signin";
  if (await token()) {
    try {
      const me = await api("GET", "?view=me", null, "account");
      if (me.terms && me.channel && !me.channel.banned) { who = me.channel.handle; setup = null; canMod = who === handle || !!me.moderator; }
      else setup = "handle";
    } catch { setup = "signin"; }
  }

  function compose() {
    form.hidden = !!setup;
    input.disabled = !live;
    input.placeholder = live ? `Chat as ${who}` : "Chat opens when the stream is live";
    const next = encodeURIComponent(location.pathname + location.search);
    if (setup) note.replaceChildren(el("a", { href: `/live/studio/?next=${next}`, text: setup === "signin" ? "Sign in to chat" : "Pick a handle to chat" }), setup === "signin" ? " (free, takes a minute)" : "");
    else { note.textContent = problem; note.className = `chat-note small ${problem ? "bad" : "dim"}`; }
  }

  async function moderate(id, what) {
    try { await post({ action: "chat-mod", handle, id, do: what }, "account"); if (what === "delete") drop(id); else poll(); }
    catch (err) { problem = err.message; compose(); }
  }

  function drop(id) { lines.get(id)?.remove(); lines.delete(id); }

  function add(m) {
    if (lines.has(m.id)) return;
    const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    const tools = canMod && m.handle !== who ? el("span", { class: "chat-tools" },
      el("button", { type: "button", title: "Remove this message", "aria-label": `Remove this message from ${m.handle}`, text: "×", onclick: () => moderate(m.id, "delete") }),
      m.owner ? null : el("button", { type: "button", title: "Mute for 10 minutes", "aria-label": `Mute ${m.handle} for 10 minutes`, text: "10m", onclick: () => moderate(m.id, "timeout") }),
      m.owner ? null : el("button", { type: "button", title: "Ban from this chat", "aria-label": `Ban ${m.handle} from this chat`, text: "ban", onclick: () => { if (confirm(`Ban ${m.handle} from your chat?`)) moderate(m.id, "ban"); } })) : null;
    const node = el("div", { class: "chat-line" }, el("b", { class: m.owner ? "owner" : "", text: m.handle, title: m.owner ? "The streamer" : null }), " ", el("span", { text: m.body }), tools);
    lines.set(m.id, node);
    log.append(node);
    while (lines.size > 200) drop(lines.keys().next().value);
    if (stick) log.scrollTop = log.scrollHeight;
    if (m.id > after) after = m.id;
  }

  async function poll() {
    try {
      const d = await api("GET", `?view=chat&handle=${encodeURIComponent(handle)}&after=${after}`);
      for (const m of d.messages) add(m);
      for (const id of d.gone) drop(id);
      if (d.live !== live) { live = d.live; compose(); }
    } catch { /* try again on the next tick */ }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body) return;
    input.value = "";
    try { add(await post({ action: "chat-send", handle, body }, "account")); problem = ""; log.scrollTop = log.scrollHeight; }
    catch (err) { problem = err.message.replace(/^./, (c) => c.toUpperCase()) + "."; input.value = body; }
    compose();
    input.focus();
  });

  compose();
  await poll();
  compose();
  (async function loop() {
    while (!stopped) {
      await new Promise((r) => setTimeout(r, live ? 2500 : 10_000));
      if (!stopped && !document.hidden) await poll();
    }
  })();
  return { stop() { stopped = true; } };
}
