// The siege gear that has its own look. No three.js here: the item icons read this list too.
import tongs from './sg_broiler_tongs.js';
import hoe from './sg_prize_hoe.js';
import stick from './sg_walking_stick.js';
import slicer from './sg_coldcut_slicer.js';
import ribbon from './sg_ribbon_cutter.js';

export const SIEGE_GEAR = Object.fromEntries([tongs, hoe, stick, slicer, ribbon].map(p => [p.id, p]));
