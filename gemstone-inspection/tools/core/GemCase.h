// The job: which stone, what the parcel says, which tools are on the bench, and how a call is marked.
#pragma once
#include "GemStone.h"

namespace Gem
{
enum class Stage { Training = 0, Counter, TradeDesk, Laboratory, Count };
inline const char* Name(Stage s) { static const char* n[] = { "Training", "Counter", "Trade desk", "Laboratory" }; return n[(int)s]; }

inline ToolSet ToolsAt(Stage s)
{
	ToolSet t = Bit(Tool::Microscope) | Bit(Tool::Immersion);   // every bench has the dish of liquid: growth sectors cannot be seen without it
	if (s >= Stage::Counter) t |= Bit(Tool::UVLamp) | Bit(Tool::Afterglow) | Bit(Tool::Magnet) | Bit(Tool::ThermalProbe) | Bit(Tool::Refractometer);
	if (s >= Stage::TradeDesk) t |= Bit(Tool::Polariscope) | Bit(Tool::Dichroscope) | Bit(Tool::Spectroscope) | Bit(Tool::Balance) | Bit(Tool::Conductivity);
	if (s >= Stage::Laboratory) t |= Bit(Tool::DeepUV) | Bit(Tool::Analysis);
	return t;
}
// The same bench, less every instrument that reads alike for all stones of this kind (Tells, in GemEvidence.h).
inline ToolSet ToolsFor(Stage s, Species sp)
{
	ToolSet t = ToolsAt(s); for (int i = 0; i < ToolCount; i++) if (!Tells((Tool)i, sp)) t &= ~Bit((Tool)i);
	return t;
}

// Everything a careful person could learn about this stone with these tools.
inline std::vector<Obs> Obtainable(const Stone& s, ToolSet tools)
{
	std::vector<Obs> r;
	for (Obs o : s.facts) if (tools & Bit(Info(o).tool)) r.push_back(o);
	return r;
}
// The professional answer at this bench: a name, or "refer".
inline Opinion BestAnswer(const Stone& s, ToolSet tools) { return Judge(Info(s.truth).species, Obtainable(s, tools)); }

struct Case
{
	Stone stone; Stage stage = Stage::Training; ToolSet tools = 0;
	Class claim = Class::DiaNatural;      // what the parcel paper says
	std::string sender;
	uint64_t seed = 0;
};

inline bool Same(Class a, Class b) { return a == b || ((a == Class::DiaEarlyHPHT || a == Class::DiaHPHT) && (b == Class::DiaEarlyHPHT || b == Class::DiaHPHT)); }

// A stone is fair when following all the evidence never leads to a confident wrong name.
inline bool Fair(const Stone& s, ToolSet tools) { Opinion a = BestAnswer(s, tools); return !a.settled || a.best == s.truth || (a.eraOpen && Same(a.best, s.truth)); }

inline Case MakeCase(Stage stage, uint64_t seed, int forceProfile = -1)
{
	Rng r(seed * 97 + (int)stage * 31 + 5);
	Case c; c.stage = stage; c.tools = ToolsAt(stage); c.seed = seed;
	const std::vector<Profile>& p = Profiles();
	for (int attempt = 0; attempt < 60; attempt++)
	{
		int pick = forceProfile;
		if (pick < 0)
		{
			// choose the kind first, so rare varieties do not crowd out common ones
			const float draw = r.F(); const Species sp = draw < 0.31f ? Species::Diamond : (draw < 0.54f ? Species::Ruby : (draw < 0.77f ? Species::Emerald : Species::Sapphire));
			std::vector<Class> cls; for (int i = 0; i < ClassCount; i++) if (Info((Class)i).species == sp) cls.push_back((Class)i);
			Class k = cls[r.Int(0, (int)cls.size() - 1)];
			float x = r.F(), sum = 0; for (const Profile& q : p) if (q.cls == k) sum += q.share;
			x *= sum; for (int i = 0; i < (int)p.size(); i++) if (p[i].cls == k) { x -= p[i].share; if (x <= 0) { pick = i; break; } }
			if (pick < 0) continue;
		}
		c.stone = Generate(pick, r.Next()); c.tools = ToolsFor(stage, Info(c.stone.truth).species);
		if (!Fair(c.stone, c.tools)) continue;
		// beginners get stones that can be named; later about one in four or more has to be referred; the laboratory has nobody to send a stone to
		if ((stage == Stage::Training || stage == Stage::Laboratory) && forceProfile < 0 && !BestAnswer(c.stone, c.tools).settled) continue;
		break;
	}
	// what the sender says: usually flattering, sometimes true
	const Class t = c.stone.truth; c.claim = r.Chance(0.45f) ? t : Flattering(Info(t).species);
	static const char* who[] = { "Estate of a widow in Antwerp", "Pawnbroker, no questions please", "Online buyer, wants a refund", "Auction house, lot 214", "Mine-direct parcel, no papers", "A jeweller with a nervous customer", "Insurance claim, stone re-examined", "Museum drawer, label missing", "Engagement ring, taken from its setting", "Dealer at the Tucson show" };
	c.sender = who[r.Int(0, 9)];
	return c;
}

// ------------------------------------------------------------------ what a report can say
// Only a laboratory can prove CVD growth, so only there does a report have a button for it. Everywhere else such a stone is sent on, and a laboratory has nowhere to send it.
inline bool CanReport(Class k, Stage bench) { return k != Class::DiaCVD || bench == Stage::Laboratory; }
inline bool CanRefer(Stage bench) { return bench != Stage::Laboratory; }
static const char* const CvdNote = "Modern CVD cannot be proved at this bench. If you suspect it, send the stone to a laboratory.";

// ------------------------------------------------------------------ marking
struct Mark { int feature = -1; Obs called = Obs::Count; Obs truth = Obs::Count; };   // a note made at the microscope
struct Call { bool refer = false; Class named = Class::DiaNatural; };

struct Result
{
	int score = 0; bool good = false;
	Opinion possible, shown;               // what the bench could show, and what the player's notes show
	std::vector<Obs> missed;               // useful, obtainable, and not recorded
	std::vector<Mark> wrong;               // notes that named the wrong thing
	std::string headline, detail;
	std::string fit;                       // why a high share under "what your notes show" is no proof. Empty when it is, or when no share is high
	std::string heat;                      // heated or natural: what the choice rests on. Empty when that was not the question
};

// notes: correct observations. wrong: misnamed ones.
inline Result Score(const Case& c, const std::vector<Obs>& notes, const std::vector<Mark>& wrong, const Call& call)
{
	Result r; r.wrong = wrong;
	const Species sp = Info(c.stone.truth).species;
	std::vector<Obs> all = Obtainable(c.stone, c.tools), good;
	for (Obs o : notes) if (std::find(all.begin(), all.end(), o) != all.end() && std::find(good.begin(), good.end(), o) == good.end()) good.push_back(o);
	r.possible = Judge(sp, all); r.shown = Judge(sp, good);
	for (Obs o : all) if (Info(o).weight != Weight::Consistent && std::find(good.begin(), good.end(), o) == good.end()) r.missed.push_back(o);
	const Class t = c.stone.truth;
	const bool right = !call.refer && call.named == t, nearly = !call.refer && !right && Same(call.named, t);
	// notes prove a stone only when they point to this one: a heated ruby is not proved by notes that say "no indications of heating"
	const bool proved = r.shown.settled && (r.shown.best == t || (r.shown.eraOpen && Same(r.shown.best, t)));
	// the notes lean clearly to this stone, though nobody could prove it here: a well-founded suspicion, not a guess
	const bool backed = Same(r.shown.best, t) && (r.shown.confidence >= 0.8f || r.shown.eraOpen);
	int s = 0;
	if (r.possible.settled)
	{
		if (right || (nearly && r.possible.eraOpen))
		{
			s = proved ? 92 : 55 + (int)(20 * r.shown.confidence * (Same(r.shown.best, t) ? 1 : 0));
			r.headline = proved ? "Right, and your notes prove it." : "Right, but your notes do not prove it yet.";
			r.good = proved;
		}
		else if (nearly) { s = 45; r.headline = "Right about HPHT growth, wrong about the era."; }
		else if (call.refer) { s = proved ? 25 : 40; r.headline = proved ? "You had enough to name it." : "Cautious, but this stone could be settled here."; }
		else { s = 0; r.headline = "Wrong."; }
	}
	else
	{
		if (call.refer) { s = 88 + std::min(6, 2 * (int)good.size()); r.headline = "Right to send it on. This bench cannot settle it."; r.good = true; }
		else if (right && backed) { s = 65; r.headline = "Right, but this bench cannot prove it."; }
		else if (nearly && backed) { s = 45; r.headline = "Right about HPHT growth, but this bench cannot prove it."; }
		else if (right || nearly) { s = 30; r.headline = "A lucky guess. Your notes do not show it."; }
		else { s = 0; r.headline = "Wrong, and the evidence here could not have settled it."; }
	}
	if (s >= 80 && wrong.empty()) s += 8 - (s >= 94 ? 2 : 0);
	s -= 6 * (int)wrong.size();
	r.score = std::max(0, std::min(100, s));
	r.detail = std::string("The stone: ") + Profiles()[c.stone.profile].name + ".";
	if (!r.possible.settled)
	{
		if ((right || nearly) && backed) r.detail += " Your notes point to it, but a report needs proof.";
		r.detail += std::string(" ") + r.possible.why;
		if (!call.refer) r.detail += " Full marks here: 'Send to a laboratory'.";
	}
	else if (!proved && (right || nearly)) r.detail += std::string(" ") + (r.shown.settled ? "What you wrote down points to another stone." : r.shown.why);
	if (!r.shown.settled && r.shown.confidence >= 0.8f) r.fit = "A share says how well a stone fits your notes, compared with the other stones in this game. A high share is a strong suspicion, not proof.";
	const bool heated = t == Class::RubyHeated || t == Class::SapHeated, unheated = t == Class::RubyNatural || t == Class::SapNatural;
	if (heated || unheated || (!call.refer && (call.named == Class::RubyHeated || call.named == Class::SapHeated)))
	{
		std::string signs; for (Obs o : all) if (ShowsHeat(o, sp)) { if (!signs.empty()) signs += "; "; signs += Info(o).name; }
		r.heat = "'Heated' needs at least one sign of heating. A natural stone that shows none is reported as 'Natural', which means no indications of heating: gentle heating can leave no trace. ";
		if (signs.empty()) r.heat += "This bench shows no sign of heating in this stone.";
		else { r.heat += heated ? "Signs of heating in this stone: " : "In this stone something can come from heating, but does not prove it: "; r.heat += signs; r.heat += "."; }
	}
	return r;
}

// Can the player tell what this is, looking at it this way? Empty string means yes; otherwise the reason why not.
inline std::string CannotName(Obs o, const View& v, float mag, float blur, float fieldHalf)
{
	const ObsInfo& i = Info(o);
	if (v.crossed || v.lamp != Lamp::None) return "Go back to ordinary light to name what you see.";
	if (!(i.lights & (1 << (int)v.light))) return "Something is there, but not in this light. Try another.";
	if (mag < i.minMag) return "Too small at this magnification.";
	if (blur > fieldHalf * 0.07f) return "Out of focus. Bring it sharp first.";
	return "";
}
}
