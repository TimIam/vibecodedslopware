// What a gemologist can observe, how much it is worth, and who says so.
// This is the only place where evidence is defined. Reference tags (S7, R12 ...) are the source lists at the
// end of Docs/research/diamonds.md (S..) and rubies.md (R.. here is S.. there).
#pragma once
#include "GemTypes.h"
#include <initializer_list>
#include <utility>

namespace Gem
{
enum class Species { Diamond = 0, Ruby = 1 };

enum class Class
{
	DiaNatural = 0, DiaEarlyHPHT, DiaHPHT, DiaCVD, Moissanite, CubicZirconia,
	RubyNatural, RubyHeated, RubyGlassFilled, RubyFlameFusion, RubyFlux, RubyLaser, Spinel, RedGlass,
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
		{ "glass", "Red glass", "Glass", Species::Ruby, 1 } };
	return t[(int)c];
}

enum class Tool { Microscope = 0, Immersion, Polariscope, UVLamp, Afterglow, ThermalProbe, Conductivity, Magnet, Balance, Refractometer, Dichroscope, Spectroscope, DeepUV, Count };
const int ToolCount = (int)Tool::Count;
typedef uint32_t ToolSet;
inline ToolSet Bit(Tool t) { return 1u << (int)t; }
inline const char* Name(Tool t)
{
	static const char* n[ToolCount] = { "Microscope", "Immersion cell", "Polariscope", "UV lamps", "Afterglow", "Thermal probe", "Conductivity tester", "Magnet", "Hydrostatic balance", "Refractometer", "Dichroscope", "Spectroscope", "Deep-UV imager" };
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
	Count
};
const int ObsCount = (int)Obs::Count;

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
	{ Obs::Feather, "feather", "Feather (open fracture)", P, M, C, LD | LB | LF | LW_, 10, "A white, silky break that turns mirror-bright at some angles.", "Found in every kind of stone.", "S12 S16 S27" },
	{ Obs::Pinpoints, "pinpoints", "Pinpoints or cloud", P, M, C, LD | LF, 25, "Tiny white specks, or a hazy patch of them.", "Found in every kind of diamond.", "S9 S14 S27" },
	{ Obs::TwinningWisp, "twinning_wisp", "Twinning wisp", P, M, I, LD | LF, 20, "A curved ribbon of pinpoints and small crystals along a twin plane.", "Strong sign of natural; never seen in GIA's CVD review.", "S14 S16 S27" },
	{ Obs::YellowNeedles, "ib_needles", "Array of short needles", P, M, I, LD | LF, 30, "Groups of short, fine needles in a strongly yellow stone.", "Characteristic of natural type Ib.", "S16b" },
	{ Obs::MetalFlux, "metal_flux", "Metallic flux", P, M, I, LD | LF | LO, 20, "A rod, plate or rounded blob: black against the light, grey and shiny by reflected light.", "Strong sign of HPHT growth, and close to proof with a magnet response. A few large natural stones hold similar metal.", "S1-S12 S24" },
	{ Obs::BlackSpecks, "black_specks", "Small black specks, not metallic", P, M, C, LD | LB | LF | LO, 35, "Irregular opaque specks under 0.05 mm with no metallic shine.", "Commonest inclusion in CVD, but natural stones have similar ones.", "S14 S33" },
	{ Obs::GrowthPlane, "growth_plane", "Pinpoints in one flat plane", P, M, I, LD | LF, 25, "Specks or a grey film lying in a single flat sheet, nearly parallel to the table.", "Suggests CVD. Not proof.", "S32 S35 S36" },
	{ Obs::MoissaniteNeedles, "parallel_needles", "Parallel white needles", P, M, I, LD | LF, 20, "Fine white needles, nearly parallel, running from table to culet.", "In almost all of the moissanite studied in 1997.", "S18" },
	{ Obs::RoundBubble, "round_bubble", "Round gas bubble", P, M, I, LD | LB | LW_, 20, "A sphere with a bright centre and a dark rim, loose in clear material.", "Melt-grown or glass. Conclusive when bubbles follow curved layers.", "R38 S19" },
	{ Obs::SilkLong, "silk_long", "Long rutile silk", P, M, I, LF, 20, "Fine flat needles in three directions at 60 degrees, flashing under a fibre light.", "Points to natural, not heated to high temperature. It survives to about 1100 C, so it does not rule out gentle heating.", "R19 R23" },
	{ Obs::SilkBroken, "silk_broken", "Broken, dotted silk", P, M, I, LF | LD, 25, "Rows of dots and dashes where needles used to be.", "Strong sign of high-temperature heating.", "R19 R23 R29" },
	{ Obs::NaturalCrystal, "natural_crystal", "Mineral crystal with sharp outline", P, M, I, LD | LB | LF | LW_, 20, "Colourless or coloured crystal, unaltered, with clean faces.", "Points to natural.", "R10 R24" },
	{ Obs::HealedFracture, "healed_fracture", "Healed fracture (fingerprint)", P, M, C, LD | LF, 15, "A curved sheet of fine tubes and droplets.", "Consistent only: natural, flux-healed, flux-grown and treated flame-fusion stones can all show one.", "R10 R16 R38" },
	{ Obs::Snowball, "snowball", "Frosted, rounded crystal", P, M, I, LD | LF, 20, "A crystal gone white and rounded, like a snowball.", "Strong sign of heating.", "R30" },
	{ Obs::DiscoidFracture, "discoid", "Disc fracture around a crystal", P, M, I, LD | LF, 15, "A mirror-like disc round an altered crystal.", "Strong sign of heating. Heated spinel shows it too.", "R11 R30" },
	{ Obs::FilledFracture, "filled_fracture", "Low-relief fracture with colour flash", P, M, I, LD | LB, 10, "A large crack that is oddly faint, flashing blue in brightfield or orange in darkfield as the stone is rocked.", "Strong sign of a glass filler.", "R33 R34" },
	{ Obs::FlatBubble, "flat_bubble", "Flattened bubble inside a crack", P, M, D, LD | LB, 20, "Flat, rounded voids lying in the plane of a fracture.", "Proves a filler. In all 50 stones of the 2006 study.", "R33" },
	{ Obs::FluxVeil, "flux_veil", "Coarse, twisted white veil", P, M, I, LD | LF, 15, "Wispy, net-like sheets, whiter and coarser than a fingerprint.", "Flux: grown in it, or healed with it. Look for natural growth to tell which.", "R25 R30" },
	{ Obs::FluxDrops, "flux_drops", "Orange-yellow flux drops", P, M, D, LD | LF, 20, "High-relief, orange to white drips with a crackled surface.", "Proves flux growth.", "R25" },
	{ Obs::Platinum, "platinum", "Metallic hexagon or triangle", P, M, D, LF | LO | LD, 20, "A thin opaque plate, black against the light, mirror-bright at one angle.", "Platinum from the crucible. None in 160 Ramaura stones, so its absence means nothing.", "R16 R25" },
	{ Obs::OctahedraRows, "octahedra_rows", "Rows of tiny octahedra", P, M, I, LD | LF, 25, "Lines of minute eight-sided crystals.", "Typical of spinel.", "R11 R12" },
	{ Obs::PoreLayer, "pore_layer", "Parallel sheets of pores", P, M, D, LD | LB | LF | LW_, 15, "Flat layers a few tenths of a millimetre apart, lined with tiny pores and cracks.", "Made layer by layer from powder.", "R1" },
	{ Obs::GrowthSectors, "growth_sectors", "Geometric growth sectors", W, M, D, LB | LW_, 10, "Straight-edged zones of colour making a cross, square or hourglass.", "Proves HPHT growth. Seen in coloured stones; near-colourless ones seldom show it.", "S2 S3 S7 S9" },
	{ Obs::OctahedralGraining, "octahedral_graining", "Straight octahedral graining", W, M, D, LB | LW_, 10, "Nested straight lines, sometimes brown, following octahedral planes.", "Proves natural growth in the 1995 separation chart.", "S7 S16 S29" },
	{ Obs::FacetDoubling, "facet_doubling", "Doubled facet edges", W, M, D, LD | LB | LW_, 20, "Back facet edges appear twice. Hidden straight through the table: tilt the stone.", "Diamond cannot do this. Moissanite does.", "S18" },
	{ Obs::CurvedStriae, "curved_striae", "Curved striae", W, M, D, LB | LW_, 10, "Fine arcs like record grooves, crossing facets without bending at an angle.", "Proves melt growth.", "R16 R37" },
	{ Obs::AngularZoning, "angular_zoning", "Straight, angular zoning", W, M, C, LB | LW_, 10, "Straight colour bands that meet at angles.", "Consistent only: flux-grown rubies have it too.", "R16 R25" },
	{ Obs::GlassSwirls, "glass_swirls", "Flow swirls", W, M, I, LB | LW_, 10, "Syrupy, irregular swirls.", "Points to glass.", "general; not confirmed in R" },
	{ Obs::GrainMosaic, "grain_mosaic", "Hazy mosaic of grains", W, M, I, LB | LW_ | LD, 15, "A cloudy, patchy body made of small grains, never quite clear.", "A sintered solid, not one crystal.", "R1" },
	{ Obs::StrainMosaic, "strain_mosaic", "Mottled, uneven strain", R, Tool::Polariscope, I, 0, 0, "Patchy strain colours, strongest round inclusions.", "Usual in natural diamond.", "S7 S29" },
	{ Obs::StrainTatami, "strain_tatami", "Cross-hatched strain", R, Tool::Polariscope, C, 0, 0, "Two crossing sets of fine strain bands, like woven matting.", "Natural type IIa, and heat-treated CVD. It proves neither.", "S16b S33 S36" },
	{ Obs::StrainColumns, "strain_columns", "Columnar or banded strain", R, Tool::Polariscope, I, 0, 0, "Streaks or weak bands along one direction.", "Argues against HPHT. It suggests CVD but does not prove it.", "S14 S32 S33" },
	{ Obs::StrainNone, "strain_none", "Almost no strain", R, Tool::Polariscope, I, 0, 0, "Nearly black in every position.", "Strong sign of HPHT, though a natural stone was once misjudged this way.", "S10 S11 S12 S26" },
	{ Obs::PolarBlinks, "polar_blinks", "Blinks light and dark", R, Tool::Polariscope, D, 0, 0, "Four times light and dark in a full turn.", "Doubly refractive.", "S18 R9" },
	{ Obs::PolarDark, "polar_dark", "Stays dark", R, Tool::Polariscope, I, 0, 0, "Dark in every position.", "Singly refractive.", "R11 R12" },
	{ Obs::PolarSnake, "polar_snake", "Wavy, snake-like bands", R, Tool::Polariscope, I, 0, 0, "Dark bands that writhe as the stone turns.", "Anomalous strain in a singly refractive material such as glass.", "R14 R15 (garnet); glass not confirmed" },
	{ Obs::PolarGrains, "polar_grains", "Grain mosaic, never all dark", R, Tool::Polariscope, I, 0, 0, "Small patches that go dark one after another, never together.", "Many crystals, not one. Inferred from the published structure.", "R1 (inference)" },
	{ Obs::LwInert, "lw_inert", "Long wave: inert", R, Tool::UVLamp, C, 0, 0, "No glow.", "Normal for many stones of every origin.", "S12 S16" },
	{ Obs::LwBlue, "lw_blue", "Long wave: blue", R, Tool::UVLamp, I, 0, 0, "Even blue glow, stronger than under short wave.", "About a third of natural D-N diamonds; not usual in lab-grown ones.", "S12 S14" },
	{ Obs::LwYellowGreen, "lw_yellow_green", "Long wave: yellow to green", R, Tool::UVLamp, C, 0, 0, "Weak yellowish or greenish glow.", "Several kinds of stone.", "S5 S19 S33" },
	{ Obs::LwOrange, "lw_orange", "Long wave: orange", R, Tool::UVLamp, C, 0, 0, "Weak orange glow.", "Some as-grown CVD, some moissanite, some early HPHT.", "S4 S14 S18 S32" },
	{ Obs::LwRedStrong, "lw_red_strong", "Long wave: strong red", R, Tool::UVLamp, C, 0, 0, "Bright red glow.", "Low iron: marble-type natural stones and most synthetics.", "R16 R17" },
	{ Obs::LwRedWeak, "lw_red_weak", "Long wave: weak or no red", R, Tool::UVLamp, I, 0, 0, "Iron damps the red glow.", "Typical of iron-rich natural rubies.", "R16" },
	{ Obs::LwCrackNet, "lw_crack_net", "Long wave: chalky lines in cracks", R, Tool::UVLamp, I, 0, 0, "A pale network over the red body.", "A filler in the cracks.", "R18" },
	{ Obs::SwInert, "sw_inert", "Short wave: inert", R, Tool::UVLamp, C, 0, 0, "No glow.", "Common in many stones, some early yellow lab-grown ones included.", "S1 S3 S10" },
	{ Obs::SwWeakerBlue, "sw_weaker", "Short wave: weaker than long wave", R, Tool::UVLamp, I, 0, 0, "The same blue, but fainter.", "The usual order in natural diamond.", "S7 S8" },
	{ Obs::SwYellowGreen, "sw_stronger", "Short wave: yellow-green, stronger than long wave", R, Tool::UVLamp, I, 0, 0, "Yellow to green glow where long wave showed little.", "Strong sign of a lab-grown diamond, usually HPHT.", "S7 S8 S11 S12" },
	{ Obs::SwCross, "sw_cross", "Short wave: glowing cross or square", R, Tool::UVLamp, D, 0, 0, "A geometric pattern with dark arms.", "Proves HPHT growth.", "S1 S3 S4 S7" },
	{ Obs::SwRed, "sw_red", "Short wave: red", R, Tool::UVLamp, C, 0, 0, "Plain red, weaker or equal to long wave.", "Not useful for origin.", "R16 R38" },
	{ Obs::SwChalky, "sw_chalky", "Short wave: chalky, zoned glow", R, Tool::UVLamp, I, 0, 0, "Chalky blue-white patches that seem to float over the red.", "High-temperature heating, or a synthetic.", "R17 R19 R25" },
	{ Obs::GlowNone, "glow_none", "No afterglow", R, Tool::Afterglow, C, 0, 0, "Dark as soon as the lamp goes off.", "Normal for natural stones. Not proof: some HPHT stones have none.", "S15 S31" },
	{ Obs::GlowBrief, "glow_brief", "Afterglow under three seconds", R, Tool::Afterglow, C, 0, 0, "A glimpse, then gone.", "Some CVD, and a few natural stones.", "S16b S38" },
	{ Obs::GlowLong, "glow_long", "Long afterglow", R, Tool::Afterglow, I, 0, 0, "Greenish blue to yellow, fading over many seconds.", "Strong sign of HPHT.", "S10 S11 S31" },
	{ Obs::ThermalDiamond, "thermal_diamond", "Thermal probe: diamond", R, Tool::ThermalProbe, C, 0, 0, "The needle jumps to diamond.", "Moissanite reads the same, and so does every lab-grown diamond.", "S3 S18" },
	{ Obs::ThermalNot, "thermal_not", "Thermal probe: not diamond", R, Tool::ThermalProbe, D, 0, 0, "The needle barely moves.", "Not a diamond.", "S18" },
	{ Obs::ConductNone, "conduct_none", "No electrical conduction", R, Tool::Conductivity, C, 0, 0, "No reading.", "Most diamonds, and about half of the moissanite tested.", "S18" },
	{ Obs::ConductSome, "conduct_some", "Conducts electricity", R, Tool::Conductivity, I, 0, 0, "A clear reading.", "Moissanite, or a diamond with boron. Many colourless HPHT stones have a trace.", "S8 S15 S18" },
	{ Obs::MagnetNone, "magnet_none", "No pull to the magnet", R, Tool::Magnet, C, 0, 0, "The hanging stone ignores the magnet.", "Proves nothing: 58% of one maker's HPHT stones did the same.", "S10" },
	{ Obs::MagnetPull, "magnet_pull", "Pulled by the magnet", R, Tool::Magnet, I, 0, 0, "The hanging stone swings to the magnet.", "With visible metallic flux, close to proof of HPHT. Rare large natural stones also respond.", "S1 S10 S11 S24" },
	{ Obs::SgDiamond, "sg_diamond", "Specific gravity 3.52", R, Tool::Balance, I, 0, 0, "About 3.52.", "Diamond, of any origin.", "S1 S3 S18" },
	{ Obs::SgMoissanite, "sg_moissanite", "Specific gravity 3.22", R, Tool::Balance, D, 0, 0, "About 3.22.", "Moissanite.", "S18" },
	{ Obs::SgZirconia, "sg_zirconia", "Specific gravity 5.6 to 6.0", R, Tool::Balance, D, 0, 0, "Very heavy for its size.", "Cubic zirconia.", "S18 S19" },
	{ Obs::SgCorundum, "sg_corundum", "Specific gravity 4.00", R, Tool::Balance, C, 0, 0, "About 4.00.", "Corundum, natural or synthetic.", "R9" },
	{ Obs::SgSpinel, "sg_spinel", "Specific gravity 3.60", R, Tool::Balance, I, 0, 0, "About 3.60.", "Spinel.", "R11 R12 R13" },
	{ Obs::SgPorous, "sg_porous", "Specific gravity below 3.9, uneven", R, Tool::Balance, I, 0, 0, "Low for corundum, and it creeps up as water soaks in.", "Porous material. Inferred from the published pores.", "R1 (inference)" },
	{ Obs::SgGlass, "sg_glass", "Specific gravity far from corundum", R, Tool::Balance, I, 0, 0, "Well away from 4.00.", "Not corundum.", "general; not confirmed in R" },
	{ Obs::RiOver, "ri_over", "Refractometer: over the limit", R, Tool::Refractometer, C, 0, 0, "No edge on the scale.", "Diamond, moissanite and cubic zirconia all do this.", "S18 (indices)" },
	{ Obs::RiCorundum, "ri_corundum", "Refractometer: 1.762-1.770", R, Tool::Refractometer, C, 0, 0, "Two shadow edges, 0.008 apart.", "Corundum, natural or synthetic.", "R9" },
	{ Obs::RiSpinel, "ri_spinel", "Refractometer: single, 1.718", R, Tool::Refractometer, D, 0, 0, "One edge at about 1.718.", "Spinel.", "R11 R12 R13" },
	{ Obs::RiGlass, "ri_glass", "Refractometer: single, not a gem value", R, Tool::Refractometer, I, 0, 0, "One edge at an odd place.", "Glass.", "general; not confirmed in R" },
	{ Obs::RiPatchy, "ri_patchy", "Refractometer: blurred band near 1.76", R, Tool::Refractometer, I, 0, 0, "A smeared edge that will not split in two.", "Many tiny crystals instead of one. Inferred.", "R1 (inference)" },
	{ Obs::DichroTwo, "dichro_two", "Two colours: purplish and orangy red", R, Tool::Dichroscope, C, 0, 0, "The two windows differ.", "Doubly refractive ruby, natural or synthetic.", "R9 R10" },
	{ Obs::DichroOne, "dichro_one", "One colour", R, Tool::Dichroscope, I, 0, 0, "The two windows match in every position.", "Singly refractive: not ruby.", "R11 R12" },
	{ Obs::DichroPatchy, "dichro_patchy", "Mixed, no clear pair", R, Tool::Dichroscope, I, 0, 0, "The windows never settle on two colours.", "Grains pointing every way. Inferred.", "R1 (inference)" },
	{ Obs::Line415, "line_415", "Spectroscope: line at 415 nm", R, Tool::Spectroscope, D, 0, 0, "A sharp line at the violet end.", "Natural type Ia diamond. One rare hybrid, CVD grown on a natural stone, is the exception.", "S7 S15 S16b S30" },
	{ Obs::LineNone, "line_none", "Spectroscope: no line", R, Tool::Spectroscope, C, 0, 0, "Nothing distinct.", "Type II diamonds of any origin, and lookalikes.", "S14 S16b" },
	{ Obs::LineRuby, "line_ruby", "Spectroscope: ruby lines", R, Tool::Spectroscope, C, 0, 0, "Two sharp lines in the blue, near 468 and 476 nm.", "Ruby, natural or synthetic.", "R11" },
	{ Obs::LineSpinel, "line_spinel", "Spectroscope: broad band, no 476 line", R, Tool::Spectroscope, I, 0, 0, "A broad band in the blue and no sharp pair.", "Spinel, or not corundum.", "R11" },
	{ Obs::DeepOctahedral, "deep_octahedral", "Deep UV: blue, nested octahedral layers", R, Tool::DeepUV, D, 0, 0, "Concentric layers with corners.", "Natural growth.", "S16b S30" },
	{ Obs::DeepNetwork, "deep_network", "Deep UV: blue web of dislocations", R, Tool::DeepUV, D, 0, 0, "A web-like net of fine lines.", "Natural type II.", "S16b S30" },
	{ Obs::DeepSectors, "deep_sectors", "Deep UV: cross or square sectors", R, Tool::DeepUV, D, 0, 0, "Flat blocks of glow meeting at straight edges, then a long afterglow.", "HPHT growth.", "S30" },
	{ Obs::DeepStriations, "deep_striations", "Deep UV: fine parallel striations", R, Tool::DeepUV, D, 0, 0, "Parallel lines and flat bands, clearest through the pavilion.", "CVD growth.", "S14 S33" },
	{ Obs::DeepCurved, "deep_curved", "Deep UV: curved layers", R, Tool::DeepUV, D, 0, 0, "Even, curved bands.", "Melt growth.", "R6 R16" },
	{ Obs::DeepAngular, "deep_angular", "Deep UV: straight, angular zones", R, Tool::DeepUV, C, 0, 0, "Straight zones meeting at angles.", "Natural or flux grown.", "R16 R17" },
	{ Obs::DeepEven, "deep_even", "Deep UV: even, no pattern", R, Tool::DeepUV, C, 0, 0, "No growth structure.", "Uninformative.", "-" },
	{ Obs::DeepGrains, "deep_grains", "Deep UV: glowing grains and dark pores", R, Tool::DeepUV, I, 0, 0, "A granular glow broken by dark points.", "A sintered body. Inferred from the published structure.", "R1 (inference)" },
	{ Obs::ColourDF, "colour_df", "Colour D to F", R, M, C, 0, 0, "Colourless.", "Today's lab-grown stones are mostly this colour; so are plenty of natural ones.", "S11 S15" },
	{ Obs::ColourGM, "colour_gm", "Colour G to M", R, M, C, 0, 0, "Near-colourless to faintly yellow.", "Commonest natural range; also the earliest colourless lab-grown stones.", "S1 S14" },
	{ Obs::ColourYellow, "colour_yellow", "Yellow", R, M, C, 0, 0, "Clearly yellow.", "Most early lab-grown diamonds were yellow. So are some natural ones.", "S2 S3 S5 S16b" },
	{ Obs::UnderHalf, "under_half", "Under half a carat", R, M, C, 0, 0, "Small.", "Early lab-grown diamonds were small.", "S1 S2 S5" },
	{ Obs::OverHalf, "over_half", "Half a carat or more", R, M, C, 0, 0, "Medium or large.", "Rare for lab-grown stones made before the 2000s.", "S1 S2 S5 S11 S15" },
	{ Obs::NoFiller, "no_filler", "Checked: no filler in the fractures", W, M, C, LO, 15, "Under overhead light the surface is even: no duller lines or patches where cracks come out.", "Removes one treatment. Says nothing about origin.", "R32 R33" },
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
		{ O::GlowNone, .97f }, { O::GlowBrief, .03f }, { O::MagnetNone, .995f }, { O::ConductNone, 1 }, { O::Line415, .93f }, { O::LineNone, .07f }, { O::DeepOctahedral, .97f }, { O::DeepEven, .03f } } },
	{ "nat_iia", "Natural diamond, type IIa", Class::DiaNatural, 0.27f, {
		{ O::ColourDF, .75f }, { O::ColourGM, .25f }, { O::UnderHalf, .20f }, { O::OverHalf, .80f }, { O::ClearCrystal, .12f }, { O::GraphiteFlake, .20f }, { O::Feather, .50f }, { O::Pinpoints, .30f }, { O::TwinningWisp, .007f },
		{ O::StrainTatami, .72f }, { O::StrainMosaic, .22f }, { O::StrainNone, .03f }, { O::StrainColumns, .03f }, { O::LwInert, .97f }, { O::LwBlue, .03f }, { O::SwInert, .97f }, { O::SwWeakerBlue, .03f },
		{ O::GlowNone, .96f }, { O::GlowBrief, .04f }, { O::MagnetNone, 1 }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepNetwork, .97f }, { O::DeepEven, .03f } } },
	{ "nat_ib", "Natural diamond, type Ib, strongly yellow", Class::DiaNatural, 0.08f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .50f }, { O::OverHalf, .50f }, { O::YellowNeedles, .85f }, { O::ClearCrystal, .15f }, { O::Feather, .40f }, { O::Pinpoints, .30f },
		{ O::StrainMosaic, .88f }, { O::StrainTatami, .10f }, { O::StrainNone, .02f }, { O::LwInert, .92f }, { O::LwYellowGreen, .08f }, { O::SwInert, .97f }, { O::SwYellowGreen, .03f },
		{ O::GlowNone, .99f }, { O::GlowBrief, .01f }, { O::MagnetNone, 1 }, { O::ConductNone, 1 }, { O::LineNone, .85f }, { O::Line415, .15f }, { O::DeepOctahedral, .95f }, { O::DeepEven, .05f } } },
	{ "nat_deep", "Natural diamond, deep-mantle type IIa with metal inclusions", Class::DiaNatural, 0.07f, {
		{ O::ColourDF, .85f }, { O::ColourGM, .15f }, { O::OverHalf, 1 }, { O::MetalFlux, 1 }, { O::GraphiteFlake, .55f }, { O::Feather, .35f },
		{ O::StrainTatami, .75f }, { O::StrainMosaic, .20f }, { O::StrainNone, .05f }, { O::LwInert, 1 }, { O::SwInert, 1 }, { O::GlowNone, 1 }, { O::MagnetPull, .90f }, { O::MagnetNone, .10f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepNetwork, 1 } } },

	{ "early_ge", "General Electric, about 1970, near-colourless", Class::DiaEarlyHPHT, 0.22f, {
		{ O::ColourGM, 1 }, { O::UnderHalf, .97f }, { O::OverHalf, .03f }, { O::MetalFlux, .97f }, { O::Pinpoints, .60f }, { O::Feather, .15f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, .97f }, { O::LwYellowGreen, .03f }, { O::SwYellowGreen, .45f }, { O::SwCross, .55f },
		{ O::GlowLong, .97f }, { O::GlowNone, .03f }, { O::MagnetPull, .62f }, { O::MagnetNone, .38f }, { O::ConductSome, .55f }, { O::ConductNone, .45f }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },
	{ "early_sumitomo", "Sumitomo, 1980s, yellow", Class::DiaEarlyHPHT, 0.30f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .97f }, { O::OverHalf, .03f }, { O::GrowthSectors, .95f }, { O::MetalFlux, .45f }, { O::Pinpoints, .60f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, 1 }, { O::SwCross, .85f }, { O::SwYellowGreen, .15f }, { O::GlowNone, 1 }, { O::MagnetPull, .20f }, { O::MagnetNone, .80f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },
	{ "early_debeers", "De Beers experimental, 1980s, yellow", Class::DiaEarlyHPHT, 0.22f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .70f }, { O::OverHalf, .30f }, { O::GrowthSectors, .97f }, { O::MetalFlux, .80f }, { O::Pinpoints, .50f }, { O::StrainNone, .95f }, { O::StrainMosaic, .05f }, { O::LwInert, 1 }, { O::SwInert, .55f }, { O::SwCross, .45f }, { O::GlowNone, .8f }, { O::GlowLong, .2f }, { O::MagnetPull, .55f }, { O::MagnetNone, .45f }, { O::ConductNone, .9f }, { O::ConductSome, .1f }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },
	{ "early_russian", "Russian BARS, early 1990s, yellow", Class::DiaEarlyHPHT, 0.26f, {
		{ O::ColourYellow, 1 }, { O::UnderHalf, .75f }, { O::OverHalf, .25f }, { O::GrowthSectors, .92f }, { O::MetalFlux, .90f }, { O::Pinpoints, .50f }, { O::Feather, .15f }, { O::StrainNone, .92f }, { O::StrainMosaic, .08f }, { O::LwYellowGreen, .75f }, { O::LwInert, .25f }, { O::SwCross, .75f }, { O::SwYellowGreen, .25f }, { O::GlowNone, .85f }, { O::GlowLong, .15f }, { O::MagnetPull, .70f }, { O::MagnetNone, .30f }, { O::ConductNone, 1 }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },

	{ "hpht_included", "Modern HPHT, colourless, included", Class::DiaHPHT, 0.55f, {
		{ O::ColourDF, .88f }, { O::ColourGM, .12f }, { O::UnderHalf, .12f }, { O::OverHalf, .88f }, { O::MetalFlux, 1 }, { O::Feather, .40f }, { O::Pinpoints, .25f }, { O::StrainNone, .96f }, { O::StrainColumns, .02f }, { O::StrainMosaic, .02f }, { O::LwInert, .98f }, { O::LwOrange, .02f }, { O::SwYellowGreen, .90f }, { O::SwInert, .10f }, { O::GlowLong, .93f }, { O::GlowNone, .07f }, { O::MagnetPull, .85f }, { O::MagnetNone, .15f }, { O::ConductNone, .50f }, { O::ConductSome, .50f }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },
	{ "hpht_clean", "Modern HPHT, colourless, clean", Class::DiaHPHT, 0.45f, {
		{ O::ColourDF, .92f }, { O::ColourGM, .08f }, { O::UnderHalf, .12f }, { O::OverHalf, .88f }, { O::Pinpoints, .25f }, { O::StrainNone, .96f }, { O::StrainColumns, .04f }, { O::LwInert, .98f }, { O::LwOrange, .02f }, { O::SwYellowGreen, .88f }, { O::SwInert, .12f }, { O::GlowLong, .86f }, { O::GlowNone, .14f }, { O::MagnetNone, .99f }, { O::MagnetPull, .01f }, { O::ConductNone, .55f }, { O::ConductSome, .45f }, { O::LineNone, 1 }, { O::DeepSectors, 1 } } },

	{ "cvd_asgrown", "Modern CVD, as grown", Class::DiaCVD, 0.30f, {
		{ O::ColourDF, .35f }, { O::ColourGM, .65f }, { O::UnderHalf, .15f }, { O::OverHalf, .85f }, { O::BlackSpecks, .55f }, { O::GrowthPlane, .25f }, { O::GraphiteFlake, .08f }, { O::Pinpoints, .30f }, { O::Feather, .20f }, { O::StrainColumns, .85f }, { O::StrainTatami, .12f }, { O::StrainNone, .03f }, { O::LwInert, .80f }, { O::LwOrange, .20f }, { O::SwInert, .72f }, { O::SwYellowGreen, .28f }, { O::GlowNone, .88f }, { O::GlowBrief, .12f }, { O::MagnetNone, 1 }, { O::ConductNone, .97f }, { O::ConductSome, .03f }, { O::LineNone, 1 }, { O::DeepStriations, 1 } } },
	{ "cvd_treated", "Modern CVD, HPHT treated", Class::DiaCVD, 0.70f, {
		{ O::ColourDF, .80f }, { O::ColourGM, .20f }, { O::UnderHalf, .10f }, { O::OverHalf, .90f }, { O::BlackSpecks, .45f }, { O::GrowthPlane, .30f }, { O::GraphiteFlake, .08f }, { O::Pinpoints, .30f }, { O::Feather, .20f }, { O::StrainColumns, .52f }, { O::StrainTatami, .45f }, { O::StrainNone, .03f }, { O::LwInert, .95f }, { O::LwYellowGreen, .05f }, { O::SwInert, .45f }, { O::SwYellowGreen, .55f }, { O::GlowNone, .55f }, { O::GlowBrief, .45f }, { O::MagnetNone, 1 }, { O::ConductNone, .97f }, { O::ConductSome, .03f }, { O::LineNone, 1 }, { O::DeepStriations, 1 } } },

	{ "moissanite", "Synthetic moissanite", Class::Moissanite, 1, {
		{ O::ColourDF, .40f }, { O::ColourGM, .60f }, { O::UnderHalf, .30f }, { O::OverHalf, .70f }, { O::FacetDoubling, 1 }, { O::MoissaniteNeedles, .92f }, { O::Pinpoints, .30f }, { O::PolarBlinks, 1 }, { O::LwInert, .83f }, { O::LwOrange, .17f }, { O::SwInert, .96f }, { O::SwYellowGreen, .04f }, { O::GlowNone, 1 }, { O::ThermalDiamond, 1 }, { O::ConductSome, .57f }, { O::ConductNone, .43f }, { O::MagnetNone, 1 }, { O::SgMoissanite, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 } } },
	{ "cz", "Cubic zirconia", Class::CubicZirconia, 1, {
		{ O::ColourDF, .90f }, { O::ColourGM, .10f }, { O::UnderHalf, .20f }, { O::OverHalf, .80f }, { O::RoundBubble, .35f }, { O::PolarDark, 1 }, { O::LwYellowGreen, .55f }, { O::LwInert, .45f }, { O::SwYellowGreen, .30f }, { O::SwInert, .70f }, { O::GlowNone, 1 }, { O::ThermalNot, 1 }, { O::ConductNone, 1 }, { O::MagnetNone, 1 }, { O::SgZirconia, 1 }, { O::LineNone, 1 }, { O::DeepEven, 1 } } },

	{ "ruby_marble", "Natural ruby, marble type", Class::RubyNatural, 0.6f, {
		{ O::SilkLong, .85f }, { O::NaturalCrystal, .72f }, { O::HealedFracture, .50f }, { O::Feather, .30f }, { O::AngularZoning, .55f }, { O::LwRedStrong, .95f }, { O::LwRedWeak, .05f }, { O::SwRed, .97f }, { O::SwChalky, .03f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f } } },
	{ "ruby_iron", "Natural ruby, iron-rich type", Class::RubyNatural, 0.4f, {
		{ O::SilkLong, .35f }, { O::NaturalCrystal, .80f }, { O::HealedFracture, .60f }, { O::Feather, .30f }, { O::AngularZoning, .40f }, { O::LwRedWeak, .95f }, { O::LwRedStrong, .05f }, { O::SwRed, 1 }, { O::DeepAngular, .6f }, { O::DeepEven, .4f } } },
	{ "ruby_heated", "Natural ruby, heated to high temperature", Class::RubyHeated, 0.7f, {
		{ O::SilkBroken, .80f }, { O::Snowball, .62f }, { O::DiscoidFracture, .70f }, { O::HealedFracture, .45f }, { O::NaturalCrystal, .06f }, { O::AngularZoning, .50f }, { O::LwRedStrong, .72f }, { O::LwRedWeak, .28f }, { O::SwChalky, .70f }, { O::SwRed, .30f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f } } },
	{ "ruby_fluxhealed", "Natural ruby, heated with flux", Class::RubyHeated, 0.3f, {
		{ O::FluxVeil, .85f }, { O::Snowball, .70f }, { O::DiscoidFracture, .60f }, { O::SilkBroken, .60f }, { O::AngularZoning, .50f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwChalky, .75f }, { O::SwRed, .25f }, { O::DeepAngular, .8f }, { O::DeepEven, .2f } } },
	{ "ruby_leadglass", "Natural ruby with high-lead glass", Class::RubyGlassFilled, 1, {
		{ O::FlatBubble, 1 }, { O::FilledFracture, .96f }, { O::SilkLong, .45f }, { O::NaturalCrystal, .35f }, { O::AngularZoning, .30f }, { O::LwCrackNet, .60f }, { O::LwRedStrong, .15f }, { O::LwRedWeak, .25f }, { O::SwRed, .9f }, { O::SwChalky, .1f }, { O::DeepAngular, .5f }, { O::DeepEven, .5f } } },
	{ "verneuil", "Flame-fusion ruby", Class::RubyFlameFusion, 0.65f, {
		{ O::CurvedStriae, .97f }, { O::RoundBubble, .75f }, { O::LwRedStrong, 1 }, { O::SwRed, .72f }, { O::SwChalky, .28f }, { O::DeepCurved, 1 } } },
	{ "verneuil_quenched", "Flame-fusion ruby with induced fingerprints", Class::RubyFlameFusion, 0.35f, {
		{ O::CurvedStriae, .97f }, { O::RoundBubble, .55f }, { O::HealedFracture, 1 }, { O::LwRedStrong, 1 }, { O::SwRed, .72f }, { O::SwChalky, .28f }, { O::DeepCurved, 1 } } },
	{ "ramaura", "Flux-grown ruby, Ramaura type", Class::RubyFlux, 0.55f, {
		{ O::FluxVeil, .85f }, { O::FluxDrops, .72f }, { O::AngularZoning, .85f }, { O::HealedFracture, .30f }, { O::LwRedStrong, 1 }, { O::SwRed, .70f }, { O::SwChalky, .30f }, { O::DeepAngular, 1 } } },
	{ "flux_platinum", "Flux-grown ruby from a platinum crucible", Class::RubyFlux, 0.45f, {
		{ O::FluxVeil, .85f }, { O::Platinum, .65f }, { O::FluxDrops, .30f }, { O::AngularZoning, .70f }, { O::HealedFracture, .30f }, { O::LwRedStrong, 1 }, { O::SwRed, .75f }, { O::SwChalky, .25f }, { O::DeepAngular, 1 } } },
	{ "laser", "Laser-sintered ruby ceramic", Class::RubyLaser, 1, {
		{ O::PoreLayer, 1 }, { O::GrainMosaic, 1 }, { O::Feather, .40f }, { O::PolarGrains, 1 }, { O::RiPatchy, 1 }, { O::DichroPatchy, 1 }, { O::SgPorous, 1 }, { O::LwRedStrong, 1 }, { O::SwRed, 1 }, { O::DeepGrains, 1 } } },
	{ "spinel", "Red spinel", Class::Spinel, 0.7f, {
		{ O::OctahedraRows, .70f }, { O::HealedFracture, .35f }, { O::Feather, .25f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwRed, 1 }, { O::PolarDark, 1 }, { O::RiSpinel, 1 }, { O::DichroOne, 1 }, { O::SgSpinel, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 } } },
	{ "spinel_heated", "Red spinel, heated", Class::Spinel, 0.3f, {
		{ O::DiscoidFracture, .85f }, { O::OctahedraRows, .45f }, { O::HealedFracture, .50f }, { O::LwRedStrong, .85f }, { O::LwRedWeak, .15f }, { O::SwRed, 1 }, { O::PolarDark, 1 }, { O::RiSpinel, 1 }, { O::DichroOne, 1 }, { O::SgSpinel, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 } } },
	{ "glass", "Red glass", Class::RedGlass, 1, {
		{ O::RoundBubble, .95f }, { O::GlassSwirls, .90f }, { O::LwRedWeak, .9f }, { O::LwRedStrong, .1f }, { O::SwRed, .3f }, { O::SwChalky, .7f }, { O::PolarSnake, .6f }, { O::PolarDark, .4f }, { O::RiGlass, 1 }, { O::DichroOne, 1 }, { O::SgGlass, 1 }, { O::LineSpinel, 1 }, { O::DeepEven, 1 } } },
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
	if (Info(v.cls).species == Species::Ruby && (o >= Obs::ColourDF && o <= Obs::OverHalf)) return 1;
	if (o == Obs::NoFiller) return v.cls == Class::RubyGlassFilled ? 0.01f : 1.0f;
	return Info(o).weight == Weight::Diagnostic ? 0.0008f : 0.0015f;   // nothing is quite impossible: people misread things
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
	int support = 0; bool diagnostic = false, deep = false, natural = false, hpht = false, flux = false, proof = false;
	if (total <= 0) return r;
	for (int i = 0; i < ClassCount; i++) { r.p[i] /= total; if (r.p[i] > r.confidence) { r.confidence = r.p[i]; r.best = (Class)i; } }
	for (Obs o : seen)
	{
		const ObsInfo& f = Info(o);
		if (f.weight == Weight::Diagnostic) diagnostic = true;
		if (f.weight != Weight::Consistent) support++;
		if (o == Obs::DeepStriations) deep = true;
		if (o == Obs::MetalFlux || o == Obs::GrowthSectors || o == Obs::SwCross || o == Obs::DeepSectors) hpht = true;
		if (o == Obs::MetalFlux) flux = true;
		if (o == Obs::ColouredCrystal || o == Obs::OctahedralGraining || o == Obs::Line415 || o == Obs::DeepOctahedral || o == Obs::DeepNetwork) proof = true;
		if (o == Obs::SilkLong || o == Obs::SilkBroken || o == Obs::NaturalCrystal || o == Obs::Snowball || o == Obs::DiscoidFracture) natural = true;
	}
	const float grown = r.p[(int)Class::DiaEarlyHPHT] + r.p[(int)Class::DiaHPHT];
	const bool isHpht = r.best == Class::DiaEarlyHPHT || r.best == Class::DiaHPHT;
	if (isHpht && r.confidence < SettledAt && grown >= SettledAt) r.eraOpen = true;
	if (r.confidence < SettledAt && !r.eraOpen) { r.why = "The evidence still fits more than one kind of stone."; return r; }
	if (!diagnostic && support < 2) { r.why = "One indication is not enough. Look for a second, independent one."; return r; }
	if (isHpht && !hpht) { r.why = "This looks like HPHT growth, but no metal or growth pattern has been seen. Only a suspicion."; return r; }
	if (r.best == Class::DiaNatural && flux && !proof) { r.why = "There is metal in it. Rare deep-mantle diamonds carry metal too, so only a natural growth feature or a laboratory can clear this stone."; return r; }
	if (r.best == Class::DiaCVD && !deep) { r.why = "Bench tests can only raise a suspicion of CVD. A laboratory has to confirm it."; return r; }
	if ((r.best == Class::RubyNatural || r.best == Class::RubyHeated) && !natural) { r.why = "No feature here proves natural growth."; return r; }
	r.settled = true;
	return r;
}
}
