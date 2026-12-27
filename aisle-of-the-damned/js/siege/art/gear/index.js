// The siege gear that has its own look. No three.js here: the item icons read this list too.
import tongs from './sg_broiler_tongs.js';
import hoe from './sg_prize_hoe.js';
import stick from './sg_walking_stick.js';
import slicer from './sg_coldcut_slicer.js';
import ribbon from './sg_ribbon_cutter.js';
import oven from './sg_oven_door.js';
import tannoy from './sg_tannoy.js';
import gap from './sg_gap_dagger.js';
import noon from './sg_noon_wand.js';
import scoop from './sg_one_scoop.js';
import tube from './sg_saint_tube.js';
import book from './sg_recipe_book.js';
import kept from './sg_what_it_kept.js';
import axe from './sg_bigger_axe.js';
import shelf from './sg_top_shelf.js';

export const SIEGE_GEAR = Object.fromEntries([tube, book, kept, axe, shelf, oven, tannoy, gap, noon, scoop, tongs, hoe, stick, slicer, ribbon].map(p => [p.id, p]));
