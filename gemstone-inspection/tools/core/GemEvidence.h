// What a gemologist can observe, how much it is worth, and who says so.
// This is the only place where evidence is defined. Reference tags (S7, R12 ...) are the source lists at the
// end of Docs/research/diamonds.md (S..), rubies.md (R.. here is S.. there), emeralds.md (E..) and sapphires.md (B..).
#pragma once
#include "GemTypes.h"
#include <initializer_list>
#include <utility>

namespace Gem
{
enum class Species { Diamond = 0, Ruby, Emerald, Sapphire, Count };
const int SpeciesCount = (int)Species::Count;
// one: in a sentence. many: a heading. tag: the letter of its sources, as in S7 or E12.
struct SpeciesInfo { const char* key; const char* one; const char* many; const char* tag; };
inline const SpeciesInfo& Info(Species s)
{
	static const SpeciesInfo t[SpeciesCount] = { { "diamond", "a diamond", "Diamonds", "S" }, { "ruby", "a ruby", "Rubies", "R" }, { "emerald", "an emerald", "Emeralds", "E" }, { "sapphire", "a sapphire", "Sapphires", "B" } };
	return t[(int)s];
}

enum class Class
{
	DiaNatural = 0, DiaEarlyHPHT, DiaHPHT, DiaCVD, Moissanite, CubicZirconia,
	RubyNatural, RubyHeated, RubyGlassFilled, RubyFlameFusion, RubyFlux, RubyLaser, Spinel, RedGlass,
	EmNatural, EmFilled, EmHydrothermal, EmFlux, EmAssembled, GreenGlass,
	SapNatural, SapHeated, SapDiffused, SapGlassFilled, SapFlameFusion, SapFlux, SapHydrothermal, BlueSpinel, BlueGlass,
	Count
};
const int ClassCount = (int)Class::Count;

struct ClassInfo { const char* key; const char* name; const char* shortName; Species species; float prior; };
inline const ClassInfo& Info(Class c)
{
	static const ClassInfo t[ClassCount] = {
		{ "dia_natural", "Natural diamond", "Natural", Species::Diamond, 1 },
		{ "dia_early", "Early lab-grown diamond (HPHT, 1970s-1990s)", "Early lab-grown", Species::Diamond, 1 },
		{ "dia_hpht", "Modern lab-grown diamond (HPHT)", "Modern HPHT", Species::Diamond, 1 },
		{ "dia_cvd", "Modern lab-grown diamond (CVD)", "Modern CVD", Species::Diamond, 1 },
		{ "moissanite", "Synthetic moissanite", "Moissanite", Species::Diamond, 1 },
		{ "cz", "Cubic zirconia", "Cubic zirconia", Species::Diamond, 1 },
		{ "ruby_natural", "Natural ruby, no indications of heating", "Natural", Species::Ruby, 1 },
		{ "ruby_heated", "Natural ruby, heated", "Heated", Species::Ruby, 1 },
		{ "ruby_glass", "Natural ruby, lead-glass filled", "Glass-filled", Species::Ruby, 1 },
		{ "ruby_flame", "Synthetic ruby, flame fusion", "Flame fusion", Species::Ruby, 1 },
		{ "ruby_flux", "Synthetic ruby, flux grown", "Flux grown", Species::Ruby, 1 },
		{ "ruby_laser", "Laser-sintered ruby (laboratory ceramic)", "Laser-sintered", Species::Ruby, 1 },
		{ "spinel", "Red spinel", "Spinel", Species::Ruby, 1 },
		{ "glass", "Red glass", "Glass", Species::Ruby, 1 },
		{ "em_natural", "Natural emerald, no filler seen", "Natural", Species::Emerald, 1 },
		{ "em_filled", "Emerald with filled cracks (oil or resin)", "Filled", Species::Emerald, 1 },
		{ "em_hydro", "Synthetic emerald, hydrothermal", "Hydrothermal", Species::Emerald, 1 },
		{ "em_flux", "Synthetic emerald, flux grown", "Flux grown", Species::Emerald, 1 },
		{ "em_assembled", "Assembled stone (beryl triplet)", "Assembled", Species::Emerald, 1 },
		{ "green_glass", "Green glass", "Glass", Species::Emerald, 1 },
		{ "sap_natural", "Natural sapphire, no indications of heating", "Natural", Species::Sapphire, 1 },
		{ "sap_heated", "Natural sapphire, heated", "Heated", Species::Sapphire, 1 },
		{ "sap_diffused", "Sapphire, diffusion-treated (titanium or beryllium)", "Diffusion-treated", Species::Sapphire, 1 },
		{ "sap_glass", "Sapphire filled with cobalt-coloured glass", "Glass-filled", Species::Sapphire, 1 },
		{ "sap_flame", "Synthetic sapphire, flame fusion", "Flame fusion", Species::Sapphire, 1 },
		{ "sap_flux", "Synthetic sapphire, flux grown", "Flux grown", Species::Sapphire, 1 },
		{ "sap_hydro", "Synthetic sapphire, hydrothermal", "Hydrothermal", Species::Sapphire, 1 },
		{ "blue_spinel", "Synthetic blue spinel", "Synthetic spinel", Species::Sapphire, 1 },
		{ "blue_glass", "Blue glass", "Glass", Species::Sapphire, 1 } };
	return t[(int)c];
}
inline bool IsBeryl(Class c) { return c >= Class::EmNatural && c <= Class::EmFlux; }
inline bool IsSapphire(Class c) { return c >= Class::SapNatural && c <= Class::SapHydrothermal; }      // corundum of any origin, not a lookalike
// what a sender would like it to be
inline Class Flattering(Species s) { static const Class c[SpeciesCount] = { Class::DiaNatural, Class::RubyNatural, Class::EmNatural, Class::SapNatural }; return c[(int)s]; }

enum class Tool { Microscope = 0, Immersion, Polariscope, UVLamp, Afterglow, ThermalProbe, Conductivity, Magnet, Balance, Refractometer, Dichroscope, Spectroscope, DeepUV, Analysis, Count };
const int ToolCount = (int)Tool::Count;
typedef uint32_t ToolSet;
inline ToolSet Bit(Tool t) { return 1u << (int)t; }
inline const char* Name(Tool t)
{
	static const char* n[ToolCount] = { "Microscope", "Immersion cell", "Polariscope", "UV lamps", "Afterglow", "Thermal probe", "Conductivity tester", "Magnet", "Hydrostatic balance", "Refractometer", "Dichroscope", "Spectroscope", "Deep-UV imager", "Laboratory analysis" };
	return n[(int)t];
}

enum class Weight { Consistent = 0, Indicative, Diagnostic };

enum class Kind { Pick = 0, Whole, Reading };   // point at it; see it across the stone; read it off an instrument

enum class Obs
{
	// inside a diamond
	ColouredCrystal = 0, ClearCrystal, SulphideRosette, GraphiteFlake, Feather, Pinpoints, TwinningWisp, YellowNeedles,
	MetalFlux, BlackSpecks, GrowthPlane, MoissaniteNeedles, RoundBubble,
	// inside a ruby
	SilkLong, SilkBroken, NaturalCrystal, HealedFracture, Snowball, DiscoidFracture, FilledFracture, FlatBubble,
	FluxVeil, FluxDrops, Platinum, OctahedraRows, PoreLayer,
	// across the whole stone
	GrowthSectors, OctahedralGraining, FacetDoubling, CurvedStriae, AngularZoning, GlassSwirls, GrainMosaic,
	// polariscope
	StrainMosaic, StrainTatami, StrainColumns, StrainNone, PolarBlinks, PolarDark, PolarSnake, PolarGrains,
	// UV lamps: long wave, then short wave, then afterglow
	LwInert, LwBlue, LwYellowGreen, LwOrange, LwRedStrong, LwRedWeak, LwCrackNet,
	SwInert, SwWeakerBlue, SwYellowGreen, SwCross, SwRed, SwChalky,
	GlowNone, GlowBrief, GlowLong,
	// probes and measurements
	ThermalDiamond, ThermalNot, ConductNone, ConductSome, MagnetNone, MagnetPull,
	SgDiamond, SgMoissanite, SgZirconia, SgCorundum, SgSpinel, SgPorous, SgGlass,
	RiOver, RiCorundum, RiSpinel, RiGlass, RiPatchy,
	DichroTwo, DichroOne, DichroPatchy,
	Line415, LineNone, LineRuby, LineSpinel,
	// deep-UV imager
	DeepOctahedral, DeepNetwork, DeepSectors, DeepStriations, DeepCurved, DeepAngular, DeepEven, DeepGrains,
	// written on the parcel paper: weight and colour grade
	ColourDF, ColourGM, ColourYellow, UnderHalf, OverHalf,
	// a check that found nothing
	NoFiller,
	// inside an emerald
	ThreePhase, GrowthTubes, MicaFlakes, PyriteCube, AmphiboleNeedles, NailHead, OilResidue, MetalCrumbs, JoinBubbles,
	// inside a sapphire
	CarbonicCavity, InkSpots, BlueCracks,
	// across the whole stone
	ChevronGrowth, SeedPlate, ColourSheet, ColourSkin,
	// readings for emerald and sapphire
	RiBeryl, RiBerylLow, RiSynSpinel, SgBeryl, SgBerylLow, DichroGreen, DichroBlue, DichroWeak, LineEmerald, LineDye, LineIron, LineCobalt,
	LwPatchy, SwCurved, DeepCracks,
	// laboratory analysis: infrared and trace elements
	LabNatural, LabHydrothermal, LabFlux, LabMelt, LabFiller, LabDiffused, LabOther,
	// colour on the parcel paper
	ColourBlue, ColourGold,
	// orange stones apart from yellow ones, and the pairs of colours that go with them
	ColourOrange, DichroOrange, DichroNickel,
	// laboratory analysis of diamond and ruby
	LabDiamond, LabHPHT, LabCVD, LabHeated, LabGrains,
	// an afterglow in two bands that fade at different speeds
	GlowShift,
	Count
};
const int ObsCount = (int)Obs::Count;
// written on the parcel paper for everyone, so never a thing to find
inline bool OnPaper(Obs o) { return (o >= Obs::ColourDF && o <= Obs::OverHalf) || o == Obs::ColourBlue || o == Obs::ColourGold || o == Obs::ColourOrange; }
// the readings under the two ultraviolet lamps
inline bool IsLongWave(Obs o) { return (o >= Obs::LwInert && o <= Obs::LwCrackNet) || o == Obs::LwPatchy; }
inline bool IsShortWave(Obs o) { return (o >= Obs::SwInert && o <= Obs::SwChalky) || o == Obs::SwCurved; }
inline bool IsStrain(Obs o) { return o >= Obs::StrainMosaic && o <= Obs::PolarGrains; }
inline bool IsDeep(Obs o) { return (o >= Obs::DeepOctahedral && o <= Obs::DeepGrains) || o == Obs::DeepCracks; }

// Lights that let you tell what a thing is (bits of 1<<Light), and the least magnification for it.
const int LD = 1, LB = 2, LF = 4, LW_ = 8, LO = 16, LAny = 31;

struct ObsInfo
{
	Obs id; const char* key; const char* name; Kind kind; Tool tool; Weight weight;
	int lights; float minMag;
	const char* look;     // what the player sees, for the handbook
	const char* meaning;  // what it is worth
	const char* source;
};

inline const ObsInfo& Info(Obs o)
{
	const Kind P = Kind::Pick, W = Kind::Whole, R = Kind::Reading;
	const Weight C = Weight::Consistent, I = Weight::Indicative, D = Weight::Diagnostic;
	const Tool M = Tool::Microscope;
	static const ObsInfo t[ObsCount] = {
	{ Obs::ColouredCrystal, "coloured_crystal", "Coloured mineral crystal", P, M, D, LD | LB | LW_, 20, "A transparent crystal with its own colour: purplish red or orange garnet, green diopside.", "Proves a natural diamond. Most natural stones do not have one.", "S17 S20 S21 S22" },
	{ Obs::ClearCrystal, "clear_crystal", "Colourless crystal", P, M, I, LD | LB | LW_, 20, "A low-relief, transparent crystal, sometimes with a faint tension crack.", "Points to natural. By eye alone the mineral is not certain.", "S7 S23" },
	{ Obs::SulphideRosette, "sulphide_rosette", "Dark grain in a flat black rosette", P, M, I, LD | LF | LO, 25, "One opaque grain in the middle of a flat, round black fracture. Brassy, not silvery.", "Points to natural. Easily taken for flux.", "S24 S25" },
	{ Obs::GraphiteFlake, "graphite_flake", "Flat black flake", P, M, C, LD | LB | LF | LO, 25, "A thin, platy black flake on a small cleavage.", "Settles little: carbon occurs in natural and CVD stones.", "S25" },
	{ Obs::Feather, "feather", "Feather (open fracture)", P, M, C, LD | LB | LF | LW_, 10, "A white, silky break that turns mirror-bright at some angles.", "Found in every kind of stone.", "S12 S16 S27 E3 E5" },
	{ Obs::Pinpoints, "pinpoints", "Pinpoints or cloud", P, M, C, LD | LF, 25, "Tiny white specks, or a hazy patch of them.", "Found in every kind of diamond. In sapphire a natural haze looks like this, and so do the dust clouds of hydrothermal emerald and flux sapphire.", "S9 S14 S27 B1 B6 B24 E24 E28" },
	{ Obs::TwinningWisp, "twinning_wisp", "Twinning wisp", P, M, I, LD | LF, 20, "A curved ribbon of pinpoints and small crystals along a twin plane.", "Strong sign of natural; never seen in GIA's CVD review.", "S14 S16 S27" },
	{ Obs::YellowNeedles, "ib_needles", "Array of short needles", P, M, I, LD | LF, 30, "Groups of short, fine needles in a strongly yellow stone.", "Characteristic of natural type Ib.", "S16b" },
	{ Obs::MetalFlux, "metal_flux", "Metallic flux", P, M, I, LD | LF | LO, 20, "A rod, plate or rounded blob: black against the light, grey and shiny by reflected light.", "Strong sign of HPHT growth, and close to proof with a magnet response. A few large natural stones hold similar metal.", "S1-S12 S24" },
	{ Obs::BlackSpecks, "black_specks", "Small black specks, not metallic", P, M, C, LD | LB | LF | LO, 35, "Irregular opaque specks under 0.05 mm with no metallic shine.", "Commonest inclusion in CVD, but natural stones have similar ones.", "S14 S33" },
	{ Obs::GrowthPlane, "growth_plane", "Pinpoints in one flat plane", P, M, I, LD | LF, 25, "Specks or a grey film lying in a single flat sheet, nearly parallel to the table.", "Suggests CVD. Not proof.", "S32 S35 S36" },
	{ Obs::MoissaniteNeedles, "parallel_needles", "Parallel white needles", P, M, I, LD | LF, 20, "Fine white needles, nearly parallel, running from table to culet.", "In almost all of the moissanite studied in 1997.", "S18" },
	{ Obs::RoundBubble, "round_bubble", "Round gas bubble", P, M, I, LD | LB | LW_, 20, "A sphere with a bright centre and a dark rim, loose in clear material.", "Melt-grown or glass. Conclusive when bubbles follow curved layers.", "R38 S19 E16 B27 B34 B38 B41 B43" },
	{ Obs::SilkLong, "silk_long", "Long rutile silk", P, M, I, LF, 20, "Fine flat needles in three directions at 60 degrees, flashing under a fibre light.", "Points to natural, not heated to high temperature. It survives to about 1100 C, so it does not rule out gentle heating.", "R19 R23 B1 B7 B8 B9 B10" },
	{ Obs::SilkBroken, "silk_broken", "Broken, dotted silk", P, M, I, LF | LD, 25, "Rows of dots and dashes where needles used to be.", "Strong sign of high-temperature heating.", "R19 R23 R29 B7 B8" },
	{ Obs::NaturalCrystal, "natural_crystal", "Mineral crystal with sharp outline", P, M, I, LD | LB | LF | LW_, 20, "Colourless or coloured crystal, unaltered, with clean faces.", "Points to natural. In lab-grown emerald, colourless prisms of phenakite look much the same.", "R10 R24 E2 E5 E6 E24 E31 E46 B1 B5 B6" },
	{ Obs::HealedFracture, "healed_fracture", "Healed fracture (fingerprint)", P, M, C, LD | LF, 15, "A curved sheet of fine tubes and droplets.", "Consistent only: natural, flux-healed, flux-grown, hydrothermal and treated flame-fusion stones can all show one.", "R10 R16 R38 E3 E5 E17 E24 E25 B1 B6 B25 B28 B32" },
	{ Obs::Snowball, "snowball", "Frosted, rounded crystal", P, M, I, LD | LF, 20, "A crystal gone white and rounded, like a snowball.", "Strong sign of heating.", "R30 B8 B9 B17" },
	{ Obs::DiscoidFracture, "discoid", "Disc fracture around a crystal", P, M, I, LD | LF, 15, "A mirror-like disc round an altered crystal.", "Strong sign of heating. Heated spinel shows it too, and unheated sapphires from Yogo Gulch have natural ones.", "R11 R30 B3 B8 B9" },
	{ Obs::FilledFracture, "filled_fracture", "Low-relief fracture with colour flash", P, M, I, LD | LB, 10, "A large crack that is oddly faint, flashing blue in brightfield or orange in darkfield as the stone is rocked.", "Strong sign of a filler: glass in ruby, resin in emerald. Oil gives no flash, so its absence means nothing.", "R33 R34 E11 E12" },
	{ Obs::FlatBubble, "flat_bubble", "Flattened bubble inside a crack", P, M, D, LD | LB, 20, "Flat, rounded voids lying in the plane of a fracture.", "Proves a filler, though not which one. In all 50 rubies of the 2006 study. Filled glass can copy it.", "R33 E11 E12 E16 B21" },
	{ Obs::FluxVeil, "flux_veil", "Coarse, twisted white veil", P, M, I, LD | LF, 15, "Wispy, net-like sheets, whiter and coarser than a fingerprint.", "Flux: grown in it, or healed with it. Look for natural growth to tell which.", "R25 R30 E31 E32 E41 E45 B24 B30 B39" },
	{ Obs::FluxDrops, "flux_drops", "Solid flux drops", P, M, D, LD | LF, 20, "High-relief drips, orange to white, with a crackled surface.", "Proves flux growth.", "R25 E31 E42 E45 B24 B39" },
	{ Obs::Platinum, "platinum", "Metallic hexagon or triangle", P, M, D, LF | LO | LD, 20, "A thin opaque plate, black against the light, mirror-bright at one angle.", "Platinum from the crucible. None in 160 Ramaura stones, so its absence means nothing.", "R16 R25 E31 E42 B24 B40" },
	{ Obs::OctahedraRows, "octahedra_rows", "Rows of tiny octahedra", P, M, I, LD | LF, 25, "Lines of minute eight-sided crystals.", "Typical of spinel.", "R11 R12" },
	{ Obs::PoreLayer, "pore_layer", "Parallel sheets of pores", P, M, D, LD | LB | LF | LW_, 15, "Flat layers a few tenths of a millimetre apart, lined with tiny pores and cracks.", "Made layer by layer from powder.", "R1" },
	{ Obs::GrowthSectors, "growth_sectors", "Geometric growth sectors", W, M, D, LB | LW_, 10, "A pale square with a thin dark outline in the middle of the table, and pale arms running out from its corners. Use the immersion cell, diffused light, and look straight down.", "Proves HPHT growth. Seen in coloured stones; near-colourless ones seldom show it.", "S2 S3 S7 S9" },
	{ Obs::OctahedralGraining, "octahedral_graining", "Straight octahedral graining", W, M, D, LB | LW_, 10, "Nested straight lines, sometimes brown, following octahedral planes.", "Proves natural growth in the 1995 separation chart.", "S7 S16 S29" },
	{ Obs::FacetDoubling, "facet_doubling", "Doubled facet edges", W, M, D, LD | LB | LW_, 20, "Back facet edges appear twice. Hidden straight through the table: tilt the stone.", "Diamond cannot do this. Moissanite does.", "S18" },
	{ Obs::CurvedStriae, "curved_striae", "Curved striae", W, M, D, LB | LW_, 10, "Arcs that cross facets without bending at an angle: fine as record grooves in ruby, broad and soft-edged in sapphire.", "Proves melt growth. Not seeing them proves nothing.", "R16 R37 B31 B33 B38 B41" },
	{ Obs::AngularZoning, "angular_zoning", "Straight, angular zoning", W, M, C, LB | LW_, 10, "Straight colour bands that meet at angles.", "Consistent only: flux-grown stones have it too.", "R16 R25 E2 E3 E4 E25 B1 B2 B6 B24 B39" },
	{ Obs::GlassSwirls, "glass_swirls", "Flow swirls", W, M, I, LB | LW_, 10, "Syrupy, irregular swirls.", "Points to glass.", "B41; not confirmed for red glass" },
	{ Obs::GrainMosaic, "grain_mosaic", "Hazy mosaic of grains", W, M, I, LB | LW_ | LD, 15, "A cloudy, patchy body made of small grains, never quite clear.", "A sintered solid, not one crystal.", "R1" },
	{ Obs::StrainMosaic, "strain_mosaic", "Mottled, uneven strain", R, Tool::Polariscope, I, 0, 0, "Patchy strain colours, strongest round inclusions.", "Usual in natural diamond.", "S7 S29" },
	{ Obs::StrainTatami, "strain_tatami", "Cross-hatched strain", R, Tool::Polariscope, C, 0, 0, "Two crossing sets of fine strain bands, like woven matting.", "Natural type IIa diamond, and heat-treated CVD: it proves neither. In a blue stone, synthetic spinel.", "S16b S33 S36 B44" },
	{ Obs::StrainColumns, "strain_columns", "Columnar or banded strain", R, Tool::Polariscope, I, 0, 0, "Streaks or weak bands along one direction.", "Argues against HPHT. It suggests CVD but does not prove it.", "S14 S32 S33" },
	{ Obs::StrainNone, "strain_none", "Almost no strain", R, Tool::Polariscope, I, 0, 0, "Nearly black, with a faint glow, grey or in the stone's own colour, that comes and goes as the stone turns.", "Strong sign of HPHT, though a natural stone was once misjudged this way.", "S10 S11 S12 S26" },
	{ Obs::PolarBlinks, "polar_blinks", "Blinks light and dark", R, Tool::Polariscope, D, 0, 0, "Four times light and dark in a full turn.", "Doubly refractive.", "S18 R9 E25 B6" },
	{ Obs::PolarDark, "polar_dark", "Stays dark", R, Tool::Polariscope, I, 0, 0, "Black in every position. Nothing lights up as the stone turns.", "Singly refractive.", "R11 R12" },
	{ Obs::PolarSnake, "polar_snake", "Wavy, snake-like bands", R, Tool::Polariscope, I, 0, 0, "Dark bands that writhe as the stone turns.", "Anomalous strain in a singly refractive material such as glass.", "R14 R15 (garnet) B41 (glass)" },
	{ Obs::PolarGrains, "polar_grains", "Grain mosaic, never all dark", R, Tool::Polariscope, I, 0, 0, "Small patches that go dark one after another, never together.", "Many crystals, not one. Inferred from the published structure.", "R1 (inference)" },
	{ Obs::LwInert, "lw_inert", "Long wave: no glow", R, Tool::UVLamp, C, 0, 0, "No glow.", "Normal for many stones of every origin.", "S12 S16 E3 E24 E28 B6 B25" },
	{ Obs::LwBlue, "lw_blue", "Long wave: bright blue", R, Tool::UVLamp, I, 0, 0, "A bright, even blue that fills the stone, much stronger than under short wave.", "About a third of natural D-N diamonds; not usual in lab-grown ones.", "S12 S14" },
	{ Obs::LwYellowGreen, "lw_yellow_green", "Long wave: dim yellow to green", R, Tool::UVLamp, C, 0, 0, "A dim yellowish or greenish glow. The facets are only just picked out.", "Several kinds of stone.", "S5 S19 S33 E7" },
	{ Obs::LwOrange, "lw_orange", "Long wave: dim orange", R, Tool::UVLamp, C, 0, 0, "A dim orange, like an ember.", "Some as-grown CVD, some moissanite, some early HPHT. Many natural sapphires glow apricot, heated or not, and so does glass filler.", "S4 S14 S18 S32 B9 B14 B21" },
	{ Obs::LwRedStrong, "lw_red_strong", "Long wave: bright red", R, Tool::UVLamp, C, 0, 0, "The whole stone lights up red, like a hot coal.", "In ruby: low iron, so marble-type natural stones and most synthetics. In emerald: many lab-grown stones and some Colombian ones. In a blue stone: synthetic spinel.", "R16 R17 E24 E25 E32 B44" },
	{ Obs::LwRedWeak, "lw_red_weak", "Long wave: dim red", R, Tool::UVLamp, I, 0, 0, "A dull, dark red, hardly more than the dark around it. Iron damps the glow.", "Typical of iron-rich natural rubies. In emerald and sapphire it settles nothing.", "R16 E25 E31 B3 B25" },
	{ Obs::LwCrackNet, "lw_crack_net", "Long wave: chalky lines in cracks", R, Tool::UVLamp, I, 0, 0, "A pale network over the body of the stone.", "A filler in the cracks.", "R18 E11 E12" },
	{ Obs::SwInert, "sw_inert", "Short wave: no glow", R, Tool::UVLamp, C, 0, 0, "No glow.", "Common in many stones, some lab-grown ones included.", "S1 S3 S10 E28 E31 B6 B10 B35" },
	{ Obs::SwWeakerBlue, "sw_weaker", "Short wave: dim blue, weaker than long wave", R, Tool::UVLamp, I, 0, 0, "The same blue, but only just there.", "The usual order in natural diamond.", "S7 S8" },
	{ Obs::SwYellowGreen, "sw_stronger", "Short wave: bright yellow-green, stronger than long wave", R, Tool::UVLamp, I, 0, 0, "A bright yellow to green where long wave showed little or nothing.", "Strong sign of a lab-grown diamond, usually HPHT.", "S7 S8 S11 S12" },
	{ Obs::SwCross, "sw_cross", "Short wave: glowing cross or square", R, Tool::UVLamp, D, 0, 0, "A geometric pattern with dark arms.", "Proves HPHT growth.", "S1 S3 S4 S7" },
	{ Obs::SwRed, "sw_red", "Short wave: dim red", R, Tool::UVLamp, C, 0, 0, "A dull red, weaker than under long wave or the same.", "Not useful for origin.", "R16 R38 E25 E32 B25" },
	{ Obs::SwChalky, "sw_chalky", "Short wave: chalky, zoned glow", R, Tool::UVLamp, I, 0, 0, "Chalky blue-white patches that seem to float over the body colour.", "High-temperature heating, or a synthetic. A few unheated sapphires do it too.", "R17 R19 R25 B9 B10 B14 B15 B24 B44" },
	{ Obs::GlowNone, "glow_none", "No glow at all", R, Tool::Afterglow, C, 0, 0, "The stone is black the moment the lamp goes off.", "Normal for natural stones. Not proof: some HPHT stones have none.", "S15 S31" },
	{ Obs::GlowBrief, "glow_brief", "Short afterglow, a few seconds at most", R, Tool::Afterglow, C, 0, 0, "A blue glimpse, then gone.", "Now and then in CVD, and in a few natural stones.", "S14 S16b S38 S42" },
	{ Obs::GlowLong, "glow_long", "Long afterglow, one colour to the end", R, Tool::Afterglow, I, 0, 0, "Greenish blue or yellowish green, fading over many seconds and never turning another colour. Watch for half a minute to be sure.", "Strong sign of HPHT.", "S10 S11 S31" },
	{ Obs::ThermalDiamond, "thermal_diamond", "Thermal probe: diamond", R, Tool::ThermalProbe, C, 0, 0, "The needle jumps to diamond.", "Moissanite reads the same, and so does every lab-grown diamond.", "S3 S18" },
	{ Obs::ThermalNot, "thermal_not", "Thermal probe: not diamond", R, Tool::ThermalProbe, D, 0, 0, "The needle barely moves.", "Not a diamond.", "S18" },
	{ Obs::ConductNone, "conduct_none", "No electrical conduction", R, Tool::Conductivity, C, 0, 0, "No reading.", "Most diamonds, and about half of the moissanite tested.", "S18" },
	{ Obs::ConductSome, "conduct_some", "Conducts electricity", R, Tool::Conductivity, I, 0, 0, "A clear reading.", "Moissanite, or a diamond with boron. Many colourless HPHT stones have a trace.", "S8 S15 S18" },
	{ Obs::MagnetNone, "magnet_none", "No pull to the magnet", R, Tool::Magnet, C, 0, 0, "The hanging stone ignores the magnet.", "Proves nothing: 58% of one maker's HPHT stones did the same.", "S10" },
	{ Obs::MagnetPull, "magnet_pull", "Pulled by the magnet", R, Tool::Magnet, I, 0, 0, "The hanging stone swings to the magnet.", "With visible metallic flux, close to proof of HPHT. Rare large natural stones also respond.", "S1 S10 S11 S24" },
	{ Obs::SgDiamond, "sg_diamond", "Specific gravity about 3.52", R, Tool::Balance, I, 0, 0, "About 3.52.", "Diamond, of any origin.", "S1 S3 S18" },
	{ Obs::SgMoissanite, "sg_moissanite", "Specific gravity about 3.22", R, Tool::Balance, D, 0, 0, "About 3.22.", "Moissanite.", "S18" },
	{ Obs::SgZirconia, "sg_zirconia", "Specific gravity 5.6 to 6.0", R, Tool::Balance, D, 0, 0, "Very heavy for its size.", "Cubic zirconia.", "S18 S19" },
	{ Obs::SgCorundum, "sg_corundum", "Specific gravity about 4.00", R, Tool::Balance, C, 0, 0, "About 4.00.", "Corundum, natural or synthetic.", "R9 B3 B4 B24 B25" },
	{ Obs::SgSpinel, "sg_spinel", "Specific gravity about 3.60 to 3.64", R, Tool::Balance, I, 0, 0, "About 3.60, a little more for synthetic spinel.", "Spinel.", "R11 R12 R13 B44" },
	{ Obs::SgPorous, "sg_porous", "Specific gravity below 3.9, uneven", R, Tool::Balance, I, 0, 0, "Low for corundum, and it creeps up as water soaks in.", "Porous material. Inferred from the published pores.", "R1 (inference)" },
	{ Obs::SgGlass, "sg_glass", "Specific gravity of no gem expected here", R, Tool::Balance, I, 0, 0, "Well away from what the stone should weigh.", "Not what it is sold as.", "B41; not confirmed for red or green glass" },
	{ Obs::RiOver, "ri_over", "Refractometer: over the limit", R, Tool::Refractometer, C, 0, 0, "No edge on the scale.", "Diamond, moissanite and cubic zirconia all do this.", "S18 (indices)" },
	{ Obs::RiCorundum, "ri_corundum", "Refractometer: two edges, 1.762 and 1.770", R, Tool::Refractometer, C, 0, 0, "Two shadow edges, 0.008 apart at most.", "Corundum, natural or synthetic, treated or not.", "R9 B3 B16 B17 B24 B25" },
	{ Obs::RiSpinel, "ri_spinel", "Refractometer: one edge, 1.718", R, Tool::Refractometer, D, 0, 0, "One edge that stays one as the stone turns.", "Spinel.", "R11 R12 R13" },
	{ Obs::RiGlass, "ri_glass", "Refractometer: one edge, not a gem's value", R, Tool::Refractometer, I, 0, 0, "One edge that stays one as the stone turns, at a value that is not the gem's.", "Glass.", "E16; not confirmed for red or blue glass" },
	{ Obs::RiPatchy, "ri_patchy", "Refractometer: one blurred edge near 1.76", R, Tool::Refractometer, I, 0, 0, "A smeared edge that will not split in two.", "Many tiny crystals instead of one. Inferred.", "R1 (inference)" },
	{ Obs::DichroTwo, "dichro_two", "Two colours: purplish and orangy red", R, Tool::Dichroscope, C, 0, 0, "The two windows differ.", "Doubly refractive ruby, natural or synthetic.", "R9 R10" },
	{ Obs::DichroOne, "dichro_one", "One colour, the same in both windows", R, Tool::Dichroscope, I, 0, 0, "Both windows are clean, even and exactly alike, however you turn it.", "Glass, spinel, or colour that does not belong to the crystal.", "R11 R12 B21 B44" },
	{ Obs::DichroPatchy, "dichro_patchy", "Speckled windows, no clear pair", R, Tool::Dichroscope, I, 0, 0, "Both windows are mottled with small grains of different colour, and the grains change over one by one as you turn.", "Grains pointing every way. Inferred.", "R1 (inference)" },
	{ Obs::Line415, "line_415", "Spectroscope: line at 415 nm", R, Tool::Spectroscope, D, 0, 0, "A sharp line at the violet end.", "Natural type Ia diamond. One rare hybrid, CVD grown on a natural stone, is the exception.", "S7 S15 S16b S30" },
	{ Obs::LineNone, "line_none", "Spectroscope: no line", R, Tool::Spectroscope, C, 0, 0, "Nothing distinct.", "Type II diamonds of any origin, and lookalikes. Flame-fusion blue sapphire has no line, but many heated natural ones have none either.", "S14 S16b B8 B24" },
	{ Obs::LineRuby, "line_ruby", "Spectroscope: ruby lines", R, Tool::Spectroscope, C, 0, 0, "Two sharp lines in the blue, near 468 and 476 nm.", "Ruby, natural or synthetic.", "R11" },
	{ Obs::LineSpinel, "line_spinel", "Spectroscope: broad band, no 476 line", R, Tool::Spectroscope, I, 0, 0, "A broad band in the blue and no sharp pair.", "Spinel, or not corundum.", "R11" },
	{ Obs::DeepOctahedral, "deep_octahedral", "Deep UV: blue, nested octahedral layers", R, Tool::DeepUV, D, 0, 0, "Concentric layers with corners.", "Natural growth.", "S16b S30" },
	{ Obs::DeepNetwork, "deep_network", "Deep UV: blue web of dislocations", R, Tool::DeepUV, D, 0, 0, "A web-like net of fine lines.", "Natural type II.", "S16b S30" },
	{ Obs::DeepSectors, "deep_sectors", "Deep UV: cross or square sectors", R, Tool::DeepUV, D, 0, 0, "Flat blocks of glow meeting at straight edges, then a long afterglow.", "HPHT growth.", "S30" },
	{ Obs::DeepStriations, "deep_striations", "Deep UV: fine parallel striations", R, Tool::DeepUV, D, 0, 0, "Parallel lines and flat bands, clearest through the pavilion. Their colour varies: greenish blue, blue or green in stones heated after growth, orange to red in stones left as grown.", "CVD growth.", "S14 S33 S34" },
	{ Obs::DeepCurved, "deep_curved", "Deep UV: curved layers", R, Tool::DeepUV, D, 0, 0, "Even, curved bands.", "Melt growth.", "R6 R16 B31 B35" },
	{ Obs::DeepAngular, "deep_angular", "Deep UV: straight, angular zones", R, Tool::DeepUV, C, 0, 0, "Straight zones meeting at angles.", "Natural or flux grown.", "R16 R17 B9 B39" },
	{ Obs::DeepEven, "deep_even", "Deep UV: even, no pattern", R, Tool::DeepUV, C, 0, 0, "No growth structure.", "Uninformative.", "B36 E48" },
	{ Obs::DeepGrains, "deep_grains", "Deep UV: glowing grains and dark pores", R, Tool::DeepUV, I, 0, 0, "A granular glow broken by dark points.", "A sintered body. Inferred from the published structure.", "R1 (inference)" },
	{ Obs::ColourDF, "colour_df", "Colour D to F", R, M, C, 0, 0, "Colourless.", "Today's lab-grown stones are mostly this colour; so are plenty of natural ones.", "S11 S15" },
	{ Obs::ColourGM, "colour_gm", "Colour G to M", R, M, C, 0, 0, "Near-colourless to faintly yellow.", "Commonest natural range; also the earliest colourless lab-grown stones.", "S1 S14" },
	{ Obs::ColourYellow, "colour_yellow", "Yellow", R, M, C, 0, 0, "Clearly yellow.", "Most early lab-grown diamonds were yellow. So are some natural ones.", "S2 S3 S5 S16b" },
	{ Obs::UnderHalf, "under_half", "Under half a carat", R, M, C, 0, 0, "Small.", "Early lab-grown diamonds were small.", "S1 S2 S5" },
	{ Obs::OverHalf, "over_half", "Half a carat or more", R, M, C, 0, 0, "Medium or large.", "Rare for lab-grown stones made before the 2000s.", "S1 S2 S5 S11 S15" },
	{ Obs::NoFiller, "no_filler", "Checked: no filler in the fractures", W, M, C, LO, 15, "Under overhead light the surface is even: no duller lines or patches where cracks come out.", "Removes one treatment. Says nothing about origin, and oil in a small crack is easily missed.", "R32 R33 E11 E12 B21" },
	{ Obs::ThreePhase, "three_phase", "Jagged cavity: liquid, crystal and bubble", P, M, I, LD | LB | LW_, 20, "A flat, spiky hollow holding liquid, a small square crystal and a gas bubble.", "Points to natural. Famous from Colombia, but other countries have them.", "E1 E2 E3 E4" },
	{ Obs::GrowthTubes, "growth_tubes", "Parallel growth tubes", P, M, C, LD | LF, 20, "Fine straight hollow lines, all in one direction.", "Consistent only: natural beryl has them, and so do the natural pieces of a glued stone.", "E1 E3 E4 E6 E17" },
	{ Obs::MicaFlakes, "mica", "Brown mica flakes", P, M, I, LD | LB | LF, 20, "Thin brown, see-through plates with rounded or six-sided outlines.", "Points to natural, from mica-rich rock.", "E2 E3 E4 E6 E7" },
	{ Obs::PyriteCube, "pyrite", "Brassy pyrite crystal", P, M, I, LD | LF | LO, 20, "A small metallic crystal, brass yellow, with straight edges.", "Points to natural. Common in Colombian stones.", "E2 E5" },
	{ Obs::AmphiboleNeedles, "amphibole", "Long needles lying every way", P, M, I, LD | LF, 20, "Pale, long, thin needles or rods crossing at odd angles.", "Points to natural: amphibole from the rock around the crystal.", "E3 E4 E7 E10" },
	{ Obs::NailHead, "nail_head", "Nail-head spicules", P, M, I, LD | LF, 25, "Thin cones, all pointing one way, each growing from a tiny crystal like a nail from its head.", "Suggests hydrothermal growth. Not proof: natural and flux-grown emeralds have been found with them.", "E24 E26 E10 E36 E37 E45" },
	{ Obs::OilResidue, "oil_residue", "Faint crack with pale residue", P, M, I, LD | LB, 15, "A crack so faint it is easy to miss, with thin whitish branches where the filler has dried out.", "Sign of a filler. The bench can say filled; naming oil or resin takes a laboratory.", "E11 E12 E13 E15" },
	{ Obs::MetalCrumbs, "metal_crumbs", "Cluster of tiny metal flakes", P, M, D, LF | LO | LD, 25, "A patch of tiny opaque grains: gold or copper coloured under a fibre light, black against the light.", "Metal from the pressure vessel: hydrothermal growth. Gold in emerald, copper in sapphire.", "E24 B25 B26" },
	{ Obs::JoinBubbles, "join_bubbles", "Bubbles all in one flat plane", P, M, D, LD | LB | LW_, 15, "Flattened bubbles in the glue, on a single plane that cuts the whole stone in two.", "Proves a glued stone. One triplet had none, so their absence proves nothing.", "E17 E19 E20 E21" },
	{ Obs::CarbonicCavity, "carbonic_cavity", "Sharp hollow crystal with a bubble", P, M, D, LD | LB | LW_, 25, "A clear cavity with crystal faces and a round bubble, no crack around it.", "Proves a natural stone that was never heated: a cavity like this burst at 270 C.", "B1 B8" },
	{ Obs::InkSpots, "ink_spots", "Soft blue spots round old grains", P, M, I, LB | LW_, 20, "Fuzzy blue clouds, each round the remains of a dark grain or needle.", "Strong sign of high-temperature heating: titanium spread out from rutile. In a yellow stone it also raises the question of beryllium.", "B4 B11 B13 B17" },
	{ Obs::BlueCracks, "blue_cracks", "Blue colour only in the cracks", P, M, D, LD | LB | LW_, 10, "A pale stone crossed by a net of blue sheets that flash as it turns.", "Proves cobalt-coloured glass in the fractures.", "B21" },
	{ Obs::ChevronGrowth, "chevron", "Zigzag, step-like growth", W, M, D, LB | LW_, 10, "Colour bands that step up and down like stacked roof tiles, all through the stone.", "Proves hydrothermal growth when clearly seen. Not every hydrothermal stone shows it, and the stone has to lie the right way.", "E26 E29 E43 B25 B26" },
	{ Obs::SeedPlate, "seed_plate", "Colourless seed plate", W, M, D, LB | LW_, 10, "A straight, pale slab right through the stone, with colour on both sides.", "Proves hydrothermal growth on a seed. It is usually cut away.", "E24 E25 E26 E29 B25 B26" },
	{ Obs::ColourSheet, "colour_sheet", "Colour in one flat layer", W, M, D, LB | LW_, 10, "Seen from the side, two colourless halves with a thin green sheet between them.", "Proves an assembled stone. Natural inclusions in the halves prove nothing about the whole.", "E17 E18 E19 E21 E23" },
	{ Obs::ColourSkin, "colour_skin", "Colour gathered along the facet edges", W, M, D, LB | LW_, 10, "In the immersion cell the stone turns pale and its girdle and facet edges stand out in colour, like a drawing.", "Proves diffusion: the colour follows the cut, not the crystal. Every faceted stone in the 1990 study showed this, uneven facets, or both. Fewer than one in ten yellow beryllium-treated stones show it.", "B16 B17 B34" },
	{ Obs::RiBeryl, "ri_beryl", "Refractometer: two edges between 1.565 and 1.590", R, Tool::Refractometer, C, 0, 0, "Two shadow edges, both inside this range, 0.005 to 0.008 apart at most.", "Beryl. Russian hydrothermal emerald reads the same as natural.", "E3 E6 E7 E25 E28 E29" },
	{ Obs::RiBerylLow, "ri_beryl_low", "Refractometer: two edges between 1.555 and 1.565", R, Tool::Refractometer, I, 0, 0, "Two shadow edges, both inside this range: low for emerald, and only 0.003 to 0.004 apart at most.", "Strong sign of flux growth.", "E31 E32 E42 E44" },
	{ Obs::RiSynSpinel, "ri_syn_spinel", "Refractometer: one edge, 1.728", R, Tool::Refractometer, D, 0, 0, "One edge that stays one as the stone turns.", "Synthetic spinel, which is made by flame fusion.", "B42 B43 B44" },
	{ Obs::SgBeryl, "sg_beryl", "Specific gravity 2.67-2.78", R, Tool::Balance, C, 0, 0, "About 2.70.", "Beryl, natural or hydrothermal. A glued beryl stone weighs the same.", "E3 E7 E17 E24 E25 E28" },
	{ Obs::SgBerylLow, "sg_beryl_low", "Specific gravity about 2.65", R, Tool::Balance, I, 0, 0, "About 2.65, a touch lighter than natural emerald.", "Sign of flux growth: no water in the crystal.", "E31 E32 E33 E44" },
	{ Obs::DichroGreen, "dichro_green", "Two colours: bluish and yellowish green", R, Tool::Dichroscope, C, 0, 0, "The two windows differ.", "Emerald, natural or synthetic.", "E3 E6 E7 E24 E25 E28" },
	{ Obs::DichroBlue, "dichro_blue", "Two colours: violetish and greenish blue", R, Tool::Dichroscope, C, 0, 0, "The two windows differ.", "Blue sapphire, natural or synthetic.", "B6 B24 B26" },
	{ Obs::DichroWeak, "dichro_weak", "Weak: yellow and pale yellow", R, Tool::Dichroscope, C, 0, 0, "The two windows are nearly alike: one a full yellow, the other a little paler.", "Yellow sapphire of any origin.", "B47 B48" },
	{ Obs::LineEmerald, "line_emerald", "Spectroscope: chromium lines in the red", R, Tool::Spectroscope, C, 0, 0, "Fine lines at the red end, a close pair near 680 and 683 nm.", "Coloured by chromium: natural and lab-grown emerald alike.", "E1 E3 E24 E31 E32" },
	{ Obs::LineDye, "line_dye", "Spectroscope: smudgy band in the red", R, Tool::Spectroscope, I, 0, 0, "A blurred dark band where emerald has sharp lines.", "The green is a dye or a glue, not chromium.", "E17 E22" },
	{ Obs::LineIron, "line_iron", "Spectroscope: iron line at 450 nm", R, Tool::Spectroscope, C, 0, 0, "A dark line in the blue, broad in iron-rich stones.", "Usual in natural sapphire. Not proof: flux-grown stones can show it, and heated natural ones can lack it.", "B2 B6 B8 B24 B40 B46" },
	{ Obs::LineCobalt, "line_cobalt", "Spectroscope: three broad cobalt bands", R, Tool::Spectroscope, I, 0, 0, "Dark bands in the green, yellow and orange, near 545, 590 and 630 nm.", "Cobalt: synthetic spinel, or cobalt glass in a filled sapphire.", "B21 B43" },
	{ Obs::LwPatchy, "lw_patchy", "Long wave: patchy, chalky yellow", R, Tool::UVLamp, I, 0, 0, "Greenish yellow patches with angular edges beside zones that stay dark.", "A good indication of flux-grown sapphire, not a conclusion.", "B24" },
	{ Obs::SwCurved, "sw_curved", "Short wave: chalky glow in curved stripes", R, Tool::UVLamp, D, 0, 0, "Milky blue stripes that bend.", "Proves melt growth. The curve matters: heated natural stones glow in straight, angled zones.", "B27 B31 B34 B41" },
	{ Obs::DeepCracks, "deep_cracks", "Deep UV: bright web of cracks", R, Tool::DeepUV, D, 0, 0, "Chalky blue lines like a spider web, over a stone that glows less or in another colour.", "Something fills the fractures.", "B21 E47 E48 E49" },
	{ Obs::LabNatural, "lab_natural", "Analysis: natural chemistry, nothing added", R, Tool::Analysis, D, 0, 0, "Water bands and trace elements as in stones from the ground.", "Natural, by several measurements together: no single element proves it. It does not tell a heated sapphire from an unheated one.", "R31 R43 E26 E34 E38 B12 B27 B30" },
	{ Obs::LabHydrothermal, "lab_hydro", "Analysis: marks of hydrothermal growth", R, Tool::Analysis, D, 0, 0, "In an emerald, chlorine bands or nickel with copper; in a sapphire, nickel without iron.", "Grown from hot water in a pressure vessel.", "E25 E26 E28 E29 B25 B45" },
	{ Obs::LabFlux, "lab_flux", "Analysis: marks of flux growth", R, Tool::Analysis, D, 0, 0, "No water at all in an emerald; platinum or molybdenum in a sapphire.", "Grown from a molten flux.", "R22 R43 E32 E35 E45 B39 B40" },
	{ Obs::LabMelt, "lab_melt", "Analysis: too pure to be natural", R, Tool::Analysis, D, 0, 0, "No gallium, and next to no iron.", "Grown from a melt.", "R43 B27 B30 B45" },
	{ Obs::LabFiller, "lab_filler", "Analysis: filler found in the cracks", R, Tool::Analysis, D, 0, 0, "Infrared or Raman bands of oil or resin, or lead and cobalt from a glass.", "Filled. Only now can the filler be named.", "R33 R34 E11 E12 E15 B21" },
	{ Obs::LabDiffused, "lab_diffused", "Analysis: colouring element driven in", R, Tool::Analysis, D, 0, 0, "Beryllium, or titanium that thins out from the surface inwards.", "Diffusion-treated. For most beryllium-treated stones this is the only proof there is.", "B17 B18 B19 B23 B34" },
	{ Obs::LabOther, "lab_other", "Analysis: not the gem it is sold as", R, Tool::Analysis, D, 0, 0, "The spectrum of glass, spinel or glue.", "An imitation.", "S18 S19 R11 R12 E16 E18 E19 B43 B44" },
	{ Obs::ColourBlue, "colour_blue", "Blue", R, M, C, 0, 0, "Blue.", "Every kind of sapphire, and its imitations.", "B1 B6 B24" },
	{ Obs::ColourGold, "colour_gold", "Yellow", R, M, C, 0, 0, "Yellow.", "Natural, heated, lab-grown, and one of the colours beryllium is used for.", "B17 B22" },
	{ Obs::ColourOrange, "colour_orange", "Orange", R, M, C, 0, 0, "Orange.", "Rare in nature, and one of the colours beryllium is used for most.", "B17 B22" },
	{ Obs::DichroOrange, "dichro_orange", "Two colours: orange and yellowish brown", R, Tool::Dichroscope, C, 0, 0, "The windows are clearly unlike: one bright orange, the other a duller yellow-brown.", "Orange sapphire of any origin.", "B24 B48" },
	{ Obs::DichroNickel, "dichro_nickel", "Two colours: reddish violet and blue-green", R, Tool::Dichroscope, I, 0, 0, "One window violet with red in it, the other blue-green.", "Strong sign of a hydrothermal sapphire coloured by nickel. Natural blue sapphire shows violetish blue and greenish blue.", "B25 B26" },
	{ Obs::LabDiamond, "lab_diamond", "Analysis: natural diamond", R, Tool::Analysis, D, 0, 0, "Nitrogen gathered in A or B groups in the infrared, or an N3 or GR1 line in the photoluminescence, and none of the lines of a press or a gas reactor.", "Natural growth, by several measurements together.", "S14 S16b S24" },
	{ Obs::LabHPHT, "lab_hpht", "Analysis: grown in a press (HPHT)", R, Tool::Analysis, D, 0, 0, "Boron or single nitrogen in the infrared, with a nickel doublet at 883/884 nm or iron, nickel or cobalt among the elements.", "Pressure-grown diamond, early or modern.", "S2 S8 S11 S15" },
	{ Obs::LabCVD, "lab_cvd", "Analysis: grown from gas (CVD)", R, Tool::Analysis, D, 0, 0, "Hardly any nitrogen in the infrared (type IIa) and a silicon doublet at 736.6/736.9 nm. As grown there is also a doublet at 596/597 nm.", "CVD diamond. One line alone would not be proof: silicon has turned up in a few natural stones.", "S14 S33 S36" },
	{ Obs::LabHeated, "lab_heated", "Analysis: heated in a furnace", R, Tool::Analysis, D, 0, 0, "Infrared bands at 3309 and 3232 cm-1 together, often with 3185, and natural trace elements.", "A natural stone that was heated. The 3309 band alone does not show heating.", "R31" },
	{ Obs::LabGrains, "lab_grains", "Analysis: many small crystals", R, Tool::Analysis, D, 0, 0, "X-ray diffraction gives full rings where a single crystal gives spots.", "A sintered body. Inferred from the published structure.", "R1 (inference)" },
	{ Obs::GlowShift, "glow_shift", "Long afterglow that turns from blue to orange", R, Tool::Afterglow, I, 0, 0, "Blue at first. Within half a minute the blue fades and a yellow-orange glow is left.", "Strong sign of HPHT.", "S11 S12 S42" },
	};
	return t[(int)o];
}

// ------------------------------------------------------------------ what each kind of stone tends to show
// A profile is one real-world variety. The numbers are used twice: to make stones, and to judge what a set of
// observations is worth. Published frequencies are used where the notes have them; the rest are design
// estimates kept in line with the evidence strengths (rubies.md section 4 says so plainly: most are unpublished).
struct Profile
{
	const char* key; const char* name; Class cls; float share;
	std::vector<std::pair<Obs, float>> p;
};
inline const std::vector<Profile>& Profiles()
{
	typedef Obs O;
	static const std::vector<Profile> t = {
	{ "nat_ia", "Natural diamond, type Ia", Class::DiaNatural, 0.58f, {
		{ O::ColourDF, .30f }, { O::ColourGM, .62f }, { O::ColourYellow, .08f }, { O::UnderHalf, .35f }, { O::OverHalf, .65f }, { O::ColouredCrystal, .26f }, { O::ClearCrystal, .42f }, { O::SulphideRosette, .20f }, { O::GraphiteFlake, .20f }, { O::Feather, .55f }, { O::Pinpoints, .55f }, { O::TwinningWisp, .24f }, { O::OctahedralGraining, .24f },
		{ O::StrainMosaic, .92f }, { O::StrainNone, .05f }, { O::StrainColumns, .02f }, { O::LwInert, .62f }, { O::LwBlue, .35f }, { O::LwYellowGreen, .03f }, { O::SwInert, .68f }, { O::SwWeakerBlue, .31f }, { O::SwYellowGreen, .01f },
		{ O::GlowNone, .97f }, { O::GlowBrief, .03f }, { O::MagnetNone, .995f }, { O::ConductNone, 1 }, { O::Line415, .93f }, { O::LineNone, .07f }, { O::DeepOctahedral, .97f }, { O::DeepEven, .03f }, { O::LabDiamond, 1 } } },
	{ "nat_iia", "Natural diamond, type IIa", Class::DiaNatural, 0.27f, {
		{ O::ColourDF, .75f }, { O::ColourGM, .25f }, { O::UnderHalf, .20f }, { O::OverHalf, .80f }, { O::ClearCrystal, .12f }, { O::GraphiteFlake, .20f }, { O::Feather, .50f }, { O::Pinpoints, .30f }, { O::TwinningWisp, .007f },
		{ O::StrainTatami, .72f }, { O::StrainMosaic, .22f }, { O::StrainNone, .03f }, { O::StrainColumns, .03f }, { O::LwInert, .97f }, { O::LwBlue, .03f }, { O::SwInert, .97f }, { O::SwWeakerBlue, .03f },
		{ O::GlowNone, .96f }, { O::GlowBrief, .04f }, { O::MagnetNone, 1 }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepNetwork, .97f }, { O::DeepEven, .03f }, { O::LabDiamond, 1 } } },
	{ "nat_ib", "Natural diamond, type Ib, strongly yellow", Class::DiaNatural, 0.08f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .50f }, { O::OverHalf, .50f }, { O::YellowNeedles, .85f }, { O::ClearCrystal, .15f }, { O::Feather, .40f }, { O::Pinpoints, .30f },
		{ O::StrainMosaic, .88f }, { O::StrainTatami, .10f }, { O::StrainNone, .02f }, { O::LwInert, .92f }, { O::LwYellowGreen, .08f }, { O::SwInert, .97f }, { O::SwYellowGreen, .03f },
		{ O::GlowNone, .99f }, { O::GlowBrief, .01f }, { O::MagnetNone, 1 }, { O::ConductNone, 1 }, { O::LineNone, .85f }, { O::Line415, .15f }, { O::DeepOctahedral, .95f }, { O::DeepEven, .05f }, { O::LabDiamond, 1 } } },
	{ "nat_deep", "Natural diamond, deep-mantle type IIa with metal inclusions", Class::DiaNatural, 0.07f, {
		{ O::ColourDF, .85f }, { O::ColourGM, .15f }, { O::OverHalf, 1 }, { O::MetalFlux, 1 }, { O::GraphiteFlake, .55f }, { O::Feather, .35f },
		{ O::StrainTatami, .75f }, { O::StrainMosaic, .20f }, { O::StrainNone, .05f }, { O::LwInert, 1 }, { O::SwInert, 1 }, { O::GlowNone, 1 }, { O::MagnetPull, .90f }, { O::MagnetNone, .10f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepNetwork, 1 }, { O::LabDiamond, 1 } } },

	{ "early_ge", "General Electric, about 1970, near-colourless", Class::DiaEarlyHPHT, 0.22f, {
		{ O::ColourGM, 1 }, { O::UnderHalf, .97f }, { O::OverHalf, .03f }, { O::MetalFlux, .97f }, { O::Pinpoints, .60f }, { O::Feather, .15f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, .97f }, { O::LwYellowGreen, .03f }, { O::SwYellowGreen, .45f }, { O::SwCross, .55f },
		{ O::GlowLong, .97f }, { O::GlowNone, .03f }, { O::MagnetPull, .62f }, { O::MagnetNone, .38f }, { O::ConductSome, .55f }, { O::ConductNone, .45f }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },
	{ "early_sumitomo", "Sumitomo, 1980s, yellow", Class::DiaEarlyHPHT, 0.30f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .97f }, { O::OverHalf, .03f }, { O::GrowthSectors, .95f }, { O::MetalFlux, .45f }, { O::Pinpoints, .60f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, 1 }, { O::SwCross, .85f }, { O::SwYellowGreen, .15f }, { O::GlowNone, 1 }, { O::MagnetPull, .20f }, { O::MagnetNone, .80f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },
	{ "early_debeers", "De Beers experimental, 1980s, yellow", Class::DiaEarlyHPHT, 0.22f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .70f }, { O::OverHalf, .30f }, { O::GrowthSectors, .97f }, { O::MetalFlux, .80f }, { O::Pinpoints, .50f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, 1 }, { O::SwInert, .55f }, { O::SwCross, .45f }, { O::GlowNone, .8f }, { O::GlowLong, .2f }, { O::MagnetPull, .55f }, { O::MagnetNone, .45f }, { O::ConductNone, .9f }, { O::ConductSome, .1f }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },
	{ "early_russian", "Russian BARS, early 1990s, yellow", Class::DiaEarlyHPHT, 0.26f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .75f }, { O::OverHalf, .25f }, { O::GrowthSectors, .92f }, { O::MetalFlux, .90f }, { O::Pinpoints, .50f }, { O::Feather, .15f }, { O::StrainNone, .92f }, { O::StrainMosaic, .08f }, { O::LwYellowGreen, .75f }, { O::LwInert, .25f }, { O::SwCross, .75f }, { O::SwYellowGreen, .25f }, { O::GlowNone, .85f }, { O::GlowLong, .15f }, { O::MagnetPull, .70f }, { O::MagnetNone, .30f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },

	{ "hpht_included", "Modern HPHT, colourless, included", Class::DiaHPHT, 0.55f, {
		{ O::ColourDF, .88f }, { O::ColourGM, .12f }, { O::UnderHalf, .12f }, { O::OverHalf, .88f }, { O::MetalFlux, 1 }, { O::Feather, .40f }, { O::Pinpoints, .25f }, { O::StrainNone, .96f }, { O::StrainColumns, .02f }, { O::StrainMosaic, .02f }, { O::LwInert, .98f }, { O::LwOrange, .02f }, { O::SwYellowGreen, .90f }, { O::SwInert, .10f }, { O::GlowLong, .64f }, { O::GlowShift, .29f }, { O::GlowNone, .07f }, { O::MagnetPull, .85f }, { O::MagnetNone, .15f }, { O::ConductNone, .50f }, { O::ConductSome, .50f }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },
	{ "hpht_clean", "Modern HPHT, colourless, clean", Class::DiaHPHT, 0.45f, {
		{ O::ColourDF, .92f }, { O::ColourGM, .08f }, { O::UnderHalf, .12f }, { O::OverHalf, .88f }, { O::Pinpoints, .25f }, { O::StrainNone, .96f }, { O::StrainColumns, .04f }, { O::LwInert, .98f }, { O::LwOrange, .02f }, { O::SwYellowGreen, .88f }, { O::SwInert, .12f }, { O::GlowLong, .60f }, { O::GlowShift, .26f }, { O::GlowNone, .14f }, { O::MagnetNone, .99f }, { O::MagnetPull, .01f }, { O::ConductNone, .55f }, { O::ConductSome, .45f }, { O::LineNone, 1 }, { O::DeepSectors, 1 }, { O::LabHPHT, 1 } } },

	{ "cvd_asgrown", "Modern CVD, as grown", Class::DiaCVD, 0.30f, {
		{ O::ColourDF, .35f }, { O::ColourGM, .65f }, { O::UnderHalf, .15f }, { O::OverHalf, .85f }, { O::BlackSpecks, .55f }, { O::GrowthPlane, .25f }, { O::GraphiteFlake, .08f }, { O::Pinpoints, .30f }, { O::Feather, .20f }, { O::StrainColumns, .85f }, { O::StrainTatami, .12f }, { O::StrainNone, .03f }, { O::LwInert, .80f }, { O::LwOrange, .20f }, { O::SwInert, .72f }, { O::SwYellowGreen, .28f }, { O::GlowNone, .97f }, { O::GlowBrief, .03f }, { O::MagnetNone, 1 }, { O::ConductNone, .97f }, { O::ConductSome, .03f }, { O::LineNone, 1 }, { O::DeepStriations, 1 }, { O::LabCVD, 1 } } },
	{ "cvd_treated", "Modern CVD, HPHT treated", Class::DiaCVD, 0.70f, {
		{ O::ColourDF, .80f }, { O::ColourGM, .20f }, { O::UnderHalf, .10f }, { O::OverHalf, .90f }, { O::BlackSpecks, .45f }, { O::GrowthPlane, .30f }, { O::GraphiteFlake, .08f }, { O::Pinpoints, .30f }, { O::Feather, .20f }, { O::StrainColumns, .52f }, { O::StrainTatami, .45f }, { O::StrainNone, .03f }, { O::LwInert, .95f }, { O::LwYellowGreen, .05f }, { O::SwInert, .45f }, { O::SwYellowGreen, .55f }, { O::GlowNone, .88f }, { O::GlowBrief, .12f }, { O::MagnetNone, 1 }, { O::ConductNone, .97f }, { O::ConductSome, .03f }, { O::LineNone, 1 }, { O::DeepStriations, 1 }, { O::LabCVD, 1 } } },

	{ "moissanite", "Synthetic moissanite", Class::Moissanite, 1, {
		{ O::ColourDF, .40f }, { O::ColourGM, .60f }, { O::UnderHalf, .30f }, { O::OverHalf, .70f }, { O::FacetDoubling, 1 }, { O::MoissaniteNeedles, .92f }, { O::Pinpoints, .30f }, { O::PolarBlinks, 1 }, { O::LwInert, .83f }, { O::LwOrange, .17f }, { O::SwInert, .96f }, { O::SwYellowGreen, .04f }, { O::GlowNone, 1 }, { O::ThermalDiamond, 1 }, { O::ConductSome, .57f }, { O::ConductNone, .43f }, { O::MagnetNone, 1 }, { O::SgMoissanite, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	{ "cz", "Cubic zirconia", Class::CubicZirconia, 1, {
		{ O::ColourDF, .90f }, { O::ColourGM, .10f }, { O::UnderHalf, .20f }, { O::OverHalf, .80f }, { O::RoundBubble, .35f }, { O::PolarDark, 1 }, { O::LwYellowGreen, .55f }, { O::LwInert, .45f }, { O::SwYellowGreen, .30f }, { O::SwInert, .70f }, { O::GlowNone, 1 }, { O::ThermalNot, 1 }, { O::ConductNone, 1 }, { O::MagnetNone, 1 }, { O::SgZirconia, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },

	{ "ruby_marble", "Natural ruby, marble type", Class::RubyNatural, 0.6f, {
		{ O::SilkLong, .85f }, { O::NaturalCrystal, .72f }, { O::HealedFracture, .50f }, { O::Feather, .30f }, { O::AngularZoning, .55f }, { O::LwRedStrong, .95f }, { O::LwRedWeak, .05f }, { O::SwRed, .97f }, { O::SwChalky, .03f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f }, { O::LabNatural, 1 } } },
	{ "ruby_iron", "Natural ruby, iron-rich type", Class::RubyNatural, 0.4f, {
		{ O::SilkLong, .35f }, { O::NaturalCrystal, .80f }, { O::HealedFracture, .60f }, { O::Feather, .30f }, { O::AngularZoning, .40f }, { O::LwRedWeak, .95f }, { O::LwRedStrong, .05f }, { O::SwRed, 1 }, { O::DeepAngular, .6f }, { O::DeepEven, .4f }, { O::LabNatural, 1 } } },
	{ "ruby_heated", "Natural ruby, heated to high temperature", Class::RubyHeated, 0.7f, {
		{ O::SilkBroken, .80f }, { O::Snowball, .62f }, { O::DiscoidFracture, .70f }, { O::HealedFracture, .45f }, { O::NaturalCrystal, .06f }, { O::AngularZoning, .50f }, { O::LwRedStrong, .72f }, { O::LwRedWeak, .28f }, { O::SwChalky, .70f }, { O::SwRed, .30f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f }, { O::LabHeated, .85f }, { O::LabNatural, .15f } } },
	{ "ruby_fluxhealed", "Natural ruby, heated with flux", Class::RubyHeated, 0.3f, {
		{ O::FluxVeil, .85f }, { O::Snowball, .70f }, { O::DiscoidFracture, .60f }, { O::SilkBroken, .60f }, { O::AngularZoning, .50f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwChalky, .75f }, { O::SwRed, .25f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f }, { O::LabHeated, .85f }, { O::LabNatural, .15f } } },
	{ "ruby_leadglass", "Natural ruby with high-lead glass", Class::RubyGlassFilled, 1, {
		{ O::FlatBubble, 1 }, { O::FilledFracture, .96f }, { O::SilkLong, .45f }, { O::NaturalCrystal, .35f }, { O::AngularZoning, .30f }, { O::LwCrackNet, .60f }, { O::LwRedStrong, .15f }, { O::LwRedWeak, .25f }, { O::SwRed, .9f }, { O::SwChalky, .1f }, { O::DeepAngular, .5f }, { O::DeepEven, .5f }, { O::LabFiller, 1 } } },
	{ "verneuil", "Flame-fusion ruby", Class::RubyFlameFusion, 0.65f, {
		{ O::CurvedStriae, .97f }, { O::RoundBubble, .75f }, { O::LwRedStrong, 1 }, { O::SwRed, .72f }, { O::SwChalky, .28f }, { O::DeepCurved, 1 }, { O::LabMelt, 1 } } },
	{ "verneuil_quenched", "Flame-fusion ruby with induced fingerprints", Class::RubyFlameFusion, 0.35f, {
		{ O::CurvedStriae, .97f }, { O::RoundBubble, .55f }, { O::HealedFracture, 1 }, { O::LwRedStrong, 1 }, { O::SwRed, .72f }, { O::SwChalky, .28f }, { O::DeepCurved, 1 }, { O::LabMelt, 1 } } },
	{ "ramaura", "Flux-grown ruby, Ramaura type", Class::RubyFlux, 0.55f, {
		{ O::FluxVeil, .85f }, { O::FluxDrops, .72f }, { O::AngularZoning, .85f }, { O::HealedFracture, .30f }, { O::LwRedStrong, 1 }, { O::SwRed, .70f }, { O::SwChalky, .30f }, { O::DeepAngular, 1 }, { O::LabFlux, 1 } } },
	{ "flux_platinum", "Flux-grown ruby from a platinum crucible", Class::RubyFlux, 0.45f, {
		{ O::FluxVeil, .85f }, { O::Platinum, .65f }, { O::FluxDrops, .30f }, { O::AngularZoning, .70f }, { O::HealedFracture, .30f }, { O::LwRedStrong, 1 }, { O::SwRed, .75f }, { O::SwChalky, .25f }, { O::DeepAngular, 1 }, { O::LabFlux, 1 } } },
	{ "laser", "Laser-sintered ruby ceramic", Class::RubyLaser, 1, {
		{ O::PoreLayer, 1 }, { O::GrainMosaic, 1 }, { O::Feather, .40f }, { O::PolarGrains, 1 }, { O::RiPatchy, 1 }, { O::DichroPatchy, 1 }, { O::SgPorous, 1 }, { O::LwRedStrong, 1 }, { O::SwRed, 1 }, { O::DeepGrains, 1 }, { O::LabGrains, 1 } } },
	{ "spinel", "Red spinel", Class::Spinel, 0.7f, {
		{ O::OctahedraRows, .70f }, { O::HealedFracture, .35f }, { O::Feather, .25f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwRed, 1 }, { O::PolarDark, 1 }, { O::RiSpinel, 1 }, { O::DichroOne, 1 }, { O::SgSpinel, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	{ "spinel_heated", "Red spinel, heated", Class::Spinel, 0.3f, {
		{ O::DiscoidFracture, .85f }, { O::OctahedraRows, .45f }, { O::HealedFracture, .50f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwRed, 1 }, { O::PolarDark, 1 }, { O::RiSpinel, 1 }, { O::DichroOne, 1 }, { O::SgSpinel, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	{ "glass", "Red glass", Class::RedGlass, 1, {
		{ O::RoundBubble, .95f }, { O::GlassSwirls, .90f }, { O::LwRedWeak, .9f }, { O::LwRedStrong, .1f }, { O::SwRed, .3f }, { O::SwChalky, .7f }, { O::PolarSnake, .6f }, { O::PolarDark, .4f }, { O::RiGlass, 1 }, { O::DichroOne, 1 }, { O::SgGlass, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	// ---- emerald
	{ "em_colombia", "Natural emerald, Colombian type", Class::EmNatural, 0.45f, {
		{ O::ThreePhase, .80f }, { O::PyriteCube, .30f }, { O::NaturalCrystal, .40f }, { O::GrowthTubes, .35f }, { O::HealedFracture, .50f }, { O::Feather, .30f }, { O::AngularZoning, .45f }, { O::LwInert, .80f }, { O::LwRedWeak, .15f }, { O::LwRedStrong, .05f }, { O::SwInert, .92f }, { O::SwRed, .08f }, { O::LabNatural, 1 }, { O::DeepEven, 1 } } },
	{ "em_schist", "Natural emerald from mica schist", Class::EmNatural, 0.55f, {
		{ O::MicaFlakes, .72f }, { O::AmphiboleNeedles, .42f }, { O::ThreePhase, .12f }, { O::NaturalCrystal, .35f }, { O::GrowthTubes, .50f }, { O::HealedFracture, .50f }, { O::Feather, .30f }, { O::NailHead, .01f }, { O::AngularZoning, .35f }, { O::LwInert, .95f }, { O::LwYellowGreen, .05f }, { O::SwInert, 1 }, { O::LabNatural, 1 }, { O::DeepEven, 1 } } },
	{ "em_oiled", "Natural emerald, cracks filled with oil", Class::EmFilled, 0.6f, {
		{ O::OilResidue, .90f }, { O::FlatBubble, .45f }, { O::ThreePhase, .35f }, { O::MicaFlakes, .35f }, { O::NaturalCrystal, .30f }, { O::GrowthTubes, .35f }, { O::AngularZoning, .35f }, { O::LwCrackNet, .45f }, { O::LwInert, .50f }, { O::LwRedWeak, .05f }, { O::SwInert, 1 }, { O::LabFiller, 1 }, { O::DeepCracks, .55f }, { O::DeepEven, .45f } } },
	{ "em_resin", "Natural emerald, cracks filled with resin", Class::EmFilled, 0.4f, {
		{ O::FilledFracture, .95f }, { O::FlatBubble, .75f }, { O::ThreePhase, .35f }, { O::MicaFlakes, .35f }, { O::NaturalCrystal, .30f }, { O::GrowthTubes, .30f }, { O::AngularZoning, .35f }, { O::LwCrackNet, .60f }, { O::LwInert, .36f }, { O::LwRedWeak, .04f }, { O::SwInert, 1 }, { O::LabFiller, 1 }, { O::DeepCracks, .96f }, { O::DeepEven, .04f } } },
	{ "em_chlorine", "Hydrothermal emerald, Biron, Linde and Chinese types", Class::EmHydrothermal, 0.5f, {
		{ O::ChevronGrowth, .75f }, { O::SeedPlate, .15f }, { O::NailHead, .50f }, { O::MetalCrumbs, .25f }, { O::Pinpoints, .50f }, { O::NaturalCrystal, .08f }, { O::HealedFracture, .30f }, { O::LwInert, .40f }, { O::LwRedWeak, .35f }, { O::LwRedStrong, .25f }, { O::SwInert, .45f }, { O::SwRed, .55f }, { O::LabHydrothermal, 1 }, { O::DeepEven, 1 } } },
	{ "em_russian", "Hydrothermal emerald, Russian type", Class::EmHydrothermal, 0.5f, {
		{ O::ChevronGrowth, .80f }, { O::SeedPlate, .20f }, { O::Pinpoints, .60f }, { O::HealedFracture, .15f }, { O::NailHead, .06f }, { O::LwInert, 1 }, { O::SwInert, 1 }, { O::LabHydrothermal, 1 }, { O::DeepEven, 1 } } },
	{ "em_flux", "Flux-grown emerald", Class::EmFlux, 1, {
		{ O::FluxVeil, .92f }, { O::FluxDrops, .50f }, { O::Platinum, .15f }, { O::NaturalCrystal, .15f }, { O::HealedFracture, .15f }, { O::AngularZoning, .45f }, { O::RiBerylLow, .92f }, { O::RiBeryl, .08f }, { O::SgBerylLow, 1 }, { O::LwRedStrong, .60f }, { O::LwRedWeak, .35f }, { O::LwInert, .05f }, { O::SwRed, .55f }, { O::SwInert, .45f }, { O::LabFlux, 1 }, { O::DeepEven, 1 } } },
	{ "em_triplet", "Beryl triplet: two pale halves and a green join", Class::EmAssembled, 1, {
		{ O::ColourSheet, 1 }, { O::JoinBubbles, .92f }, { O::GrowthTubes, .40f }, { O::HealedFracture, .30f }, { O::NaturalCrystal, .25f }, { O::PolarBlinks, 1 }, { O::RiBeryl, 1 }, { O::SgBeryl, 1 }, { O::DichroOne, 1 }, { O::LineDye, 1 }, { O::LwInert, .9f }, { O::LwYellowGreen, .1f }, { O::SwInert, 1 }, { O::LabOther, 1 }, { O::DeepEven, 1 } } },
	{ "green_glass", "Green glass", Class::GreenGlass, 1, {
		{ O::RoundBubble, .95f }, { O::PolarSnake, .6f }, { O::PolarDark, .4f }, { O::RiGlass, 1 }, { O::SgGlass, 1 }, { O::DichroOne, 1 }, { O::LineNone, 1 }, { O::LwInert, 1 }, { O::SwInert, .7f }, { O::SwChalky, .3f }, { O::LabOther, 1 }, { O::DeepEven, 1 } } },

	// ---- sapphire
	{ "sap_marble", "Natural blue sapphire, metamorphic type", Class::SapNatural, 0.45f, {
		{ O::ColourBlue, 1 }, { O::SilkLong, .60f }, { O::CarbonicCavity, .30f }, { O::NaturalCrystal, .55f }, { O::HealedFracture, .55f }, { O::Pinpoints, .30f }, { O::Feather, .25f }, { O::DiscoidFracture, .03f }, { O::AngularZoning, .60f }, { O::LwInert, .55f }, { O::LwOrange, .45f }, { O::SwInert, .97f }, { O::SwChalky, .03f }, { O::DichroBlue, 1 }, { O::LineIron, .80f }, { O::LineNone, .20f }, { O::DeepAngular, .5f }, { O::DeepEven, .5f }, { O::LabNatural, 1 } } },
	{ "sap_basalt", "Natural blue sapphire, basalt type", Class::SapNatural, 0.35f, {
		{ O::ColourBlue, 1 }, { O::SilkLong, .15f }, { O::NaturalCrystal, .75f }, { O::HealedFracture, .70f }, { O::Pinpoints, .55f }, { O::Feather, .30f }, { O::AngularZoning, .80f }, { O::LwInert, 1 }, { O::SwInert, .99f }, { O::SwChalky, .01f }, { O::DichroBlue, 1 }, { O::LineIron, 1 }, { O::DeepAngular, .5f }, { O::DeepEven, .5f }, { O::LabNatural, 1 } } },
	{ "sap_golden", "Natural yellow sapphire", Class::SapNatural, 0.20f, {
		{ O::ColourGold, .85f }, { O::ColourOrange, .15f }, { O::SilkLong, .35f }, { O::CarbonicCavity, .25f }, { O::NaturalCrystal, .55f }, { O::HealedFracture, .50f }, { O::Feather, .25f }, { O::AngularZoning, .30f }, { O::LwInert, .60f }, { O::LwOrange, .40f }, { O::SwInert, 1 }, { O::DichroWeak, .85f }, { O::DichroOrange, .15f }, { O::LineIron, .80f }, { O::LineNone, .20f }, { O::DeepAngular, .4f }, { O::DeepEven, .6f }, { O::LabNatural, 1 } } },
	{ "sap_heated", "Natural blue sapphire, heated", Class::SapHeated, 0.7f, {
		{ O::ColourBlue, 1 }, { O::InkSpots, .50f }, { O::SilkBroken, .50f }, { O::Snowball, .50f }, { O::DiscoidFracture, .60f }, { O::HealedFracture, .50f }, { O::NaturalCrystal, .12f }, { O::SilkLong, .04f }, { O::AngularZoning, .60f }, { O::LwInert, .80f }, { O::LwOrange, .20f }, { O::SwChalky, .50f }, { O::SwInert, .50f }, { O::DichroBlue, 1 }, { O::LineIron, .55f }, { O::LineNone, .45f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f }, { O::LabNatural, 1 } } },
	{ "sap_heated_golden", "Natural yellow sapphire, heated", Class::SapHeated, 0.3f, {
		{ O::ColourGold, .80f }, { O::ColourOrange, .20f }, { O::InkSpots, .04f }, { O::SilkBroken, .35f }, { O::Snowball, .50f }, { O::DiscoidFracture, .60f }, { O::HealedFracture, .50f }, { O::NaturalCrystal, .12f }, { O::AngularZoning, .30f }, { O::LwInert, .80f }, { O::LwOrange, .20f }, { O::SwInert, .85f }, { O::SwChalky, .15f }, { O::DichroWeak, .80f }, { O::DichroOrange, .20f }, { O::LineNone, .80f }, { O::LineIron, .20f }, { O::DeepAngular, .5f }, { O::DeepEven, .5f }, { O::LabNatural, 1 } } },
	{ "sap_titanium", "Pale sapphire diffused with titanium", Class::SapDiffused, 0.5f, {
		{ O::ColourBlue, 1 }, { O::ColourSkin, 1 }, { O::Snowball, .35f }, { O::DiscoidFracture, .40f }, { O::SilkBroken, .30f }, { O::HealedFracture, .40f }, { O::LwInert, .90f }, { O::LwOrange, .10f }, { O::SwInert, .60f }, { O::SwChalky, .40f }, { O::DichroBlue, 1 }, { O::LineIron, .30f }, { O::LineNone, .70f }, { O::DeepEven, 1 }, { O::LabDiffused, 1 } } },
	{ "sap_beryllium", "Sapphire diffused with beryllium", Class::SapDiffused, 0.5f, {
		{ O::ColourGold, .42f }, { O::ColourOrange, .38f }, { O::ColourBlue, .20f }, { O::ColourSkin, .08f }, { O::Snowball, .60f }, { O::DiscoidFracture, .55f }, { O::InkSpots, .25f }, { O::HealedFracture, .35f }, { O::LwInert, .60f }, { O::LwOrange, .40f }, { O::SwInert, .90f }, { O::SwChalky, .10f }, { O::DichroWeak, .42f }, { O::DichroOrange, .38f }, { O::DichroBlue, .20f }, { O::LineIron, .55f }, { O::LineNone, .45f }, { O::DeepEven, 1 }, { O::LabDiffused, 1 } } },
	{ "sap_cobalt", "Fractured sapphire filled with cobalt glass", Class::SapGlassFilled, 1, {
		{ O::ColourBlue, 1 }, { O::BlueCracks, 1 }, { O::FlatBubble, .90f }, { O::NaturalCrystal, .35f }, { O::SilkLong, .20f }, { O::LwOrange, 1 }, { O::SwInert, .6f }, { O::SwRed, .4f }, { O::DichroOne, 1 }, { O::LineCobalt, 1 }, { O::DeepCracks, 1 }, { O::LabFiller, 1 } } },
	{ "sap_verneuil", "Flame-fusion sapphire, blue", Class::SapFlameFusion, 0.8f, {
		{ O::ColourBlue, 1 }, { O::CurvedStriae, .93f }, { O::RoundBubble, .50f }, { O::HealedFracture, .12f }, { O::LwInert, 1 }, { O::SwCurved, .60f }, { O::SwChalky, .25f }, { O::SwInert, .15f }, { O::DichroBlue, 1 }, { O::LineNone, 1 }, { O::DeepCurved, .97f }, { O::DeepEven, .03f }, { O::LabMelt, 1 } } },
	{ "sap_verneuil_golden", "Flame-fusion sapphire, yellow", Class::SapFlameFusion, 0.2f, {
		{ O::ColourGold, .70f }, { O::ColourOrange, .30f }, { O::CurvedStriae, .25f }, { O::RoundBubble, .40f }, { O::LwOrange, .5f }, { O::LwInert, .5f }, { O::SwInert, 1 }, { O::DichroWeak, .70f }, { O::DichroOrange, .30f }, { O::LineNone, 1 }, { O::DeepCurved, .95f }, { O::DeepEven, .05f }, { O::LabMelt, 1 } } },
	{ "sap_chatham", "Flux-grown sapphire, Chatham type", Class::SapFlux, 1, {
		{ O::ColourBlue, 1 }, { O::FluxVeil, .92f }, { O::Platinum, .60f }, { O::FluxDrops, .35f }, { O::HealedFracture, .25f }, { O::Pinpoints, .30f }, { O::AngularZoning, .92f }, { O::LwPatchy, .80f }, { O::LwInert, .20f }, { O::SwChalky, .70f }, { O::SwInert, .30f }, { O::DichroBlue, 1 }, { O::LineIron, .60f }, { O::LineNone, .40f }, { O::DeepAngular, 1 }, { O::LabFlux, 1 } } },
	{ "sap_tairus", "Hydrothermal sapphire, Tairus type", Class::SapHydrothermal, 1, {
		{ O::ColourBlue, 1 }, { O::ChevronGrowth, .92f }, { O::SeedPlate, .04f }, { O::MetalCrumbs, .75f }, { O::HealedFracture, .45f }, { O::LwInert, .85f }, { O::LwRedWeak, .15f }, { O::SwInert, .90f }, { O::SwRed, .10f }, { O::DichroNickel, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 }, { O::LabHydrothermal, 1 } } },
	{ "blue_spinel", "Synthetic spinel, cobalt blue", Class::BlueSpinel, 1, {
		{ O::ColourBlue, 1 }, { O::RoundBubble, .35f }, { O::StrainTatami, 1 }, { O::LwRedStrong, .97f }, { O::LwRedWeak, .03f }, { O::SwChalky, .93f }, { O::SwRed, .07f }, { O::RiSynSpinel, 1 }, { O::SgSpinel, 1 }, { O::DichroOne, 1 }, { O::LineCobalt, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	{ "blue_glass", "Blue glass", Class::BlueGlass, 1, {
		{ O::ColourBlue, 1 }, { O::RoundBubble, .92f }, { O::GlassSwirls, .85f }, { O::PolarSnake, .85f }, { O::PolarDark, .15f }, { O::LwInert, 1 }, { O::SwChalky, .8f }, { O::SwInert, .2f }, { O::RiGlass, 1 }, { O::SgGlass, 1 }, { O::DichroOne, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 }, { O::LabOther, 1 } } },
	};
	return t;
}

// Readings that are the same for a whole species are filled in here instead of repeated in every row above.
inline float Likelihood(Obs o, const Profile& v)
{
	for (const auto& q : v.p) if (q.first == o) return std::max(q.second, 0.0015f);
	const bool dia = v.cls <= Class::DiaCVD;
	const bool cor = v.cls >= Class::RubyNatural && v.cls <= Class::RubyFlux;
	if (dia && (o == Obs::ThermalDiamond || o == Obs::SgDiamond)) return 1;
	if (Info(v.cls).species == Species::Diamond && o == Obs::RiOver) return 1;
	if (cor && (o == Obs::RiCorundum || o == Obs::DichroTwo || o == Obs::SgCorundum || o == Obs::PolarBlinks)) return 1;
	if ((cor || v.cls == Class::RubyLaser) && o == Obs::LineRuby) return 1;
	if (Info(v.cls).species == Species::Ruby && (o == Obs::ThermalNot || o == Obs::GlowNone || o == Obs::ConductNone || o == Obs::MagnetNone)) return 1;
	if (Info(v.cls).species == Species::Ruby && OnPaper(o)) return 1;
	const bool later = Info(v.cls).species >= Species::Emerald;
	if (later && (o == Obs::ThermalNot || o == Obs::GlowNone || o == Obs::ConductNone || o == Obs::MagnetNone)) return 1;
	if (Info(v.cls).species == Species::Emerald && OnPaper(o)) return 1;
	if (IsBeryl(v.cls) && (o == Obs::PolarBlinks || o == Obs::DichroGreen || o == Obs::LineEmerald)) return 1;
	if (IsBeryl(v.cls) && v.cls != Class::EmFlux && (o == Obs::RiBeryl || o == Obs::SgBeryl)) return 1;
	if (IsSapphire(v.cls) && (o == Obs::PolarBlinks || o == Obs::RiCorundum || o == Obs::SgCorundum)) return 1;
	// oil in a small crack is easy to miss, so finding none is worth less in an emerald
	if (o == Obs::NoFiller) return v.cls == Class::RubyGlassFilled || v.cls == Class::SapGlassFilled ? 0.01f : (v.cls == Class::EmFilled ? 0.03f : 1.0f);
	return Info(o).weight == Weight::Diagnostic ? 0.0008f : 0.0015f;   // nothing is quite impossible: people misread things
}

// May this kind of stone show it at all? What the notebook offers and what the bench keeps out both follow from this.
inline bool Can(const Profile& v, Obs o) { for (const auto& q : v.p) if (q.first == o) return true; return Likelihood(o, v) > 0.0099f; }
inline bool Can(Species sp, Obs o)
{
	if (o == Obs::NoFiller && sp == Species::Diamond) return false;
	for (const Profile& v : Profiles()) if (Info(v.cls).species == sp && Can(v, o)) return true;
	return false;
}
// An instrument that would read the same for every stone of this kind teaches nothing. The microscope always has a place.
inline bool Tells(Tool t, Species sp)
{
	static const std::vector<bool> table = []
	{
		std::vector<bool> r; for (int s = 0; s < SpeciesCount; s++) for (int k = 0; k < ToolCount; k++) { int n = 0; for (int i = 0; i < ObsCount; i++) if (Info((Obs)i).kind == Kind::Reading && (int)Info((Obs)i).tool == k && !OnPaper((Obs)i) && Can((Species)s, (Obs)i)) n++; r.push_back(n > 1 || k == (int)Tool::Microscope || k == (int)Tool::Immersion); } return r;
	}();
	return table[(int)sp * ToolCount + (int)t];
}
// The kinds of stone that show it, commonest first, each with how often.
struct Shower { Class cls; float often; };
inline std::vector<Shower> Showers(Species sp, Obs o)
{
	std::vector<Shower> r;
	for (int c = 0; c < ClassCount; c++)
	{
		if (Info((Class)c).species != sp) continue;
		float sum = 0, all = 0; for (const Profile& v : Profiles()) if (v.cls == (Class)c) { all += v.share; if (Can(v, o)) sum += v.share * Likelihood(o, v); }
		if (all <= 0 || sum / all < 0.004f) continue;
		size_t at = r.size(); while (at > 0 && r[at - 1].often < sum / all) at--; r.insert(r.begin() + at, Shower{ (Class)c, sum / all });
	}
	return r;
}

struct Opinion
{
	float p[ClassCount] = { 0 };
	Class best = Class::DiaNatural;
	float confidence = 0;       // probability of the best class
	bool settled = false;       // good enough to put a name on a report
	bool eraOpen = false;       // certainly HPHT, but the evidence does not say early or modern
	const char* why = "";       // reason when it is not
};
const float SettledAt = 0.95f;

// What a furnace leaves in a ruby or a sapphire. "Heated" on a report needs at least one of these: without any, a natural stone is "no indications of heating".
inline bool ShowsHeat(Obs o, Species sp)
{
	if (sp != Species::Ruby && sp != Species::Sapphire) return false;
	return o == Obs::SilkBroken || o == Obs::Snowball || o == Obs::DiscoidFracture || o == Obs::SwChalky || o == Obs::InkSpots || o == Obs::LabHeated || (sp == Species::Ruby && o == Obs::FluxVeil);
}

// Bayes over the varieties, so linked facts (metal flux and a magnet pull, type IIa and tatami) stay linked.
inline Opinion Judge(Species sp, const std::vector<Obs>& seen)
{
	Opinion r;
	float total = 0;
	for (const Profile& v : Profiles())
	{
		if (Info(v.cls).species != sp) continue;
		float l = v.share * Info(v.cls).prior;
		for (Obs o : seen) l *= Likelihood(o, v);
		r.p[(int)v.cls] += l; total += l;
	}
	int support = 0; bool diagnostic = false, deep = false, natural = false, hpht = false, flux = false, proof = false, driven = false, gold = false, measured = false, heat = false;
	if (total <= 0) return r;
	for (int i = 0; i < ClassCount; i++) { r.p[i] /= total; if (r.p[i] > r.confidence) { r.confidence = r.p[i]; r.best = (Class)i; } }
	for (Obs o : seen)
	{
		const ObsInfo& f = Info(o);
		if (f.weight == Weight::Diagnostic) diagnostic = true;
		if (f.weight != Weight::Consistent) support++;
		if (o == Obs::DeepStriations || o == Obs::LabCVD) deep = true;
		if (o == Obs::MetalFlux || o == Obs::GrowthSectors || o == Obs::SwCross || o == Obs::DeepSectors || o == Obs::LabHPHT) hpht = true;
		if (o == Obs::MetalFlux) flux = true;
		if (o == Obs::ColouredCrystal || o == Obs::OctahedralGraining || o == Obs::Line415 || o == Obs::DeepOctahedral || o == Obs::DeepNetwork || o == Obs::LabDiamond) proof = true;
		if (o == Obs::SilkLong || o == Obs::SilkBroken || o == Obs::NaturalCrystal || o == Obs::Snowball || o == Obs::DiscoidFracture) natural = true;
		if (o == Obs::ThreePhase || o == Obs::MicaFlakes || o == Obs::PyriteCube || o == Obs::AmphiboleNeedles || o == Obs::CarbonicCavity || o == Obs::InkSpots || o == Obs::LabNatural || o == Obs::LabHeated) natural = true;
		if (o == Obs::ColourSkin || o == Obs::LabDiffused) driven = true;
		if (o == Obs::ColourGold || o == Obs::ColourOrange) gold = true;
		if (o == Obs::LabNatural) measured = true;
		if (ShowsHeat(o, sp)) heat = true;
	}
	const float grown = r.p[(int)Class::DiaEarlyHPHT] + r.p[(int)Class::DiaHPHT];
	const bool isHpht = r.best == Class::DiaEarlyHPHT || r.best == Class::DiaHPHT;
	if (isHpht && r.confidence < SettledAt && grown >= SettledAt) r.eraOpen = true;
	if (r.confidence < SettledAt && !r.eraOpen) { r.why = "The evidence still fits more than one kind of stone."; return r; }
	if (!diagnostic && support < 2) { r.why = "One indication is not enough. Look for a second, independent one."; return r; }
	if (isHpht && !hpht) { r.why = "This looks like HPHT growth, but no metal or growth pattern has been seen. Only a suspicion."; return r; }
	if (r.best == Class::DiaNatural && flux && !proof) { r.why = "There is metal in it. Rare deep-mantle diamonds carry metal too, so only a natural growth feature or a laboratory analysis can clear this stone."; return r; }
	if (r.best == Class::DiaCVD && !deep) { r.why = "Bench tests can only raise a suspicion of CVD. The deep-UV imager or a laboratory analysis has to confirm it."; return r; }
	if ((r.best == Class::RubyHeated || r.best == Class::SapHeated) && !heat) { r.why = "'Heated' needs at least one sign of heating."; return r; }
	if (r.best == Class::SapHeated && gold && !measured) { r.why = "Heated, but in a yellow stone that does not rule out beryllium. Only a laboratory analysis can."; return r; }
	if (r.best == Class::SapDiffused && !driven) { r.why = "Extreme heat, perhaps with beryllium. Only a laboratory analysis can show beryllium."; return r; }
	if ((r.best == Class::RubyNatural || r.best == Class::RubyHeated || r.best == Class::EmNatural || r.best == Class::SapNatural || r.best == Class::SapHeated) && !natural) { r.why = "No feature here proves natural growth."; return r; }
	r.settled = true;
	return r;
}
}
