// Aisle of the Damned: how big the world is. Every size that used to be a literal (60, 30/26, 11) comes from here,
// and the server's aotd.zone_bounds() / aotd.plaza_r() mirror these numbers (supabase migration "massive world").
// docs/MASSIVE-WORLD.md is the design these serve.

// A field zone spans [-FIELD_HALF, FIELD_HALF] on x and z: 1.28 km across, about 3.5 minutes on foot at 6 m/s.
export const FIELD_HALF = 640;
// The safe plaza at the heart of a zone (and the PvP haven in a capital).
export const PLAZA_R = 24;
// Brindlemarket, the trade city the Middling Wood road leads to: [half-width on x, half-depth on z] in metres.
export const TOWN_HALF = [300, 240];
// The race capitals are cities inside their field zones: radius of the walled city around the plaza.
export const CAPITAL_R = 150;

// Streaming. The ground, scatter and monsters exist only near the player.
export const CHUNK = 128;          // terrain tile size (m); FIELD_HALF*2 / CHUNK = 10 tiles a side
export const VIEW_R = 260;         // terrain tiles within this of the camera focus are built
export const ACTIVE_R = 150;       // camps within this of a player are spawned and simulated
export const SLEEP_R = 220;        // a spawned camp further than this from every player (and out of combat) is put away

// Old-size reference, for tools that convert saved positions (a save from before the scale-up is multiplied by this).
export const LEGACY = { fieldHalf: 60, townHalf: [30, 26], plazaR: 11 };
export const LEGACY_SCALE = FIELD_HALF / LEGACY.fieldHalf;
