// Engine-free checks of stone generation, evidence and marking.  g++ -std=c++17 -O2 -fopenmp Tests/test_core.cpp
#include "../core/GemCase.h"
#include "../core/GemTexts.h"
#include <cstring>
#include <map>
#include <set>
using namespace Gem;
static int fails = 0, checks = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 40) { printf("FAIL %s:%d  ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)


static bool perfectHeat(const Case& c, const std::vector<Obs>& notes, const Call& call) { return Score(c, notes, {}, call).heat.find("at least one sign of heating") != std::string::npos; }
int main(int argc, char** argv)
{
	// the handbook calls a stone what the report's button calls it, so that nobody has to guess which button is meant
	{
		auto plain = [](std::string s) { for (char& c : s) c = c == '-' ? ' ' : (char)std::tolower((unsigned char)c); return s; };
		for (int c = 0; c < ClassCount; c++) { const std::string b = plain(Info((Class)c).shortName), word = b.substr(b.rfind(' ') == std::string::npos ? 0 : b.rfind(' ') + 1), h = plain(Plain((Class)c)); CHECK(h.find(word) != std::string::npos, "the button says %s, the handbook %s", Info((Class)c).shortName, Plain((Class)c)); }
		for (int s = 0; s < SpeciesCount; s++) for (int o = 0; o < ObsCount; o++) { const Says a = About((Obs)o, (Species)s); CHECK(plain(a.look + a.meaning).find("flame fusion spinel") == std::string::npos, "%s: Flame fusion is another button than Synthetic spinel", Info((Obs)o).name); }
	}
	const int per = argc > 1 ? atoi(argv[1]) : 150;
	// ---- tables
	std::set<std::string> keys;
	for (int i = 0; i < ObsCount; i++)
	{
		const ObsInfo& f = Info((Obs)i);
		CHECK((int)f.id == i, "row %d (%s) out of order", i, f.key);
		CHECK(keys.insert(f.key).second, "duplicate key %s", f.key);
		CHECK(strlen(f.source) > 0 && strlen(f.look) > 0 && strlen(f.meaning) > 0, "%s has no source or text", f.key);
		if (f.weight == Weight::Diagnostic) CHECK(strchr("SREB", f.source[0]) != nullptr, "%s decides a verdict without a source", f.key);
		if (f.kind != Kind::Reading) CHECK(f.lights != 0, "%s can never be named", f.key);
	}
	struct Group { const char* name; bool (*in)(Obs); }; const Group groups[] = { { "polariscope", IsStrain }, { "long wave", IsLongWave }, { "short wave", IsShortWave }, { "deep UV", IsDeep } };
	for (const Profile& v : Profiles())
	{
		for (auto& g : groups)
		{
			float sum = 0; for (auto& q : v.p) if (g.in(q.first)) sum += q.second;
			const bool pol = g.in == IsStrain, implied = pol && ((v.cls >= Class::RubyNatural && v.cls <= Class::RubyFlux) || IsBeryl(v.cls) || IsSapphire(v.cls)), silent = g.in == IsDeep && Info(v.cls).species == Species::Emerald;
			CHECK(implied || (silent && sum == 0) || std::fabs(sum - 1) < 0.02f, "%s: readings %s.. sum to %.2f", v.key, g.name, sum);
		}
		for (auto& q : v.p) CHECK(q.second > 0 && q.second <= 1, "%s probability", v.key);
	}
	// ---- one diagnostic feature must mean what the sources say
	auto settles = [&](Species sp, std::vector<Obs> o, Class c) { Opinion j = Judge(sp, o); CHECK(j.settled && j.best == c, "%s.. gives %s %.3f settled %d (%s)", Info(o[0]).key, Info(j.best).key, j.confidence, j.settled, j.why); };
	auto open = [&](Species sp, std::vector<Obs> o) { Opinion j = Judge(sp, o); CHECK(!j.settled, "%s.. should not settle anything, gives %s %.3f", Info(o[0]).key, Info(j.best).key, j.confidence); };
	const Species D = Species::Diamond, R = Species::Ruby;
	settles(D, { Obs::ColouredCrystal }, Class::DiaNatural); settles(D, { Obs::Line415 }, Class::DiaNatural); settles(D, { Obs::OctahedralGraining }, Class::DiaNatural);
	settles(D, { Obs::FacetDoubling }, Class::Moissanite); settles(D, { Obs::ThermalNot }, Class::CubicZirconia); settles(D, { Obs::SgMoissanite }, Class::Moissanite);
	settles(D, { Obs::GrowthSectors }, Class::DiaEarlyHPHT); settles(D, { Obs::DeepStriations }, Class::DiaCVD);
	settles(D, { Obs::ColourDF, Obs::OverHalf, Obs::MetalFlux, Obs::StrainNone, Obs::SwYellowGreen, Obs::GlowLong }, Class::DiaHPHT);
	settles(R, { Obs::CurvedStriae }, Class::RubyFlameFusion); settles(R, { Obs::FlatBubble }, Class::RubyGlassFilled); settles(R, { Obs::PoreLayer }, Class::RubyLaser); settles(R, { Obs::FluxDrops }, Class::RubyFlux); settles(R, { Obs::RiSpinel }, Class::Spinel);
	settles(R, { Obs::SilkBroken, Obs::Snowball }, Class::RubyHeated); settles(R, { Obs::SilkLong, Obs::NaturalCrystal, Obs::NoFiller }, Class::RubyNatural);
	const Species E = Species::Emerald, B = Species::Sapphire;
	settles(E, { Obs::ThreePhase, Obs::PyriteCube, Obs::NoFiller }, Class::EmNatural); settles(E, { Obs::MicaFlakes, Obs::AmphiboleNeedles, Obs::NoFiller }, Class::EmNatural); settles(E, { Obs::FlatBubble }, Class::EmFilled); settles(E, { Obs::OilResidue, Obs::LwCrackNet }, Class::EmFilled);
	settles(E, { Obs::ChevronGrowth }, Class::EmHydrothermal); settles(E, { Obs::SeedPlate }, Class::EmHydrothermal); settles(E, { Obs::MetalCrumbs }, Class::EmHydrothermal); settles(E, { Obs::FluxDrops }, Class::EmFlux); settles(E, { Obs::FluxVeil, Obs::RiBerylLow, Obs::SgBerylLow }, Class::EmFlux);
	settles(E, { Obs::ColourSheet }, Class::EmAssembled); settles(E, { Obs::GrowthTubes, Obs::JoinBubbles }, Class::EmAssembled); settles(E, { Obs::RoundBubble, Obs::RiGlass }, Class::GreenGlass);
	settles(B, { Obs::CarbonicCavity, Obs::NoFiller }, Class::SapNatural); settles(B, { Obs::ColourBlue, Obs::InkSpots, Obs::SilkBroken, Obs::Snowball, Obs::SwChalky }, Class::SapHeated); settles(B, { Obs::ColourSkin }, Class::SapDiffused); settles(B, { Obs::BlueCracks }, Class::SapGlassFilled);
	settles(B, { Obs::CurvedStriae }, Class::SapFlameFusion); settles(B, { Obs::SwCurved }, Class::SapFlameFusion); settles(B, { Obs::FluxDrops }, Class::SapFlux); settles(B, { Obs::Platinum }, Class::SapFlux); settles(B, { Obs::ChevronGrowth }, Class::SapHydrothermal); settles(B, { Obs::MetalCrumbs }, Class::SapHydrothermal);
	settles(B, { Obs::RiSynSpinel }, Class::BlueSpinel); settles(B, { Obs::RiGlass, Obs::SgGlass }, Class::BlueGlass); settles(B, { Obs::LabDiffused }, Class::SapDiffused);
	// ---- and these must stay open
	open(E, {}); open(B, {}); open(E, { Obs::NailHead }); open(E, { Obs::NailHead, Obs::RiBeryl, Obs::SgBeryl, Obs::NoFiller }); open(E, { Obs::RiBeryl, Obs::SgBeryl, Obs::DichroGreen, Obs::LineEmerald, Obs::PolarBlinks, Obs::LwInert, Obs::SwInert, Obs::NoFiller }); open(E, { Obs::GrowthTubes, Obs::HealedFracture, Obs::NoFiller }); open(E, { Obs::NaturalCrystal, Obs::NoFiller });
	open(B, { Obs::RiCorundum, Obs::SgCorundum, Obs::DichroBlue, Obs::PolarBlinks, Obs::NoFiller }); open(B, { Obs::ColourBlue, Obs::LineIron, Obs::AngularZoning, Obs::NoFiller }); open(B, { Obs::HealedFracture, Obs::Pinpoints }); open(B, { Obs::ColourBlue, Obs::SwChalky }); open(B, { Obs::ColourBlue, Obs::LineNone, Obs::LwInert });
	open(B, { Obs::ColourGold, Obs::Snowball, Obs::DiscoidFracture, Obs::InkSpots, Obs::NoFiller }); open(B, { Obs::ColourGold, Obs::LineNone, Obs::RiCorundum }); open(B, { Obs::ColourGold, Obs::SilkBroken, Obs::Snowball, Obs::DiscoidFracture, Obs::SwChalky }); open(B, { Obs::LabNatural });
	open(D, {}); open(R, {}); open(D, { Obs::ThermalDiamond }); open(D, { Obs::ThermalDiamond, Obs::RiOver, Obs::MagnetNone, Obs::LwInert, Obs::SwInert, Obs::GlowNone, Obs::LineNone, Obs::ColourDF, Obs::OverHalf });
	open(D, { Obs::Feather, Obs::Pinpoints }); open(D, { Obs::MetalFlux, Obs::MagnetPull, Obs::StrainTatami }); open(D, { Obs::StrainTatami, Obs::LineNone });
	open(D, { Obs::BlackSpecks, Obs::GrowthPlane, Obs::StrainColumns, Obs::LineNone }); open(D, { Obs::StrainNone, Obs::SwYellowGreen, Obs::GlowLong, Obs::ColourDF, Obs::OverHalf });
	open(R, { Obs::HealedFracture }); open(R, { Obs::AngularZoning, Obs::LwRedStrong, Obs::NoFiller }); open(R, { Obs::FluxVeil }); open(R, { Obs::RiCorundum, Obs::DichroTwo, Obs::LineRuby, Obs::SgCorundum }); open(R, { Obs::DiscoidFracture });

	// ---- thousands of stones
	const int np = (int)Profiles().size();
	std::map<std::string, std::vector<int>> table;      // class -> settled count per stage, total
	#pragma omp parallel for schedule(dynamic, 1) collapse(2)
	for (int p = 0; p < np; p++) for (int k = 0; k < per; k++)
	{
		Stone s = Generate(p, 1000 + k), again = Generate(p, 1000 + k);
		#pragma omp critical
		{
			const char* key = Profiles()[p].key;
			CHECK(s.facts == again.facts && s.inclusions.size() == again.inclusions.size() && s.carat == again.carat, "%s %d not repeatable", key, k);
			std::set<Obs> u(s.facts.begin(), s.facts.end()); CHECK(u.size() == s.facts.size(), "%s %d repeats a fact", key, k);
			for (auto& i : s.inclusions)
			{
				CHECK(i.feature >= 0 && i.feature < (int)s.features.size(), "%s %d orphan inclusion", key, k);
				if (i.shape != Shape::Plate && i.shape != Shape::Cloud) CHECK(s.cut.Inside(i.pos, 0), "%s %d inclusion outside the stone", key, k);
			}
			for (auto& f : s.features) CHECK(f.sight.found == s.Has(f.obs), "%s %d fact without a sight", key, k);
			// "show me" must land on the feature, in focus, in a light and at a power that let you name it
			for (size_t f = 0; f < s.features.size(); f++) if (s.features[f].sight.found && Info(s.features[f].obs).kind == Kind::Pick)
			{
				const Sight& g = s.features[f].sight; View v = ViewFrom(g); Pick a = PickRay(Pack(s.cut, s.optics, s.inclusions, v), 0, 0);
				CHECK(a.inclusion >= 0 && s.inclusions[a.inclusion].feature == (int)f, "%s %d: %s is not where the sight says", key, k, Info(s.features[f].obs).key);
				std::string no = CannotName(s.features[f].obs, v, g.mag, a.blur, v.field); CHECK(no.empty(), "%s %d: %s cannot be named from its own sight: %s", key, k, Info(s.features[f].obs).key, no.c_str());
			}
			for (Obs o : s.facts) CHECK(Likelihood(o, Profiles()[p]) > 0.0016f, "%s impossible fact %s", key, Info(o).key);
			auto& row = table[Info(s.truth).key]; if (row.empty()) row.resize(10);
			for (int st = 0; st < 4; st++)
			{
				Opinion a = BestAnswer(s, ToolsFor((Stage)st, Info(s.truth).species));
				if (a.settled) { row[st]++; if (!(a.best == s.truth || a.eraOpen)) row[5 + st]++; }
			}
			row[4]++;
		}
	}
	printf("%-14s %8s %8s %8s %8s   confident and wrong\n", "settled at", "train", "counter", "trade", "lab");
	for (auto& t : table)
	{
		printf("%-14s", t.first.c_str()); for (int st = 0; st < 4; st++) printf(" %7.0f%%", 100.0 * t.second[st] / t.second[4]);
		printf("   "); for (int st = 0; st < 4; st++) printf(" %.1f%%", 100.0 * t.second[5 + st] / t.second[4]); printf("\n");
		for (int st = 0; st < 4; st++) CHECK(t.second[5 + st] <= 0.05 * t.second[4], "%s misleads too often at stage %d", t.first.c_str(), st);
	}
	CHECK(table["dia_cvd"][2] == 0, "CVD must never be settled without a laboratory instrument");
	CHECK(table["dia_cvd"][3] > 0.95 * table["dia_cvd"][4], "deep UV should settle CVD");

	for (int p = 0; p < np; p++) if (!strcmp(Profiles()[p].key, "sap_beryllium"))
	{
		int plain = 0, shown = 0; for (int k = 0; k < per; k++) { Stone s = Generate(p, 1000 + k); if (s.Has(Obs::ColourSkin)) { shown++; continue; } if (s.Has(Obs::ColourGold) && BestAnswer(s, ToolsFor(Stage::TradeDesk, Species::Sapphire)).settled) plain++; }
		CHECK(plain == 0, "yellow stones with beryllium must not be settled at the trade desk without its colour layer, %d were", plain); CHECK(shown <= per / 4, "too many beryllium stones show the layer: %d", shown);
	}

	// ---- "Heated" with notes that hold no sign of heating is never proved, not even when those notes prove something else
	{
		int tried = 0;
		for (int p = 0; p < np; p++) if (Profiles()[p].cls == Class::RubyHeated || Profiles()[p].cls == Class::SapHeated) for (int k = 0; k < 1500; k++)
		{
			Case c; c.stage = Stage::TradeDesk; c.stone = Generate(p, 50000 + k); const Species sp = Info(c.stone.truth).species; c.tools = ToolsFor(c.stage, sp);
			std::vector<Obs> cold; for (Obs o : Obtainable(c.stone, c.tools)) if (!ShowsHeat(o, sp)) cold.push_back(o);
			if (!Judge(sp, cold).settled) continue;
			tried++; const Result h = Score(c, cold, {}, Call{ false, c.stone.truth }); CHECK(!h.good && h.score <= 75, "'Heated' without a sign of heating in the notes scores %d", h.score);
		}
		CHECK(tried > 5, "too few heated stones whose other signs look natural: %d", tried);
	}

	// ---- cases and marking
	int refer[4] = { 0 }, cases = 60 + per, suspected = 0;
	#pragma omp parallel for schedule(dynamic, 1) collapse(2)
	for (int st = 0; st < 4; st++) for (int k = 0; k < cases; k++)
	{
		Case c = MakeCase((Stage)st, k + 1); std::vector<Obs> all = Obtainable(c.stone, c.tools); Opinion best = BestAnswer(c.stone, c.tools);
		#pragma omp critical
		{
			CHECK(Fair(c.stone, c.tools), "unfair case %d %d", st, k);
			Call perfect; perfect.refer = !best.settled; perfect.named = c.stone.truth;
			Result r = Score(c, all, {}, perfect); CHECK(r.score >= 90 && r.good, "perfect play scores %d at %d/%d (%s)", r.score, st, k, r.headline.c_str());
			{	// heated or natural: only a sign of heating makes a stone heated, and the report page says so
				const Species sp = Info(c.stone.truth).species; const Class t = c.stone.truth; const bool isHeated = t == Class::RubyHeated || t == Class::SapHeated, asked = isHeated || t == Class::RubyNatural || t == Class::SapNatural;
				CHECK(perfectHeat(c, all, perfect) == asked, "the report page explains heating for the wrong stones (%s)", Info(t).name);
				int signs = 0; for (Obs o : all) if (ShowsHeat(o, sp)) signs++;
				if (isHeated && best.settled) CHECK(signs > 0, "a heated stone without a sign of heating counts as settled (%d/%d)", st, k);
			}
			Result g = Score(c, {}, {}, Call{ false, c.stone.truth }); CHECK(g.score <= 75 && !g.good, "a guess scores %d", g.score);
			for (int x = 0; x < ClassCount; x++) if (!Same((Class)x, c.stone.truth) && Info((Class)x).species == Info(c.stone.truth).species) { Result w = Score(c, all, {}, Call{ false, (Class)x }); CHECK(w.score == 0, "a wrong name scores %d", w.score); }
			// the right answer always has its button
			CHECK(best.settled ? CanReport(c.stone.truth, (Stage)st) : CanRefer((Stage)st), "the report has no button for %s at bench %d", best.settled ? Info(c.stone.truth).name : "sending it on", st);
			if (!best.settled)
			{	// nobody can prove this stone here. With notes that lean to it, its name is a well-founded suspicion: more than a guess, less than sending it on
				const Result n = Score(c, all, {}, Call{ false, c.stone.truth }); const Opinion& o = n.shown; const bool leans = o.best == c.stone.truth && o.confidence >= 0.8f;
				CHECK(!n.good && n.score < r.score - 15 && n.score >= (leans ? 60 : 30), "an unprovable stone, named, scores %d", n.score);
				if (leans) { suspected++; CHECK(n.headline.find("guess") == std::string::npos && !n.fit.empty(), "notes at %.0f%% are called '%s'", o.confidence * 100, n.headline.c_str()); }
			}
			CHECK(!(r.shown.settled && !r.fit.empty()), "a proved stone is called a suspicion");
			if (best.settled) { Result f = Score(c, all, {}, Call{ true, c.stone.truth }); CHECK(f.score < 50, "needless referral scores %d", f.score); } else refer[st]++;
			if (st == 0) CHECK(best.settled, "training stone %d cannot be settled", k);
		}
	}
	CHECK(suspected > 3, "too few stones that can only be suspected: %d", suspected);
	printf("must be referred: training %d%%, counter %d%%, trade desk %d%%, laboratory %d%%\n", 100 * refer[0] / cases, 100 * refer[1] / cases, 100 * refer[2] / cases, 100 * refer[3] / cases);
	printf("%d checks, %d failed\n", checks, fails);
	return fails ? 1 : 0;
}
