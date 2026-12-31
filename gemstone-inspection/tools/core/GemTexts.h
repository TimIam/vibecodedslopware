// The handbook, one gem at a time: what a sign looks like in this gem, which stones it fits, and who says so.
// Info(Obs) in GemEvidence.h holds the general wording. A line here replaces it where the general one speaks of another gem or leaves out which stone is meant.
// Every line that says which stones begins with one of four words: Proves, Points to, Fits, Rules out. "*" stands for every stone of this gem.
// "Fits" is worked out from the same table that marks the reports, so the handbook cannot promise what the marking denies.
#pragma once
#include "GemEvidence.h"
#include <cctype>

namespace Gem
{
struct Local { Obs obs; Species species; const char* look; const char* meaning; const char* fits; };
inline const std::vector<Local>& Locals()
{
	const Species D = Species::Diamond, R = Species::Ruby, E = Species::Emerald, B = Species::Sapphire; const char* all = "*";
	static const std::vector<Local> t = {
	// ---- cracks, clouds, crystals
	{ Obs::Feather, D, nullptr, "Any diamond can crack, natural or lab-grown, and so can a lookalike.", all },
	{ Obs::Feather, R, nullptr, "Any ruby can crack, whatever its origin, and so can spinel. A crack in a heated or filled stone usually looks different: healed, or glassy.", all },
	{ Obs::Feather, E, nullptr, "Nearly every natural emerald has cracks. Lab-grown ones can have them too. What matters is whether something was put in them.", all },
	{ Obs::Feather, B, nullptr, "Any sapphire can crack, natural or lab-grown.", all },
	{ Obs::Pinpoints, D, nullptr, "Natural and lab-grown diamonds of every kind have them, and moissanite too.", nullptr },
	{ Obs::Pinpoints, E, nullptr, "Dust clouds of tiny growth tubes are usual in hydrothermal emerald. Clouds in a natural emerald can look the same, so this alone decides nothing.", "Fits hydrothermal and natural emerald" },
	{ Obs::Pinpoints, B, nullptr, "In a natural sapphire the haze is very fine rutile. Flux-grown sapphire has dust clouds that look alike.", nullptr },
	{ Obs::GraphiteFlake, D, nullptr, "Carbon that turned to graphite. Natural diamonds have it, and CVD diamonds can have it as well.", nullptr },
	{ Obs::RoundBubble, D, nullptr, "Diamond never has gas bubbles. Cubic zirconia, which is grown from a melt, can.", nullptr },
	{ Obs::RoundBubble, R, nullptr, "Gas caught in a melt: flame-fusion ruby or glass. With curved layers beside it, it proves flame-fusion ruby.", nullptr },
	{ Obs::RoundBubble, E, nullptr, "Loose round bubbles mean glass. Emerald is never made by melting, so it has none.", nullptr },
	{ Obs::RoundBubble, B, nullptr, "Gas caught in a melt: flame-fusion sapphire, synthetic spinel or glass. With curved layers beside it, it proves flame-fusion sapphire.", nullptr },
	{ Obs::SilkLong, R, nullptr, "Rutile needles that grew in the ground. High heat dissolves them, so this ruby was not strongly heated. Gentle heating is not ruled out: needles last to about 1100 C.", nullptr },
	{ Obs::SilkLong, B, nullptr, "Rutile needles that grew in the ground. High heat dissolves them, so this sapphire was not strongly heated. Gentle heating is not ruled out: needles last to about 1100 C.", nullptr },
	{ Obs::SilkBroken, R, nullptr, "The needles began to dissolve in a furnace: a natural ruby heated to a high temperature.", nullptr },
	{ Obs::SilkBroken, B, nullptr, "The needles began to dissolve in a furnace: a natural sapphire heated to a high temperature. Stones for diffusion treatment go through the same furnace.", nullptr },
	{ Obs::NaturalCrystal, R, nullptr, "A mineral from the rock the ruby grew in, still sharp, so the stone was probably not strongly heated. A glass-filled ruby is a natural stone too and can keep such crystals.", nullptr },
	{ Obs::NaturalCrystal, E, nullptr, "Usually a mineral from the rock around a natural emerald. Not proof: lab-grown emerald can hold colourless prisms of phenakite that look much the same.", nullptr },
	{ Obs::NaturalCrystal, B, nullptr, "A mineral from the rock the sapphire grew in, still sharp, so the stone was probably not strongly heated. A glass-filled sapphire is a natural stone too and can keep such crystals.", nullptr },
	{ Obs::HealedFracture, R, nullptr, "A crack that closed again. In natural ruby water did it, in heated ruby the flux of the furnace, and flux-grown and treated flame-fusion ruby can show the same pattern.", nullptr },
	{ Obs::HealedFracture, E, nullptr, "A crack that closed again. Natural, hydrothermal and flux-grown emerald all have them, and so do the natural halves of a glued stone.", nullptr },
	{ Obs::HealedFracture, B, nullptr, "A crack that closed again. Natural, heated, flux-grown, hydrothermal and even treated flame-fusion sapphire can all show one.", nullptr },
	{ Obs::Snowball, R, nullptr, "The crystal inside melted or changed in a furnace: a natural ruby that was heated.", nullptr },
	{ Obs::Snowball, B, nullptr, "The crystal inside melted or changed in a furnace: a natural sapphire that was heated. Diffusion treatment uses still greater heat and leaves the same mark.", nullptr },
	{ Obs::DiscoidFracture, R, nullptr, "The crystal swelled in a furnace and cracked the ruby round it. Red spinel shows such discs as well.", nullptr },
	{ Obs::DiscoidFracture, B, nullptr, "The crystal swelled in a furnace and cracked the sapphire round it. One exception is known: unheated sapphires from Yogo Gulch have natural discs.", nullptr },
	{ Obs::BlackSpecks, D, nullptr, "The commonest thing to find in a CVD diamond. Natural diamonds have specks that look alike.", "Fits CVD diamond and natural diamond" },
	{ Obs::MetalFlux, D, nullptr, "Metal from the press a pressure-grown (HPHT) diamond grew in. If a magnet pulls the stone as well, it is close to proof. A few large natural diamonds hold similar metal.", nullptr },
	{ Obs::GrowthSectors, D, nullptr, "Diamond that grew in a press (HPHT) as a cube and an octahedron at once. Seen in coloured stones, mostly early ones. Near-colourless ones seldom show it.", "Proves pressure-grown (HPHT) diamond" },
	{ Obs::SwCross, D, nullptr, "The growth sectors of a pressure-grown (HPHT) diamond, lit up.", "Proves pressure-grown (HPHT) diamond" },
	{ Obs::MoissaniteNeedles, D, nullptr, "Moissanite. Nearly all the stones studied in 1997 had them.", nullptr },
	{ Obs::StrainMosaic, D, nullptr, "The usual strain of a natural diamond.", nullptr },
	{ Obs::StrainColumns, D, nullptr, "Suggests a CVD diamond without proving it, and speaks against a pressure-grown one.", nullptr },
	{ Obs::StrainNone, D, nullptr, "Pressure-grown (HPHT) diamond grows with almost no strain. Not proof: a natural diamond was once misjudged this way.", nullptr },
	// ---- fillers and leftovers
	{ Obs::FilledFracture, R, nullptr, "Lead glass in the crack. Glass bends light nearly as ruby does, so the crack almost vanishes and only the flash gives it away.", nullptr },
	{ Obs::FilledFracture, E, nullptr, "A resin in the crack. Oil gives no flash, so no flash does not mean no filler.", nullptr },
	{ Obs::FlatBubble, R, nullptr, "Gas trapped in the glass that fills a crack. All 50 glass-filled rubies of one 2006 study had such bubbles.", nullptr },
	{ Obs::FlatBubble, E, nullptr, "Gas trapped in whatever fills the crack. It proves a filler. It does not say whether that is oil or resin.", nullptr },
	{ Obs::FlatBubble, B, nullptr, "Gas trapped in the glass that fills a crack.", nullptr },
	{ Obs::FluxVeil, R, nullptr, "Leftover flux. Either the ruby grew in it, or it was heated with it to heal its cracks. Look for natural crystals or silk to tell which.", nullptr },
	{ Obs::FluxVeil, E, nullptr, "Leftover flux from the melt a flux-grown emerald grew in.", nullptr },
	{ Obs::FluxVeil, B, nullptr, "Leftover flux from the melt a flux-grown sapphire grew in.", nullptr },
	{ Obs::FluxDrops, R, nullptr, "Droplets of the melt a flux-grown ruby grew in.", nullptr },
	{ Obs::FluxDrops, E, nullptr, "Droplets of the melt a flux-grown emerald grew in.", nullptr },
	{ Obs::FluxDrops, B, nullptr, "Droplets of the melt a flux-grown sapphire grew in.", nullptr },
	{ Obs::Platinum, R, nullptr, "Platinum from the crucible of a flux-grown ruby. One maker's 160 stones had none, so its absence means nothing.", nullptr },
	{ Obs::Platinum, E, nullptr, "Platinum from the crucible of a flux-grown emerald. Many have none, so its absence means nothing.", nullptr },
	{ Obs::Platinum, B, nullptr, "Platinum from the crucible of a flux-grown sapphire. Many have none, so its absence means nothing.", nullptr },
	{ Obs::OctahedraRows, R, nullptr, "Tiny spinel crystals inside a spinel. Red spinel was taken for ruby for centuries.", nullptr },
	{ Obs::PoreLayer, R, nullptr, "The gaps left between one fused layer of powder and the next. No crystal grows like this.", nullptr },
	{ Obs::MetalCrumbs, E, "A patch of tiny opaque grains, gold coloured under a fibre light, black against the light.", "Gold from the lining of the pressure vessel a hydrothermal emerald grew in.", nullptr },
	{ Obs::MetalCrumbs, B, "A patch of tiny opaque grains, copper coloured under a fibre light, black against the light.", "Copper from the pressure vessel a hydrothermal sapphire grew in.", nullptr },
	{ Obs::GrowthTubes, E, nullptr, "Hollow tubes along the length of a natural beryl crystal. A filled emerald keeps them, and so do the natural halves of a glued stone.", nullptr },
	// ---- growth
	{ Obs::CurvedStriae, R, "Fine arcs, close together like the grooves of a record, that cross facets without bending at an angle.", "Layers of a melt that dripped onto a rounded top: flame-fusion ruby. Not seeing them proves nothing.", nullptr },
	{ Obs::CurvedStriae, B, "Broad, soft-edged bands of colour that bend in an arc and cross facets without a corner.", "Layers of a melt that dripped onto a rounded top: flame-fusion sapphire. Not seeing them proves nothing.", nullptr },
	{ Obs::AngularZoning, R, nullptr, "Flat crystal faces, one after another. Natural ruby has them, heated or not, and flux-grown ruby has them too. It only rules out flame-fusion ruby, whose layers are curved.", nullptr },
	{ Obs::AngularZoning, E, nullptr, "Flat crystal faces, one after another. Natural and flux-grown emerald both have them.", nullptr },
	{ Obs::AngularZoning, B, nullptr, "Flat crystal faces, one after another. Natural sapphire has them, heated or not, and flux-grown sapphire has them too. It only rules out flame-fusion sapphire, whose layers are curved.", nullptr },
	{ Obs::GlassSwirls, R, nullptr, "Red glass that was stirred and cooled.", nullptr }, { Obs::GlassSwirls, B, nullptr, "Blue glass that was stirred and cooled.", nullptr },
	{ Obs::GrainMosaic, R, nullptr, "Powder fused into a solid of many small grains. A ruby crystal is one piece all through.", nullptr },
	{ Obs::ChevronGrowth, E, nullptr, "Hydrothermal emerald, when clearly seen. Not every one shows it, and the stone has to lie the right way.", nullptr },
	{ Obs::ChevronGrowth, B, nullptr, "Hydrothermal sapphire, when clearly seen. Not every one shows it, and the stone has to lie the right way.", nullptr },
	{ Obs::SeedPlate, E, nullptr, "The slice of beryl a hydrothermal emerald was grown on. It is usually cut away.", nullptr },
	{ Obs::SeedPlate, B, nullptr, "The slice of colourless sapphire a hydrothermal sapphire was grown on. It is usually cut away.", nullptr },
	{ Obs::NoFiller, R, nullptr, "Rules out glass in the cracks. Says nothing about where the ruby came from or whether it was heated.", "Fits every ruby and lookalike except glass-filled ruby" },
	{ Obs::NoFiller, E, nullptr, "Makes a filler unlikely. Oil in a small crack is easily missed, and it says nothing about where the emerald came from.", "Fits every emerald and lookalike except filled emerald" },
	{ Obs::NoFiller, B, nullptr, "Rules out glass in the cracks. Says nothing about where the sapphire came from or whether it was heated.", "Fits every sapphire and lookalike except glass-filled sapphire" },
	// ---- polariscope
	{ Obs::StrainTatami, D, nullptr, "Seen in some natural diamonds with almost no nitrogen (type IIa), and in CVD diamonds. It proves neither.", nullptr },
	{ Obs::StrainTatami, B, nullptr, "Sapphire never does this. Synthetic spinel, a common blue imitation, does.", nullptr },
	{ Obs::PolarBlinks, D, nullptr, "The stone splits light in two, which diamond cannot do. Moissanite does.", nullptr },
	{ Obs::PolarBlinks, R, nullptr, "The stone splits light in two, as every ruby does, natural or lab-grown. Spinel and glass stay dark.", nullptr },
	{ Obs::PolarBlinks, E, nullptr, "The stone splits light in two, as every emerald does, natural or lab-grown. Glass does not.", nullptr },
	{ Obs::PolarBlinks, B, nullptr, "The stone splits light in two, as every sapphire does, natural or lab-grown. Spinel and glass do not.", nullptr },
	{ Obs::PolarDark, D, nullptr, "Cubic zirconia. A diamond nearly always shows at least a little strain.", nullptr },
	{ Obs::PolarDark, R, nullptr, "The stone does not split light, so it is no ruby: spinel or glass.", nullptr },
	{ Obs::PolarDark, E, nullptr, "The stone does not split light, so it is no emerald: glass.", nullptr },
	{ Obs::PolarDark, B, nullptr, "The stone does not split light, so it is no sapphire: glass.", nullptr },
	{ Obs::PolarSnake, R, nullptr, "Strain frozen into glass.", nullptr }, { Obs::PolarSnake, E, nullptr, "Strain frozen into glass.", nullptr }, { Obs::PolarSnake, B, nullptr, "Strain frozen into glass.", nullptr },
	{ Obs::PolarGrains, R, nullptr, "Thousands of small crystals, each turned its own way. Worked out from the published structure, not seen in a published polariscope picture.", nullptr },
	// ---- long wave
	{ Obs::LwInert, D, nullptr, "The usual result for every kind of diamond, natural or lab-grown, and for most moissanite.", nullptr },
	{ Obs::LwInert, E, nullptr, "The usual result for natural emerald, for many hydrothermal ones and for glass. Flux-grown emerald seldom stays dark.", nullptr },
	{ Obs::LwInert, B, nullptr, "The usual result for natural sapphire, heated or not, and for flame-fusion and hydrothermal sapphire.", nullptr },
	{ Obs::LwBlue, D, nullptr, "About a third of natural diamonds in the D to N range glow blue. Lab-grown ones rarely do.", nullptr },
	{ Obs::LwYellowGreen, D, nullptr, "Cubic zirconia often, some early lab-grown diamonds, a few natural and CVD ones.", nullptr },
	{ Obs::LwYellowGreen, E, nullptr, "The glue of an assembled stone, or oil in a natural emerald.", nullptr },
	{ Obs::LwOrange, D, nullptr, "Some moissanite, some untreated CVD diamond and now and then an early lab-grown one.", nullptr },
	{ Obs::LwOrange, B, "A dim apricot orange, like an ember.", "Many natural sapphires glow like this, heated or not. So does the glass in a filled one, which is why it settles nothing.", nullptr },
	{ Obs::LwRedStrong, R, nullptr, "Chromium with little iron to damp it. Natural rubies from marble do this, heated or not, and so do most lab-grown rubies and red spinel.", nullptr },
	{ Obs::LwRedStrong, E, nullptr, "Chromium with no iron to damp it. Usual in flux-grown emerald, found in some hydrothermal ones and in a few very fine natural stones from Colombia.", nullptr },
	{ Obs::LwRedStrong, B, nullptr, "Synthetic spinel coloured by cobalt, a common blue imitation. Blue sapphire itself does not glow like this.", nullptr },
	{ Obs::LwRedWeak, R, nullptr, "Iron damps the glow. Typical of natural rubies from iron-rich rock, heated or not. Red glass can do it too.", nullptr },
	{ Obs::LwRedWeak, E, nullptr, "Flux-grown emerald often, hydrothermal and natural emerald sometimes.", nullptr },
	{ Obs::LwRedWeak, B, nullptr, "Some hydrothermal sapphire. It settles nothing by itself.", nullptr },
	{ Obs::LwCrackNet, R, nullptr, "The glass in the cracks glows and the ruby round it does not.", nullptr },
	{ Obs::LwCrackNet, E, nullptr, "The oil or resin in the cracks glows and the emerald round it does not.", nullptr },
	{ Obs::LwPatchy, B, nullptr, "A good sign of flux-grown sapphire, though not proof.", nullptr },
	// ---- short wave
	{ Obs::SwInert, D, nullptr, "Usual for natural diamond, moissanite and cubic zirconia, and for about half of CVD diamonds. Pressure-grown (HPHT) diamonds seldom stay dark.", nullptr },
	{ Obs::SwInert, E, nullptr, "Usual for natural emerald, filled or not. Many lab-grown ones stay dark too.", nullptr },
	{ Obs::SwInert, B, nullptr, "Usual for natural sapphire that was never heated, and for hydrothermal sapphire. Many heated ones stay dark too.", nullptr },
	{ Obs::SwWeakerBlue, D, nullptr, "The usual order in natural diamond: bright under long wave, dim under short wave.", nullptr },
	{ Obs::SwRed, R, nullptr, "Nearly every ruby does this, natural or lab-grown, and red spinel too. Not useful for origin.", nullptr },
	{ Obs::SwRed, E, nullptr, "Lab-grown emerald more often than natural.", nullptr },
	{ Obs::SwRed, B, nullptr, "The glass in a filled sapphire, or a hydrothermal sapphire.", nullptr },
	{ Obs::SwChalky, R, nullptr, "Titanium freed by a hot furnace: heated natural ruby. Flame-fusion and flux-grown ruby can do it too, and so can glass.", nullptr },
	{ Obs::SwChalky, E, "A milky, chalky glow over the whole stone.", "Glass. Emerald does not glow like this.", nullptr },
	{ Obs::SwChalky, B, nullptr, "Titanium freed by a hot furnace: heated natural sapphire, with the glow in straight, angled zones. Lab-grown sapphire, synthetic spinel and glass can be chalky too, and so can a few unheated stones.", nullptr },
	{ Obs::SwCurved, B, nullptr, "Curved layers of a melt: flame-fusion sapphire. The curve is what counts, because heated natural stones glow in straight zones.", nullptr },
	// ---- weight and refraction
	{ Obs::GlowNone, D, nullptr, "The usual result for natural diamond, moissanite and cubic zirconia. Not proof: some pressure-grown diamonds stay black too.", nullptr },
	{ Obs::GlowBrief, D, nullptr, "Now and then a CVD diamond that was heated after growth, and a few natural ones. For CVD the blue glow is documented in the deep-UV imager. Under a hand lamp it is seldom seen.", nullptr },
	{ Obs::GlowLong, D, nullptr, "Pressure-grown (HPHT) diamond, most modern ones and some early ones. A stone can look dark while the lamp is on and still glow after it. It glows under the lamp too, but the lamp's own violet light and eyes not yet used to the dark hide a weak glow.", nullptr },
	{ Obs::GlowShift, D, nullptr, "Two glows at once: blue-green, which halves in about nine seconds, and yellow-orange, which takes about thirty. So blue comes first and orange stays. In one study 13 of 42 modern pressure-grown (HPHT) diamonds had the orange part.", nullptr },
	{ Obs::ThermalNot, D, nullptr, "Cubic zirconia. Every diamond carries heat away, and so does moissanite.", nullptr },
	{ Obs::ConductSome, D, nullptr, "Moissanite, or a pressure-grown diamond with a trace of boron.", nullptr },
	{ Obs::MagnetNone, D, nullptr, "Proves nothing. Natural and CVD diamonds are never pulled, and 58% of one maker's pressure-grown ones were not either.", nullptr },
	{ Obs::MagnetPull, D, nullptr, "Metal inside: pressure-grown (HPHT) diamond, close to proof if you can also see the metal. A few large natural diamonds respond as well.", nullptr },
	{ Obs::SgMoissanite, D, nullptr, "Moissanite. Every diamond is 3.52.", nullptr }, { Obs::SgZirconia, D, nullptr, "Cubic zirconia. Every diamond is 3.52.", nullptr },
	{ Obs::DeepOctahedral, D, nullptr, "The layers of a diamond that grew in the ground.", nullptr }, { Obs::DeepNetwork, D, nullptr, "A natural diamond with almost no nitrogen (type II).", nullptr },
	{ Obs::DeepSectors, D, nullptr, "Diamond that grew in a press (HPHT), early or modern.", nullptr }, { Obs::DeepStriations, D, nullptr, "Diamond that grew from gas, layer on layer. The lines count, not their colour: heat and pressure after growth turn orange into greenish blue, blue or green.", nullptr },
	{ Obs::SgDiamond, D, nullptr, "Diamond, natural or lab-grown. Moissanite is lighter and cubic zirconia much heavier.", nullptr },
	{ Obs::SgCorundum, R, nullptr, "Ruby, natural or lab-grown, treated or not. Spinel, glass and sintered ruby are lighter.", nullptr },
	{ Obs::SgCorundum, B, nullptr, "Sapphire, natural or lab-grown, treated or not. Spinel and glass are lighter.", nullptr },
	{ Obs::SgSpinel, R, "About 3.60.", "Red spinel. Every ruby is near 4.00.", nullptr }, { Obs::SgSpinel, B, "About 3.64.", "Synthetic spinel. Every sapphire is near 4.00.", nullptr },
	{ Obs::SgPorous, R, nullptr, "Tiny holes make sintered ruby lighter than solid ruby. Worked out from the published pores.", nullptr },
	{ Obs::SgGlass, R, "Well away from 4.00.", "Glass.", nullptr }, { Obs::SgGlass, E, "Well away from 2.70.", "Glass.", nullptr }, { Obs::SgGlass, B, "Well away from 4.00.", "Glass.", nullptr },
	{ Obs::RiCorundum, R, "Two shadow edges. As the stone turns, one stays at 1.770 and the other moves between 1.762 and 1.770.", "Ruby, natural or lab-grown, treated or not. It rules out spinel and glass, which show one edge.", nullptr },
	{ Obs::RiCorundum, B, "Two shadow edges. As the stone turns, one stays at 1.770 and the other moves between 1.762 and 1.770.", "Sapphire, natural or lab-grown, treated or not. It rules out spinel and glass, which show one edge.", nullptr },
	{ Obs::RiGlass, R, "One edge that stays one as the stone turns, somewhere between 1.52 and 1.68.", "Glass. Ruby always reads close to 1.76.", nullptr }, { Obs::RiGlass, E, "One edge that stays one as the stone turns, near 1.51.", "Glass. Emerald shows two edges, between 1.555 and 1.590.", nullptr }, { Obs::RiGlass, B, "One edge that stays one as the stone turns, somewhere between 1.50 and 1.56.", "Glass. Sapphire always reads close to 1.76.", nullptr },
	{ Obs::RiSynSpinel, B, nullptr, "Synthetic spinel, a common blue imitation. Report it as 'Synthetic spinel'. This spinel is made by flame fusion too, but 'Flame fusion' on the report means flame-fusion sapphire, and that shows two edges.", nullptr },
	{ Obs::RiPatchy, R, "A smeared shadow that will not split in two, even on a spot rubbed flat for the test.", "Many tiny crystals instead of one: sintered ruby. Worked out from the published structure.", nullptr },
	{ Obs::RiBeryl, E, "Two shadow edges that part and meet as the stone turns. Both stay inside this range, 0.005 to 0.008 apart at most.", "Natural emerald, filled or not, and most hydrothermal emerald. A glued stone made of beryl reads the same.", nullptr },
	{ Obs::RiBerylLow, E, nullptr, "Flux-grown emerald, which has no water in it and so bends light a little less.", nullptr },
	{ Obs::SgBerylLow, E, nullptr, "Flux-grown emerald: no water in the crystal.", nullptr },
	// ---- dichroscope and spectroscope
	{ Obs::DichroTwo, R, "One window purplish red, the other orangy red.", "Ruby of any origin, natural or lab-grown. Spinel and glass show one colour.", nullptr },
	{ Obs::DichroGreen, E, "One window bluish green, the other yellowish green.", "Emerald of any origin, natural or lab-grown. Glass and glued stones show one colour.", nullptr },
	{ Obs::DichroBlue, B, "One window violetish blue, the other greenish blue.", "Blue sapphire of most origins, natural or lab-grown. Spinel, glass and cobalt-glass filled stones show one colour.", nullptr },
	{ Obs::DichroOne, R, "Both windows are the same clean, even red, and stay alike however you turn.", "Red spinel or red glass. Ruby always shows two colours.", nullptr },
	{ Obs::DichroOne, E, nullptr, "Green glass, or a glued stone whose colour is in the glue. Emerald always shows two colours.", nullptr },
	{ Obs::DichroOne, B, nullptr, "Synthetic spinel, glass, or a pale sapphire whose colour is only the glass in its cracks.", nullptr },
	{ Obs::DichroWeak, B, "The two windows are nearly alike: one a full yellow, the other slightly paler. Turn it twice before you call it one colour.", "Yellow sapphire of any origin. The pair is weak by nature in yellow stones.", nullptr },
	{ Obs::DichroOrange, B, "The windows are clearly unlike: one bright orange, the other a duller yellow-brown.", "Orange sapphire of any origin. The pair is strong in orange stones, unlike in yellow ones.", nullptr },
	{ Obs::DichroPatchy, R, "Both windows are speckled: small grains of purplish and orangy red side by side. As you turn, the grains change colour one by one, never a whole window at once.", "Grains pointing every way: sintered ruby. Worked out from the published structure.", nullptr },
	{ Obs::LineRuby, R, nullptr, "Ruby of any origin. Sintered ruby has the lines too.", nullptr },
	{ Obs::LineSpinel, R, nullptr, "Red spinel, or red glass. Not ruby.", nullptr },
	{ Obs::LineNone, D, nullptr, "Lab-grown diamond, moissanite and cubic zirconia have no line. Nor do natural diamonds with next to no nitrogen, so an empty spectrum proves nothing.", nullptr },
	{ Obs::LineNone, E, nullptr, "Glass coloured by something other than chromium. Every emerald shows chromium lines.", nullptr },
	{ Obs::LineNone, B, nullptr, "Flame-fusion and hydrothermal sapphire have no line. Many heated natural ones have none either.", nullptr },
	{ Obs::LineCobalt, B, nullptr, "Cobalt: synthetic spinel, or the blue glass in a filled sapphire. Natural sapphire gets its blue from iron and titanium.", nullptr },
	{ Obs::LineIron, B, nullptr, "Usual in natural sapphire. Not proof: flux-grown sapphire can show it, and heated natural ones can lack it.", nullptr },
	{ Obs::LabMelt, B, "Titanium and iron only as a trace, and no gallium.", "Too pure for the ground: flame-fusion sapphire.", nullptr },
	{ Obs::LabDiffused, B, "Beryllium at several ppma, or titanium that falls away from the skin inwards.", "Diffusion-treated. For most beryllium-treated stones this is the only proof there is.", nullptr },
	// ---- deep UV and analysis
	{ Obs::DeepEven, D, nullptr, "Moissanite or cubic zirconia. A diamond nearly always shows how it grew.", nullptr },
	{ Obs::DeepEven, R, nullptr, "Spinel, glass, or a ruby that grew too evenly to show it. Settles nothing.", nullptr },
	{ Obs::DeepEven, B, nullptr, "Synthetic spinel, glass, hydrothermal and diffusion-treated sapphire, or a natural one that grew too evenly to show it. Settles nothing.", nullptr },
	{ Obs::DeepCurved, R, nullptr, "Curved layers of a melt: flame-fusion ruby.", nullptr }, { Obs::DeepCurved, B, nullptr, "Curved layers of a melt: flame-fusion sapphire.", nullptr },
	{ Obs::DeepAngular, R, nullptr, "Flat crystal faces: natural ruby, heated or not, or flux-grown ruby.", nullptr }, { Obs::DeepAngular, B, nullptr, "Flat crystal faces: natural sapphire, heated or not, or flux-grown sapphire.", nullptr },
	{ Obs::DeepGrains, R, nullptr, "Sintered ruby. Worked out from the published structure.", nullptr }, { Obs::DeepCracks, B, "Chalky blue lines like a spider web, over a dark stone.", "Glass in the cracks of a filled sapphire.", nullptr },
	{ Obs::DeepCracks, E, "Blue lines where cracks reach the surface, over a red or orange stone.", "Resin or oil in the cracks. The more there is, the bluer. The emerald itself glows red to orange. The picture shows that there is a filler and not which one.", nullptr },
	{ Obs::DeepEven, E, "Red, orange or nearly dark all over, with no lines.", "Nothing that glows in the cracks. Natural and lab-grown emerald look alike here: we found no published pictures of growth patterns. Oil can stay dark, so it does not clear a stone of oil.", nullptr },
	// ---- analysis of diamond and ruby
	{ Obs::LabDiamond, D, "Infrared: nitrogen in A or B groups (1282, 1175 cm-1), or none. Photoluminescence: N3 at 415.2 nm or GR1 at 741 nm. No nickel, no silicon.", "Nitrogen needs millions of years to gather in groups. A natural diamond without nitrogen shows itself by lines that only long rest in the earth and natural radiation leave together.", nullptr },
	{ Obs::LabHPHT, D, "Infrared: boron (2800 cm-1) or single nitrogen (1344 cm-1). Photoluminescence: nickel at 883/884 nm. Iron, nickel or cobalt among the elements.", "Diamond that grew in a press from molten metal, early or modern. Early ones are mostly yellow from single nitrogen.", nullptr },
	{ Obs::LabCVD, D, "Infrared: next to no nitrogen (type IIa). Photoluminescence: silicon at 736.6/736.9 nm. Stones left as grown also show 596/597 nm.", "Diamond that grew from gas. The silicon comes from the reactor's windows. It has turned up in a few natural stones, so it counts together with the rest and not alone.", nullptr },
	{ Obs::LabOther, D, "Raman lines of silicon carbide (767, 789 cm-1), or zirconium among the elements. Diamond has one sharp line at 1332 cm-1.", "An imitation: moissanite or cubic zirconia.", nullptr },
	{ Obs::LabNatural, R, "Iron, vanadium and gallium all present, no platinum, lead or molybdenum. In the infrared no 3232 cm-1 band.", "A natural ruby, shown by several elements together. Not every heated ruby forms the 3232 band, so silk or sharp crystals have to speak for an unheated stone.", nullptr },
	{ Obs::LabHeated, R, "Infrared bands at 3309 and 3232 cm-1 together, often with 3185. Iron, vanadium and gallium as in natural ruby.", "A natural ruby that was heated in a furnace. The 3309 band alone also turns up in unheated stones.", nullptr },
	{ Obs::LabFiller, R, "Lead at tens of per cent in the cracks, next to natural trace elements in the stone. The cracks are dark in the X-ray picture.", "A natural ruby filled with lead glass.", nullptr },
	{ Obs::LabMelt, R, "Chromium, a trace of titanium, and no gallium, vanadium or iron to speak of.", "Too pure for the ground: flame-fusion ruby.", nullptr },
	{ Obs::LabFlux, R, "Platinum, molybdenum, lanthanum, tungsten, lead or bismuth in the crystal itself.", "Leftovers of the flux and the crucible a flux-grown ruby grew in.", nullptr },
	{ Obs::LabGrains, R, "X-ray diffraction shows full rings, where a single crystal gives spots.", "Thousands of small crystals: sintered ruby. Worked out from the published structure.", nullptr },
	{ Obs::LabOther, R, "Raman lines of spinel (405, 665 cm-1), or the broad humps of a glass. Ruby has its strongest line at 418 cm-1.", "Not a ruby: red spinel or red glass.", nullptr },
	{ Obs::LabNatural, E, "Two kinds of water in the crystal, alkalis such as sodium and caesium, no chlorine, nickel or copper, and no oil or resin.", "A natural emerald with nothing in its cracks, shown by several measurements together.", nullptr },
	{ Obs::LabNatural, B, "Iron and gallium both present, no beryllium, no platinum, and titanium the same from skin to core.", "A natural sapphire, shown by several measurements together. It does not tell a heated stone from an unheated one.", nullptr },
	{ Obs::LabHydrothermal, E, "Chlorine bands at 2746, 2815 and 2887 cm-1, or nickel together with copper.", "Grown from hot water in a pressure vessel.", nullptr }, { Obs::LabHydrothermal, B, "Nickel and no iron, and infrared bands from 2980 down to 2016 cm-1.", "Grown from hot water in a pressure vessel.", nullptr },
	{ Obs::LabFlux, E, "No water bands at all between 3500 and 3800 cm-1.", "Grown from a molten flux.", nullptr }, { Obs::LabFlux, B, "Traces of platinum or molybdenum.", "Grown from a molten flux.", nullptr },
	{ Obs::LabFiller, E, "Infrared bands of a resin (3061, 3040 cm-1) or of an oil (2925, 2855 cm-1), beside the water bands of the emerald.", "A filled emerald. Only now can the filler be named.", nullptr }, { Obs::LabFiller, B, "Lead and cobalt in the cracks, beside natural iron and gallium in the stone.", "A sapphire filled with cobalt-coloured glass.", nullptr },
	{ Obs::LabOther, E, "The Raman humps of a glass, or beryl with a layer of glue in it.", "An imitation: green glass or a glued stone.", nullptr }, { Obs::LabOther, B, "Raman lines of spinel (405, 665 cm-1), or the broad humps of a glass.", "An imitation: blue glass or synthetic spinel.", nullptr },
	};
	return t;
}

// A class as it reads inside a sentence.
inline const char* Plain(Class c)
{
	static const char* t[ClassCount] = { "natural diamond", "early lab-grown diamond", "modern pressure-grown (HPHT) diamond", "CVD diamond", "moissanite", "cubic zirconia",
		"natural ruby", "heated ruby", "glass-filled ruby", "flame-fusion ruby", "flux-grown ruby", "laser-sintered ruby", "red spinel", "red glass",
		"natural emerald", "filled emerald", "hydrothermal emerald", "flux-grown emerald", "an assembled (glued) stone", "green glass",
		"natural sapphire", "heated sapphire", "diffusion-treated sapphire", "glass-filled sapphire", "flame-fusion sapphire", "flux-grown sapphire", "hydrothermal sapphire", "synthetic spinel", "blue glass" };
	return t[(int)c];
}
// "natural, heated or flux-grown ruby, or red spinel": the gem is named once
inline std::string Join(const std::vector<Class>& l, const char* last)
{
	auto list = [&](const std::vector<std::string>& v) { std::string s; for (size_t i = 0; i < v.size(); i++) { if (i) s += i + 1 == v.size() ? std::string(" ") + last + " " : std::string(", "); s += v[i]; } return s; };
	std::vector<std::string> own, other; const std::string noun = l.empty() ? "" : std::string(" ") + Info(Info(l[0]).species).key;
	for (Class c : l) { const std::string n = Plain(c); if (n.size() > noun.size() && n.compare(n.size() - noun.size(), noun.size(), noun) == 0) own.push_back(n.substr(0, n.size() - noun.size())); else other.push_back(n); }
	if (own.empty()) return list(other);
	std::string s = list(own) + noun; if (other.size() == 1) s += std::string(own.size() > 1 ? ", " : " ") + last + " " + other[0]; else if (!other.empty()) s += ", " + list(other); return s;
}
// What a line claims. fits begins with the matching word, so a screen can set word and stones apart.
enum class Claim { Fits = 0, Points, Proves, Excludes };
inline const char* Word(Claim c) { static const char* t[] = { "Fits", "Points to", "Proves", "Rules out" }; return t[(int)c]; }
struct Says { std::string look, meaning, fits, source; Claim claim = Claim::Fits; };
inline const char* Everything(Species sp) { static const char* t[SpeciesCount] = { "every diamond and lookalike", "every ruby and lookalike", "every emerald and lookalike", "every sapphire and lookalike" }; return t[(int)sp]; }

// Only the sources of this gem's own list: a reader of the emerald page should not be sent to a paper on diamonds.
inline std::string OwnSources(const std::string& all, char tag)
{
	std::string out, word; size_t i = 0;
	while (i < all.size()) { size_t e = all.find(' ', i); if (e == std::string::npos) e = all.size(); word = all.substr(i, e - i); i = e + 1; if (word.size() > 1 && word[0] == tag && std::isdigit((unsigned char)word[1])) { while (!word.empty() && (word.back() == ';' || word.back() == ',')) word.pop_back(); if (!out.empty()) out += ' '; out += word; } }
	return out;
}
inline Says About(Obs o, Species sp)
{
	const ObsInfo& f = Info(o); Says r; r.look = f.look; r.meaning = f.meaning; r.source = OwnSources(f.source, Info(sp).tag[0]);
	auto claim = [&](Claim c, const std::string& stones) { r.claim = c; r.fits = std::string(Word(c)) + " " + stones; };
	for (const Local& l : Locals()) if (l.obs == o && l.species == sp)
	{
		if (l.look) r.look = l.look;
		if (l.meaning) r.meaning = l.meaning;
		if (!l.fits) continue;
		if (l.fits[0] == '*') claim(Claim::Fits, Everything(sp));
		else for (Claim c : { Claim::Fits, Claim::Points, Claim::Proves, Claim::Excludes }) { const std::string w = Word(c); if (std::string(l.fits).compare(0, w.size(), w) == 0) claim(c, std::string(l.fits).substr(w.size() + 1)); }
	}
	if (!r.fits.empty()) return r;
	const std::vector<Shower> v = Showers(sp, o); if (v.empty()) return r;
	std::vector<Class> any, often, rare, never; for (const Shower& s : v) { any.push_back(s.cls); (s.often >= 0.3f * v[0].often ? often : rare).push_back(s.cls); }
	for (int c = 0; c < ClassCount; c++) if (Info((Class)c).species == sp && std::none_of(v.begin(), v.end(), [&](const Shower& s) { return s.cls == (Class)c; })) never.push_back((Class)c);
	const bool most = v.size() > 3 && never.size() <= 3 && (f.weight == Weight::Diagnostic || rare.empty());
	if (never.empty() && f.weight == Weight::Consistent) claim(Claim::Fits, Everything(sp));
	else if (most && !never.empty() && f.weight == Weight::Consistent) claim(Claim::Fits, Everything(sp) + std::string(" except ") + Join(never, "and"));
	else if (most && !never.empty()) claim(Claim::Excludes, Join(never, "and"));
	else if (f.weight == Weight::Diagnostic) claim(Claim::Proves, Join(any, "or"));
	else claim(f.weight == Weight::Indicative ? Claim::Points : Claim::Fits, Join(often, "or") + (rare.empty() ? std::string() : "; now and then " + Join(rare, "or")));
	return r;
}
}
