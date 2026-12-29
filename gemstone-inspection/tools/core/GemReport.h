// The laboratory's report on a stone, as lines for a 56-column printer. It gives findings and no conclusion: reading them is the player's work.
// Band positions, elements and limits come from the research notes (Docs/research); the amounts are typical ones, drawn from the stone's own seed.
#pragma once
#include "GemStone.h"

namespace Gem
{
const int ReportWidth = 56;
namespace Detail
{
struct Printer
{
	std::string out; Rng r;
	explicit Printer(uint64_t seed) : r(seed) {}
	void Line(const std::string& s = "") { out += s; out += '\n'; }
	void Rule(char c = '-') { Line(std::string(ReportWidth, c)); }
	static std::string Pad(std::string s, size_t n) { while (s.size() < n) s += ' '; return s; }
	static std::string Lead(std::string s, size_t n) { while (s.size() < n) s = ' ' + s; return s; }
	static std::string Num(float v) { char b[24]; snprintf(b, sizeof b, v >= 100 ? "%.0f" : (v >= 10 ? "%.1f" : "%.2f"), v); return b; }
	int tests = 0;
	void Test(const char* name, const char* how) { Line(); char b[80]; snprintf(b, sizeof b, "%d. %s", ++tests, name); Line(b); Line(std::string("   ") + how); }
	void Head(const char* a, const char* b, const char* c) { Line("   " + Pad(a, 16) + Lead(b, 8) + "   " + c); }
	// a band or line with how strong it is and what it belongs to
	void Band(const char* at, float strength, const char* what) { char b[24]; snprintf(b, sizeof b, "%.2f", strength * r.Range(0.85f, 1.15f)); Line("   " + Pad(at, 16) + Lead(b, 8) + "   " + what); }
	void Absent(const char* at, const char* what) { Line("   " + Pad(at, 16) + Lead("ND", 8) + "   " + what); }
	// an element: amount drawn between lo and hi, or below the limit of detection
	void Element(const char* name, float lo, float hi, float limit) { const float v = lo + (hi - lo) * r.F(); Line("   " + Pad(name, 16) + Lead(hi < limit ? "BDL" : Num(v), 8) + "   " + Lead(Num(limit), 6)); }
	void Elements(const char* how) { Test("TRACE ELEMENTS, LA-ICP-MS", how); Head("ELEMENT", "PPMA", "DET. LIMIT"); }
};
}

inline std::string Report(const Stone& s)
{
	using namespace Detail;
	const Profile& v = Profiles()[s.profile]; const std::string key = v.key; const Species sp = Info(s.truth).species;
	Printer p(s.seed * 41 + s.profile * 257 + 9); char b[120]; auto up = [](std::string t) { for (char& c : t) c = (char)std::toupper((unsigned char)c); return t; };
	auto is = [&](const char* k) { return key == k; };
	p.Rule('='); p.Line("GEMOLOGICAL LABORATORY           REPORT OF ANALYSIS"); p.Rule('=');
	snprintf(b, sizeof b, "REPORT NO.  %d", 1000000 + p.r.Int(0, 8999999)); p.Line(b);
	p.Line(std::string("SPECIMEN    ONE ") + (s.spec.cut == Cut::Rough ? "UNCUT SLAB" : "FACETED STONE, LOOSE"));
	snprintf(b, sizeof b, "WEIGHT      %.2f CT", s.carat); p.Line(b);
	p.Line("CUT         " + up(CutName(s))); p.Line("COLOUR      " + up(ColourName(s))); snprintf(b, sizeof b, "SP. GRAVITY %.2f (HYDROSTATIC)", s.sg); p.Line(b);
	p.Rule();
	p.Line("ND = NOT DETECTED   BDL = BELOW DETECTION LIMIT");

	if (sp == Species::Diamond && s.truth != Class::Moissanite && s.truth != Class::CubicZirconia)
	{
		p.Test("RAMAN SPECTRUM", "514 NM LASER, ROOM TEMPERATURE"); p.Head("SHIFT CM-1", "REL.INT", "ASSIGNMENT"); p.Band("1332", 1.0f, "DIAMOND");
		if (is("nat_deep")) p.Band("2917", 0.08f, "METHANE, AROUND INCLUSION");
		p.Test("INFRARED ABSORPTION, FTIR", "6000-400 CM-1, RESOLUTION 1 CM-1"); p.Head("BAND CM-1", "ABS CM-1", "ASSIGNMENT");
		const bool Ia = is("nat_ia"), Ib = is("nat_ib"), yellow = s.Has(Obs::ColourYellow), hpht = s.truth == Class::DiaHPHT || s.truth == Class::DiaEarlyHPHT;
		if (Ia) { p.Band("1282", 6.0f, "NITROGEN, A AGGREGATE"); p.Band("1175", 3.4f, "NITROGEN, B AGGREGATE"); p.Band("3107", 0.6f, "HYDROGEN (N3VH)"); }
		else if (Ib) { p.Band("1344", 1.1f, "NITROGEN, SINGLE ATOM"); p.Band("1282", 2.6f, "NITROGEN, A AGGREGATE"); p.Band("3107", 0.3f, "HYDROGEN (N3VH)"); }
		else if (hpht && yellow) { p.Band("1344", 2.9f, "NITROGEN, SINGLE ATOM"); p.Band("1130", 2.4f, "NITROGEN, SINGLE ATOM"); p.Absent("1282", "NITROGEN, A AGGREGATE"); p.Absent("1175", "NITROGEN, B AGGREGATE"); }
		else
		{
			p.Absent("1344", "NITROGEN, SINGLE ATOM"); p.Absent("1282", "NITROGEN, A AGGREGATE"); p.Absent("1175", "NITROGEN, B AGGREGATE");
			if (hpht && (s.Has(Obs::ConductSome) || p.r.Chance(0.7f))) p.Band("2800", 0.09f, "BORON, UNCOMPENSATED"); else p.Absent("2800", "BORON, UNCOMPENSATED");
			if (is("cvd_asgrown")) p.Band("3123", 0.04f, "HYDROGEN (NVH)");
		}
		p.Line(std::string("   DIAMOND TYPE    ") + (Ia ? "IA" : (Ib || (hpht && yellow) ? "IB" : (p.out.find("2800                0.") != std::string::npos ? "IIB" : "IIA"))));
		p.Test("PHOTOLUMINESCENCE", "LASERS 325-830 NM, STONE AT -196 C"); p.Head("LINE NM", "REL.INT", "ASSIGNMENT");
		const bool raw = is("cvd_asgrown"), gas = s.truth == Class::DiaCVD;
		if (Ia) p.Band("415.2", 0.80f, "N3 (THREE NITROGEN)"); else if (is("nat_iia") || is("nat_deep")) p.Band("415.2", 0.05f, "N3 (THREE NITROGEN)"); else p.Absent("415.2", "N3 (THREE NITROGEN)");
		if (!raw && !hpht) p.Band("503.2", gas ? 0.35f : 0.20f, "H3");
		if (gas) p.Band("575.0 / 637.0", raw ? 0.90f : 0.30f, "NITROGEN-VACANCY"); else if (!hpht) p.Band("575.0 / 637.0", 0.06f, "NITROGEN-VACANCY");
		if (raw) p.Band("596.5 / 597.2", 0.22f, "UNASSIGNED DOUBLET"); else p.Absent("596.5 / 597.2", "UNASSIGNED DOUBLET");
		if (gas) p.Band("736.6 / 736.9", 0.45f, "SILICON-VACANCY"); else p.Absent("736.6 / 736.9", "SILICON-VACANCY");
		if (!gas && !hpht) p.Band("741.2", 0.25f, "GR1 (VACANCY)"); else p.Absent("741.2", "GR1 (VACANCY)");
		if (hpht) p.Band("882.6 / 884.3", 0.60f, "NICKEL"); else p.Absent("882.6 / 884.3", "NICKEL");
		if (hpht || is("nat_deep"))
		{
			p.Test("INCLUSION, EDXRF", "ELEMENTS FOUND, NOT QUANTIFIED");
			if (is("nat_deep")) p.Line("   FE, NI, S (WITH CARBON)"); else p.Line(s.Has(Obs::MetalFlux) ? (s.profile % 2 ? "   FE, CO" : "   FE, NI") : "   NONE EXPOSED. TRACE OF FE IN THE STONE");
		}
	}
	else if (sp == Species::Diamond)
	{
		const bool moi = s.truth == Class::Moissanite;
		p.Test("RAMAN SPECTRUM", "514 NM LASER, ROOM TEMPERATURE"); p.Head("SHIFT CM-1", "REL.INT", "ASSIGNMENT"); p.Absent("1332", "DIAMOND");
		if (moi) { p.Band("767", 0.45f, "SI-C STRETCH"); p.Band("789", 1.0f, "SI-C STRETCH"); p.Band("967", 0.30f, "SI-C STRETCH"); } else p.Band("620 BROAD", 0.50f, "ZR-O, CUBIC PHASE");
		p.Test("MAIN ELEMENTS, EDXRF", "ELEMENTS FOUND, NOT QUANTIFIED"); p.Line(moi ? "   SI" : "   ZR, Y, HF");
	}
	else if (sp == Species::Ruby)
	{
		const bool grown = s.truth == Class::RubyFlameFusion, flux = s.truth == Class::RubyFlux, sinter = s.truth == Class::RubyLaser, other = s.truth == Class::Spinel || s.truth == Class::RedGlass, iron = is("ruby_iron");
		p.Test("RAMAN SPECTRUM", "514 NM LASER, ROOM TEMPERATURE"); p.Head("SHIFT CM-1", "REL.INT", "ASSIGNMENT");
		if (s.truth == Class::Spinel) { p.Band("312", 0.20f, "SPINEL"); p.Band("405", 1.0f, "SPINEL"); p.Band("665", 0.35f, "SPINEL"); p.Absent("418", "CORUNDUM"); }
		else if (other) { p.Band("480 BROAD", 0.70f, "SILICATE NETWORK"); p.Band("1090 BROAD", 0.60f, "SILICATE NETWORK"); p.Absent("418", "CORUNDUM"); }
		else { p.Band("378", 0.35f, "CORUNDUM"); p.Band("418", 1.0f, "CORUNDUM"); p.Band("645", 0.30f, "CORUNDUM"); }
		if (sinter) { p.Test("X-RAY DIFFRACTION", "CU K-ALPHA, SPOT 0.5 MM"); p.Line("   PHASE    CORUNDUM (ALPHA-AL2O3)"); p.Line("   PATTERN  CONTINUOUS RINGS, NO SINGLE-CRYSTAL SPOTS"); }
		if (other) { p.Test("MAIN ELEMENTS, EDXRF", "ELEMENTS FOUND, NOT QUANTIFIED"); p.Line(s.truth == Class::Spinel ? "   MG, AL. MINOR CR, V, ZN" : "   SI, K, CA. MINOR SE"); }
		else
		{
			p.Test("INFRARED ABSORPTION, FTIR", "6000-400 CM-1, RESOLUTION 4 CM-1"); p.Head("BAND CM-1", "ABS CM-1", "ASSIGNMENT");
			if (s.Has(Obs::LabHeated)) { p.Band("3309", 0.52f, "O-H STRETCH"); p.Band("3232", 0.21f, "O-H STRETCH"); p.Band("3185", 0.09f, "O-H STRETCH"); }
			else { if (s.truth == Class::RubyNatural && p.r.Chance(0.4f)) p.Band("3309", 0.06f, "O-H STRETCH"); else p.Absent("3309", "O-H STRETCH"); p.Absent("3232", "O-H STRETCH"); p.Absent("3185", "O-H STRETCH"); }
			p.Elements("MEAN OF 3 SPOTS, 55 MICRON"); const bool pure = grown || sinter;
			p.Element("CR", 900, 2600, 0.5f); p.Element("FE", pure ? 0 : flux ? 2 : iron ? 700 : 12, pure ? 3 : flux ? 14 : iron ? 1900 : 90, 5);
			p.Element("TI", 8, 45, 0.5f); p.Element("V", pure || flux ? 0 : iron ? 2 : 25, pure || flux ? 0.02f : iron ? 9 : 160, 0.03f); p.Element("GA", pure || flux ? 0 : 14, pure || flux ? 0.02f : 38, 0.03f);
			if (is("ramaura")) { p.Element("LA", 0.6f, 5, 0.01f); p.Element("PB", 0.4f, 3, 0.01f); p.Element("BI", 0.2f, 2, 0.01f); p.Element("PT", 0, 0, 0.01f); }
			else if (flux) { p.Element("LA", 0, 0, 0.01f); p.Element("MO", 0.8f, 6, 0.01f); p.Element("W", 0.1f, 1.5f, 0.01f); p.Element("PT", 0.5f, 4, 0.01f); }
			else { p.Element("MO", 0, 0, 0.01f); p.Element("PT", 0, 0, 0.01f); p.Element("PB", 0, 0, 0.01f); }
			if (s.truth == Class::RubyGlassFilled) { p.Test("MATERIAL IN FRACTURES, EDXRF", "SPOT 0.3 MM ON AN OPEN FRACTURE"); snprintf(b, sizeof b, "   PBO  %.0f WT%%     REST SIO2, AL2O3", p.r.Range(71, 76)); p.Line(b); p.Line("   X-RAY RADIOGRAPH: FRACTURES OPAQUE"); }
		}
	}
	else if (sp == Species::Emerald)
	{
		const bool glass = s.truth == Class::GreenGlass, glued = s.truth == Class::EmAssembled, chlorine = is("em_chlorine"), russian = is("em_russian"), flux = s.truth == Class::EmFlux, schist = is("em_schist") || (s.truth == Class::EmFilled && s.seed % 2);
		p.Test("RAMAN SPECTRUM", "514 NM LASER, ROOM TEMPERATURE"); p.Head("SHIFT CM-1", "REL.INT", "ASSIGNMENT");
		if (glass) { p.Band("480 BROAD", 0.70f, "SILICATE NETWORK"); p.Band("1090 BROAD", 0.60f, "SILICATE NETWORK"); p.Absent("685", "BERYL"); }
		else { p.Band("323", 0.40f, "BERYL"); p.Band("685", 1.0f, "BERYL"); p.Band("1068", 0.70f, "BERYL"); }
		if (glued) { p.Band("1609", 0.50f, "EPOXY, IN GREEN LAYER ONLY"); }
		if (glass) { p.Test("MAIN ELEMENTS, EDXRF", "ELEMENTS FOUND, NOT QUANTIFIED"); p.Line("   SI, K, CA. MINOR CU, FE"); }
		else if (glued) { p.Test("COLOUR, UV-VIS THROUGH EACH PART", "MICROSPECTROMETER, SPOT 0.2 MM"); p.Line("   CROWN     COLOURLESS, NO CR BANDS"); p.Line("   LAYER     GREEN, BROAD BAND NEAR 655 NM"); p.Line("   PAVILION  COLOURLESS, NO CR BANDS"); }
		else
		{
			const bool filled = s.truth == Class::EmFilled, resin = is("em_resin");
			p.Test("INFRARED ABSORPTION, FTIR", "8500-2000 CM-1, RESOLUTION 4 CM-1"); p.Head("BAND CM-1", "ABS", "ASSIGNMENT");
			if (russian) { p.Band("8475 BROAD", 0.35f, "COPPER"); p.Band("4052", 0.12f, "SHOULDER, UNASSIGNED"); }
			if (flux) { p.Absent("3698", "WATER, TYPE I"); p.Absent("3594", "WATER, TYPE II"); }
			else { p.Band("3698", 1.60f, "WATER, TYPE I"); p.Band("3594", chlorine || russian ? 0.25f : schist ? 2.2f : 0.8f, "WATER, TYPE II"); }
			if (filled && resin) { p.Band("3061", 0.14f, "C-H, AROMATIC"); p.Band("3040", 0.12f, "C-H, AROMATIC"); p.Band("2870", 0.30f, "C-H, SATURATED"); }
			else if (filled) { p.Absent("3061", "C-H, AROMATIC"); p.Band("2925", 0.55f, "C-H, SATURATED"); p.Band("2855", 0.38f, "C-H, SATURATED"); }
			else { p.Absent("3061", "C-H, AROMATIC"); p.Absent("2925", "C-H, SATURATED"); }
			if (chlorine) { p.Band("2887", 0.28f, "CHLORINE"); p.Band("2815", 0.40f, "CHLORINE"); p.Band("2746", 0.24f, "CHLORINE"); } else p.Absent("2815", "CHLORINE");
			p.Elements("MEAN OF 3 SPOTS, 55 MICRON"); const bool natural = !chlorine && !russian && !flux;
			p.Element("CR", 700, 3200, 0.5f); p.Element("V", natural && !schist ? 900 : 5, natural && !schist ? 2600 : 180, 0.03f); p.Element("FE", schist ? 2500 : natural ? 150 : russian ? 4000 : 2, schist ? 5200 : natural ? 800 : russian ? 9000 : 30, 5);
			p.Element("NA", natural ? schist ? 6000 : 1500 : 0, natural ? schist ? 9800 : 4200 : 60, 5); p.Element("CS", natural ? 4 : 0, natural ? schist ? 160 : 14 : 0, 0.01f);
			p.Element("NI", russian ? 300 : 0, russian ? 1100 : 0.2f, 0.5f); p.Element("CU", russian ? 350 : 0, russian ? 1500 : 0.2f, 0.5f); if (flux) p.Element("MO", 0.5f, 6, 0.01f);
		}
	}
	else
	{
		const bool spinel = s.truth == Class::BlueSpinel, glass = s.truth == Class::BlueGlass, hydro = s.truth == Class::SapHydrothermal, melt = s.truth == Class::SapFlameFusion, flux = s.truth == Class::SapFlux, cobalt = s.truth == Class::SapGlassFilled, basalt = is("sap_basalt"), gold = s.Has(Obs::ColourGold) || s.Has(Obs::ColourOrange);
		p.Test("RAMAN SPECTRUM", "514 NM LASER, ROOM TEMPERATURE"); p.Head("SHIFT CM-1", "REL.INT", "ASSIGNMENT");
		if (spinel) { p.Band("405 BROAD", 1.0f, "SPINEL"); p.Band("665", 0.35f, "SPINEL"); p.Absent("418", "CORUNDUM"); }
		else if (glass) { p.Band("480 BROAD", 0.70f, "SILICATE NETWORK"); p.Band("1090 BROAD", 0.60f, "SILICATE NETWORK"); p.Absent("418", "CORUNDUM"); }
		else { p.Band("378", 0.35f, "CORUNDUM"); p.Band("418", 1.0f, "CORUNDUM"); p.Band("645", 0.30f, "CORUNDUM"); }
		if (spinel || glass) { p.Test("MAIN ELEMENTS, EDXRF", "ELEMENTS FOUND, NOT QUANTIFIED"); p.Line(spinel ? "   MG, AL (EXCESS). MINOR CO" : "   SI, K, CA. MINOR CO"); }
		else
		{
			p.Test("INFRARED ABSORPTION, FTIR", "6000-400 CM-1, RESOLUTION 4 CM-1"); p.Head("BAND CM-1", "ABS CM-1", "ASSIGNMENT");
			if (hydro) { p.Band("2980 / 2750", 0.40f, "BROAD, UNASSIGNED"); p.Band("2460 / 2400", 0.22f, "UNASSIGNED"); p.Band("2264 / 2136", 0.18f, "UNASSIGNED"); p.Band("2016", 0.12f, "UNASSIGNED"); }
			else { if (basalt) { p.Band("3309", 0.24f, "O-H STRETCH"); p.Band("3232", 0.07f, "O-H STRETCH"); } else if (!melt && !flux && p.r.Chance(0.4f)) p.Band("3309", 0.05f, "O-H STRETCH"); else p.Absent("3309", "O-H STRETCH"); p.Absent("2460 / 2400", "UNASSIGNED"); }
			const bool be = is("sap_beryllium"), ti = is("sap_titanium"), natural = !hydro && !melt && !flux;
			p.Elements("MEAN OF 3 SPOTS, 55 MICRON");
			p.Element("BE", be ? 10 : 0, be ? 35 : 0, 0.05f); if (!ti) p.Element("TI", melt ? 20 : 15, melt ? 60 : 140, 0.5f);
			p.Element("FE", hydro ? 0 : melt ? 0 : flux ? 900 : basalt ? 1800 : gold ? 250 : 200, hydro ? 1 : melt ? 3 : flux ? 1500 : basalt ? 4200 : gold ? 1100 : 900, 5); p.Element("GA", natural ? 14 : hydro ? 6 : 0, natural ? basalt ? 70 : 48 : hydro ? 18 : 0.02f, 0.03f);
			p.Element("NI", hydro ? 60 : 0, hydro ? 420 : 0.1f, 0.5f); p.Element("MO", flux ? 0.6f : 0, flux ? 5 : 0, 0.01f); p.Element("PT", flux ? 0.4f : 0, flux ? 3 : 0, 0.01f);
			if (ti) { p.Test("TITANIUM AGAINST DEPTH, LA-ICP-MS", "SECTION ACROSS THE GIRDLE, PPMA"); const float top = p.r.Range(700, 1200); const char* at[] = { "SURFACE", "0.1 MM", "0.2 MM", "0.4 MM", "CORE" }; const float share[] = { 1, 0.62f, 0.24f, 0.03f, 0.012f }; for (int i = 0; i < 5; i++) p.Line("   " + Printer::Pad(at[i], 16) + Printer::Lead(Printer::Num(top * share[i]), 8)); }
			else if (natural && !cobalt) { p.Test("TITANIUM AGAINST DEPTH, LA-ICP-MS", "SECTION ACROSS THE GIRDLE"); p.Line("   NO CHANGE FROM SURFACE TO CORE"); }
			if (cobalt) { p.Test("MATERIAL IN FRACTURES, EDXRF", "SPOT 0.3 MM ON AN OPEN FRACTURE"); snprintf(b, sizeof b, "   PBO  %.0f WT%%   COO  %.1f WT%%   REST SIO2", p.r.Range(52, 68), p.r.Range(0.4f, 1.2f)); p.Line(b); }
		}
	}
	p.Line(); p.Rule(); p.Line("MEASURED VALUES ONLY. NO OPINION ON ORIGIN OR TREATMENT"); p.Line("IS GIVEN. TO BE ASSESSED BY THE EXAMINING GEMMOLOGIST."); p.Line("*** END OF REPORT ***");
	return p.out;
}
}
