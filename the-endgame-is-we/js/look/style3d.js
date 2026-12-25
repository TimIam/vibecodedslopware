// style3d.js for a partner's boss: the same exports, fixed to the style in this module's own address (js/maps.js)
import { realms } from '/the-endgame-is-3d/js/realms3d.js';
const p = new URL(import.meta.url).searchParams.get('p');
export { styles, graphicsNames, nextStyle } from '/the-endgame-is-3d/js/style3d.js';
export const style = p === 'real' ? 'storybook' : p;
export const graphics = () => p;
export const moonrise = style === 'moonrise', ashen = style === 'ashen', sugar = style === 'sugar', realm = realms[style];
export const onStyleChange = () => {}, setStyle = () => {};
