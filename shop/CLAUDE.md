# Slopware Merch

Wear the Slop, the merch shop: tees and hoodies printed on demand by Printful, paid on Stripe.

- `catalog.js` is everything for sale (designs, Printful variant ids, prices, flat shipping) and is shared with the checkout API so prices never come from the browser.
- `garment.js` draws a tee or hoodie with a design on it for the product pictures; `tryon.js` is the camera/photo try-on (MediaPipe pose landmarker 0.10.14 from jsDelivr finds shoulders and hips, `ANCHORS` in `garment.js` are mapped onto them; falls back to drag-to-place); `shop.js` is the page.
- Designs come from the games themselves, in three kinds (`kind` in the catalog): art drawn with a game's own modules, screenshots of the running game in a desktop-window frame, and prop sheets rendered from its Blender GLB models with three.js.
- `node tools/shop-designs.mjs [id…]` renders `print/<id>.png` (3600×4800, what Printful prints, so it must stay deployed) and `designs/<id>.png` (900×1200 previews).
- Cart is in `localStorage` key `slopware.cart.v1`.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
