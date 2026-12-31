// Types a short note, then has it read aloud (with a pretend, silent voice), words lighting up as they go.
export default {
  viewport: [800, 450], poster: 6,
  css: ".site-topbar,#s-privacy{display:none!important}body{padding-top:0!important}:root{--pad-font:26px Georgia!important}",
  async setup(page) {
    await page.evaluate(() => {
      const { reader, settings } = window.__lp; Object.assign(settings, { family: "Georgia", size: 27, theme: "light" });
      document.documentElement.dataset.theme = "light"; document.documentElement.style.setProperty("--pad-font", '27px Georgia');
      const v = { name: "Microsoft Aria Online (Natural) - English (United States)", lang: "en-US", voiceURI: "a", localService: false };
      document.querySelector("#voice").replaceChildren(new Option("Aria, English (United States)", "a")); reader.voice = null;
      let timers = [];
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
      speechSynthesis.cancel = () => { timers.forEach(clearTimeout); timers = []; };
      speechSynthesis.speak = (u) => {
        let at = 60; timers.push(setTimeout(() => u.onstart({}), 10));
        for (const w of u.text.matchAll(/\S+/g)) { timers.push(setTimeout(() => u.onboundary({ name: "word", charIndex: w.index, charLength: w[0].length }), at)); at += 130 + w[0].length * 28; }
        timers.push(setTimeout(() => u.onend({}), at + 150));
      };
      __lp.cur.el.focus();
    });
  },
  async play(page, clip) {
    const note = "Dear diary,\n\nToday I taught my notepad to talk. It read my shopping list back to me with real feeling. I have never been so moved by the word \"turnips\".";
    let n = 0;
    await clip.run(2.6, async (f) => { const upto = Math.min(note.length, Math.floor((f + 1) * note.length / 72)); if (upto > n) { await page.keyboard.insertText(note.slice(n, upto)); n = upto; } });
    await page.click("#read");
    await clip.run(8.5);
  },
};
