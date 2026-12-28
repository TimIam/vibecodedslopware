# python3 loupe-hole/tools/play.py [out folder]: plays the real page in Chrome. Every clue on every stone must be clickable, and shift one must be playable by hand.
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright
out = sys.argv[1] if len(sys.argv) > 1 else "/tmp"; root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8124", "-d", root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.6); bad = []
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1360, "height": 800}, reduced_motion="reduce"); pg.on("pageerror", lambda e: bad.append(str(e)[:500]))
    pg.goto("http://localhost:8124/loupe-hole/"); pg.wait_for_function("window.__lh", timeout=90000); pg.evaluate("__lh.scope.scale=.35;__lh.scope.spp=1;__lh.scope.maxFrames=3"); time.sleep(3)
    pg.screenshot(path=f"{out}/s-title.png")
    def center():
      r = pg.evaluate("(()=>{const r=document.querySelector('#view').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); pg.mouse.click(*r)
    # shift one by hand
    pg.click("[data-day=d1]"); time.sleep(.5); pg.click("[data-lamp=dark]"); f = "__lh.state.stone.features.find(f=>f.tag==='crystal')"
    pg.evaluate("__lh.showTag('crystal')"); time.sleep(2); pg.screenshot(path=f"{out}/s-shift.png"); center(); pg.wait_for_selector("#call:not([hidden])", timeout=5000); time.sleep(1); pg.screenshot(path=f"{out}/s-call.png"); pg.click("[data-t=crystal]")
    pg.click("[data-test=probe]"); pg.click("[data-test=rfi]"); time.sleep(1); pg.screenshot(path=f"{out}/s-tests.png"); pg.click("[data-report]")
    for k, v in [("species", "diamond"), ("origin", "natural"), ("treat", "none"), ("clarity", "SI2")]: pg.click(f"[data-k={k}][data-v={v}]")
    pg.screenshot(path=f"{out}/s-report.png"); pg.click("[data-sign]"); time.sleep(1.5); pg.screenshot(path=f"{out}/s-result.png"); print("shift 1 stone 1:", pg.evaluate("__lh.state.results"))
    for i in range(3):
      pg.click("[data-next]"); time.sleep(.4); t = pg.evaluate("__lh.S.truth(__lh.state.stone)"); pg.click("[data-report]")
      for k in ["species", "origin", "treat", "clarity"]:
        if t[k]: pg.click(f"[data-k={k}][data-v='{t[k]}']")
      pg.click("[data-sign]")
    pg.click("[data-next]"); time.sleep(.5); pg.screenshot(path=f"{out}/s-end.png"); print("results", pg.evaluate("__lh.state.results"))
    # every clue, clicked
    n = 0
    for kind in pg.evaluate("Object.keys(__lh.S.KINDS)"):
      for seed in (3, 8):
        pg.evaluate("([k,s])=>{__lh.start('walkin');const st=__lh.S.makeStone(k,s,{});st.claim='x';__lh.scope.load(st)}", [kind, seed])
        for tag in pg.evaluate("[...new Set([...__lh.scope.stone.features.map(f=>f.tag),...Object.values(__lh.scope.stone.pats)])]"):
          pg.evaluate("t=>__lh.showTag(t)", tag); pg.wait_for_function("!__lh.state.flying"); n += 1
          c = pg.evaluate("""(()=>{const v=document.querySelector('#view'),r=v.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,clientX:x,clientY:y,pointerId:1,button:0};v.setPointerCapture=()=>{};v.dispatchEvent(new PointerEvent('pointerdown',o));v.dispatchEvent(new PointerEvent('pointerup',o));const c=document.querySelector('#call');if(c.hidden)return 'miss: '+document.querySelector('#say').textContent;c.querySelector('[data-t]').click();return __lh.state.notes.at(-1).truth})()""")
          if c.startswith("miss"): bad.append(f"{kind}/{seed} {tag}: {c}")
          elif c != tag: print("  covered:", kind, seed, tag, "by", c)
    print(n, "clues clicked")
    pg.evaluate("__lh.vault('rflame')"); time.sleep(1.5); pg.screenshot(path=f"{out}/s-vault.png")
    pg.set_viewport_size({"width": 390, "height": 844}); time.sleep(1); pg.evaluate("__lh.start('d3')"); time.sleep(1.5); pg.screenshot(path=f"{out}/s-phone.png"); pg.evaluate("__lh.title()"); time.sleep(1); pg.screenshot(path=f"{out}/s-phone-title.png")
    print("sideways scroll:", pg.evaluate("document.documentElement.scrollWidth>innerWidth"))
    b.close()
finally: srv.kill()
print("\n".join(bad) or "no problems"); sys.exit(bool(bad))
