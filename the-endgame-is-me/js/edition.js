// The studio site remains the full game. Store builds get their edition
// from the native launcher or the HTML export, never from a save or a query.
export const storeBuild = !!globalThis.slopDesktop || !!globalThis.document?.querySelector('meta[name="endgame-free"]');
export const remastered = !storeBuild || globalThis.slopDesktop?.hasRemastered === true;
export const canPlay = id => id === 'storybook' || id === 'pixel' || remastered;
