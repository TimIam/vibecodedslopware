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
import aphid from './sg_aphid_dagger.js';
import spit from './sg_the_spit.js';
import rook from './sg_ninety_off.js';
import gourd from './sg_hollow_gourd.js';
import load from './sg_load_shield.js';
import grudge from './sg_frozen_grudge.js';
import thumb from './sg_thumb_scale.js';
import tusk from './sg_found_tusk.js';
import week from './sg_week_ahead.js';
import pen from './sg_eaten_pen.js';
import eclipse from './sg_eclipse_handle.js';
import credit from './sg_store_credit.js';
import femur from './sg_calcium_femur.js';
import loss from './sg_acceptable_loss.js';
import tune from './sg_shop_tune.js';
import proof from './sg_proof_purchase.js';
import mustgo from './sg_must_go.js';
import reduced from './sg_slightly_reduced.js';
import margin from './sg_margin_error.js';
import vote from './sg_casting_vote.js';
import hammer from './sg_first_hammer.js';
import never from './sg_never_close.js';
import opener from './sg_letter_opener.js';
import pole from './sg_top_pole.js';
import lease from './sg_lease_pen.js';
import queue from './sg_long_queue.js';
import open from './sg_open_sign.js';
import ledger from './sg_first_ledger.js';
import coin from './sg_first_coin.js';
import mitts from './sg_flash_mitts.js';
import apron from './sg_grocer_apron.js';
import veil from './sg_second_veil.js';
import yeti from './sg_yeti_mantle.js';
import treads from './sg_metre_treads.js';
import pearls from './sg_past_pearls.js';
import hauberk from './sg_sliced_winter.js';
import signet from './sg_cold_signet.js';
import pads from './sg_basting_pads.js';
import plate900 from './sg_900_plate.js';
import knob from './sg_past_max.js';
import allot from './sg_allotment_legs.js';
import honeydew from './sg_honeydew_ring.js';
import greaves from './sg_weight_greaves.js';
import mantle from './sg_final_mantle.js';
import slip from './sg_signed_slip.js';
import cap from './sg_no_shadow_cap.js';
import coif from './sg_announce_coif.js';
import robe from './sg_flicker_robe.js';
import slippers from './sg_wet_slippers.js';
import girdle from './sg_swine_girdle.js';
import knitted from './sg_granny_gloves.js';
import match from './sg_poor_match.js';
import dark from './sg_dark_gloves.js';
import norefund from './sg_no_refund.js';
import hardhat from './sg_hard_hat.js';
import thirty from './sg_thirty_days.js';
import vp from './sg_vp_plate.js';
import forecast from './sg_director_forecast.js';
import quorum from './sg_quorum_hauberk.js';
import lanyard from './sg_founder_lanyard.js';

export const SIEGE_GEAR = Object.fromEntries([lanyard, quorum, forecast, vp, thirty, hardhat, norefund, dark, match, knitted, girdle, slippers, robe, coif, cap, slip, mantle, greaves, honeydew, allot, knob, plate900, pads, signet, hauberk, pearls, treads, yeti, veil, apron, mitts, coin, ledger, open, queue, lease, pole, opener, never, hammer, vote, margin, reduced, mustgo, proof, tune, loss, femur, credit, eclipse, pen, week, tusk, thumb, grudge, load, gourd, rook, spit, aphid, tube, book, kept, axe, shelf, oven, tannoy, gap, noon, scoop, tongs, hoe, stick, slicer, ribbon].map(p => [p.id, p]));

// A dropped piece is known by its name and base (js/siege/loot.js NAMED), so nothing is stored on it: old saves and the server's
// items show the look too. it.legendary is only for the story's legendaries, which bring powers; a siege piece never has it.
const byName = new Map(Object.values(SIEGE_GEAR).map(p => [p.name, p]));
export function siegeArt(it) {
  const p = it?.name && byName.get(it.name);
  return p && it.base === p.base && (it.rarity === 'epic' || it.rarity === 'legendary') ? p.id : null;
}
/** The id of the look of its own that an item shows, or null. art: a look that came without a name (another player's, a body's). */
export const lookId = it => it?.legendary || it?.art || siegeArt(it);
