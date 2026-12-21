// Written by tools/art/gear-portraits.mjs: where each piece of gear is on assets/gear/gear.webp. Do not edit by hand.
// Transparent cells of 128 px, 12 across. A key is <weapon or jewel type>_<item tier 1-5> or <armour slot>_<armour type>.
export const GEAR_SHEET = { src: new URL('../assets/gear/gear.webp', import.meta.url).href, cell: 128, cols: 12, rows: 10 };
export const GEAR_CELLS = {"sword_1":0,"sword_2":1,"sword_3":2,"sword_4":3,"sword_5":4,"mace_1":5,"mace_2":6,"mace_3":7,"mace_4":8,"mace_5":9,
  "dagger_1":10,"dagger_2":11,"dagger_3":12,"dagger_4":13,"dagger_5":14,"great_weapon_1":15,"great_weapon_2":16,"great_weapon_3":17,"great_weapon_4":18,"great_weapon_5":19,
  "wand_1":20,"wand_2":21,"wand_3":22,"wand_4":23,"wand_5":24,"staff_1":25,"staff_2":26,"staff_3":27,"staff_4":28,"staff_5":29,
  "shield_1":30,"shield_2":31,"shield_3":32,"shield_4":33,"shield_5":34,"tome_1":35,"tome_2":36,"tome_3":37,"tome_4":38,"tome_5":39,
  "relic_1":40,"relic_2":41,"relic_3":42,"relic_4":43,"relic_5":44,"bow_1":45,"bow_2":46,"bow_3":47,"bow_4":48,"bow_5":49,
  "thrown_1":50,"thrown_2":51,"thrown_3":52,"thrown_4":53,"thrown_5":54,"lute_1":55,"lute_2":56,"lute_3":57,"lute_4":58,"lute_5":59,
  "horn_1":60,"horn_2":61,"horn_3":62,"horn_4":63,"horn_5":64,"drum_1":65,"drum_2":66,"drum_3":67,"drum_4":68,"drum_5":69,
  "head_cloth":70,"head_leather":71,"head_mail":72,"head_plate":73,"shoulders_cloth":74,"shoulders_leather":75,"shoulders_mail":76,"shoulders_plate":77,"chest_cloth":78,"chest_leather":79,
  "chest_mail":80,"chest_plate":81,"hands_cloth":82,"hands_leather":83,"hands_mail":84,"hands_plate":85,"waist_cloth":86,"waist_leather":87,"waist_mail":88,"waist_plate":89,
  "legs_cloth":90,"legs_leather":91,"legs_mail":92,"legs_plate":93,"feet_cloth":94,"feet_leather":95,"feet_mail":96,"feet_plate":97,"neck_1":98,"neck_2":99,
  "neck_3":100,"neck_4":101,"neck_5":102,"ring_1":103,"ring_2":104,"ring_3":105,"ring_4":106,"ring_5":107,"trinket_1":108,"trinket_2":109,
  "trinket_3":110,"trinket_4":111,"trinket_5":112};
// The cell of an item ({ base, slot, armorType, level }), or -1 when there is no picture for it.
export function gearCell(it) {
  const tier = Math.min(5, Math.max(1, Math.ceil((it?.level || 1) / 5))), slot = String(it?.slot || '').replace(/_\d$/, '');
  return GEAR_CELLS[it?.armorType ? slot + '_' + it.armorType : (it?.weaponType || it?.base) + '_' + tier] ?? GEAR_CELLS[slot + '_' + tier] ?? -1;
}
// The same as inline CSS for a square of any size, e.g. '<i class="gear-pic" style="' + gearPic(it) + '"></i>'; '' when there is none.
export function gearPic(it) {
  const i = gearCell(it), s = GEAR_SHEET; if (i < 0) return '';
  return `background:url(${s.src}) ${(i % s.cols) / (s.cols - 1) * 100}% ${Math.floor(i / s.cols) / (s.rows - 1) * 100}% / ${s.cols * 100}% ${s.rows * 100}% no-repeat`;
}
