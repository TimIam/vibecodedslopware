// The whole game apart from drawing it: the microscope's controls, the instruments, the notebook, the lessons,
// marking and progress. The Unreal side only shows this and passes input to it, so a test can play it too.
#pragma once
#include "GemCase.h"
#include "GemTexts.h"
#include "GemReport.h"
#include "GemMake.h"
#include <functional>

namespace Gem
{
struct Note { Obs obs = Obs::Count; bool right = false; Obs truth = Obs::Count; int feature = -1; View view; float mag = 30; Tool tool = Tool::Microscope; };

struct Lesson
{
	const char* title; const char* profile; std::vector<Obs> must; Stage tools; bool refer;
	const char* brief;       // on the parcel paper
	const char* teacher;     // what to do
	const char* after;       // what it showed
};
inline const std::vector<Lesson>& Lessons()
{
	static const std::vector<Lesson> t = {
	{ "Natural diamond", "nat_ia", { Obs::ColouredCrystal }, Stage::Counter, false,
	  "A natural diamond from the reference collection.",
	  "Start in darkfield: the stone goes dark and whatever is inside it lights up. Drag to tilt the stone, roll the wheel to focus down through it. Somewhere there is a small crystal with a colour of its own, red, orange or green. Bring it sharp, click it and say what it is.",
	  "Garnet and diopside come from the rock a diamond grew in. No laboratory puts them there, so one coloured crystal proves a natural stone." },
	{ "Early lab-grown diamond", "early_debeers", { Obs::GrowthSectors, Obs::MetalFlux }, Stage::TradeDesk, false,
	  "Made under high pressure and temperature in the 1980s. Yellow, like most of its time.",
	  "Two things to find. Put the stone in the immersion cell under diffused light and look straight down through the table for a pale square with a thin dark outline. Then go back to darkfield and look for metal: grey, rounded, shiny where the light catches it.",
	  "The crystal grew outwards from a seed as a cube and an octahedron at once, and each kind of face took up nitrogen differently. That leaves the cross. The metal is left over from the melt it grew in." },
	{ "Modern HPHT", "hpht_included", { Obs::MetalFlux, Obs::SwYellowGreen, Obs::GlowLong }, Stage::TradeDesk, false,
	  "Pressure-grown in the last few years. Colourless.",
	  "Colourless stones seldom show growth sectors. Find the metal first. Then use the ultraviolet lamps: little or nothing under long wave, more under short wave, the reverse of a natural stone. Switch the lamp off and watch for half a minute. This one keeps its colour as it fades. Others turn from blue to orange.",
	  "Metal, a short-wave glow stronger than the long-wave one, and a long afterglow: three independent signs of HPHT growth. Any one alone would be only a suspicion. Some stones of this kind look dark under both lamps and glow only once the lamp is off." },
	{ "Modern CVD", "cvd_treated", { Obs::DeepStriations }, Stage::Laboratory, false,
	  "Grown from gas, layer by layer, then heated to improve its colour.",
	  "Go over it at the microscope if you like: there may be nothing, or a few black specks that a natural stone could have as well. The polariscope shows weak or cross-hatched strain. The afterglow is usually nothing at all. None of that is proof. Now use the deep-ultraviolet imager and turn the stone over to its pavilion.",
	  "The fine parallel lines are where each layer grew on the last. Only a laboratory instrument shows them. A long afterglow would have spoken for HPHT and not for CVD. At an ordinary bench the honest answer for a stone like this is to send it on." },
	{ "Natural ruby", "@ruby_natural", { Obs::SilkLong, Obs::NaturalCrystal, Obs::NoFiller }, Stage::TradeDesk, false,
	  "Unheated, from the reference collection.",
	  "Swing the fibre light round the stone and tilt it a little at a time. At one angle fine needles flash in three directions, sixty degrees apart. That is rutile silk. Then look for small crystals with sharp, clean outlines. Last, switch to overhead light, see that no crack holds a filler, and write that down too.",
	  "Long unbroken needles dissolve in the furnace, so silk like this speaks for a natural stone that was never strongly heated. The crystal makes it a second, independent sign. Neither rules out glass in a crack: that is why you looked for it." },
	{ "Laser-sintered ruby", "@ruby_laser", { Obs::PoreLayer, Obs::GrainMosaic }, Stage::TradeDesk, false,
	  "Laboratory ceramic: ruby powder fused by a laser, one thin layer on another.",
	  "Nobody cuts this material: it is a rough little slab, just as it left the machine. Lower it into the immersion cell, where its dull skin stops hiding what is inside, tilt it until you look along the layers and focus through them. The body never comes clear, because it is thousands of small grains and not one crystal, and flat sheets of pores lie a few tenths of a millimetre apart.",
	  "This material is known from research papers, not from the jewellery trade. We found no report of it being sold as a gem. The name is sometimes used loosely for other things: flame-fusion ruby, lead-glass filled ruby, or old reconstructed ruby. Each looks quite different under the microscope." },
	{ "When to stop", "hpht_clean", {}, Stage::Counter, true,
	  "A colourless stone with nothing inside. The sender wants a yes or no.",
	  "Look as long as you like, and use every instrument on this bench. If nothing you find settles it, say so. Choose 'Send to a laboratory'.",
	  "A clean, colourless stone can be natural, pressure-grown or gas-grown. Guessing right would still have been a guess. Sending it on is a full answer, and it scores as one." },
	{ "Natural emerald", "em_colombia", { Obs::ThreePhase, Obs::NaturalCrystal, Obs::NoFiller }, Stage::TradeDesk, false,
	  "From the reference collection. Colombian type, never filled.",
	  "Emeralds are seldom clean. Look for flat, jagged hollows with a square crystal and a round bubble inside, then for a crystal with clean faces. Last, use overhead light and check that no crack holds a filler. Most emeralds have one.",
	  "Liquid, crystal and gas trapped together point to nature. The jagged shape is famous from Colombia, but Afghan, Chinese and Zambian stones can hold the like, so it is not a certificate of origin." },
	{ "Filled emerald", "em_resin", { Obs::FilledFracture, Obs::FlatBubble }, Stage::TradeDesk, false,
	  "A natural emerald with cracks filled to hide them.",
	  "Look for a crack that is oddly faint, and rock the stone. In darkfield a resin can flash orange, in brightfield blue. Then find flat bubbles trapped in the same crack.",
	  "About nine emeralds in ten that reached one laboratory were filled. You can say filled, never oil or resin: that takes infrared or Raman. And no flash does not mean no filler, because oil gives none." },
	{ "Hydrothermal emerald", "em_russian", { Obs::ChevronGrowth }, Stage::TradeDesk, false,
	  "Grown in Russia from hot water under pressure.",
	  "Try the refractometer and the balance first: both read like a natural stone. Then put it in the immersion cell under diffused light, and turn it until the colour bands step up and down like roof tiles.",
	  "The growth layers climb across tilted columns, and that gives the zigzag. No natural emerald in the studies showed it. Later Russian stones may not either, and then only a laboratory can tell." },
	{ "Natural sapphire", "sap_marble", { Obs::CarbonicCavity, Obs::SilkLong, Obs::NoFiller }, Stage::TradeDesk, false,
	  "Unheated, from the reference collection.",
	  "Find a small hollow with crystal faces and a round bubble in it. Then swing the fibre light until long needles flash in three directions. Check the surface for filled cracks as well.",
	  "The hollow holds liquid carbon dioxide. One like it burst at only 270 C, so an unbroken one proves the stone was never heated. Silk alone would only rule out high heat." },
	{ "Flame-fusion sapphire", "sap_verneuil", { Obs::CurvedStriae, Obs::SwCurved }, Stage::TradeDesk, false,
	  "Synthetic, melted from powder in a flame.",
	  "Diffused light or the immersion cell. Look for broad, soft bands that bend, not the fine grooves of a ruby. Then use the short-wave lamp and look for the same curve in the glow.",
	  "A chalky glow alone proves nothing: heated natural stones have it too, in straight zones. The curve is the proof. Fingerprints are not proof of nature either, because they can be made in stones like this." },
	{ "Diffused with titanium", "sap_titanium", { Obs::ColourSkin }, Stage::TradeDesk, false,
	  "A pale sapphire whose colour was baked into its skin.",
	  "In air it looks like any good blue stone. Lower it into the immersion cell under diffused light. The body goes pale, and the girdle and facet edges stand out as if drawn in blue ink.",
	  "The colour is a few tenths of a millimetre deep and follows the cut, not the crystal. The refractometer, the balance and the lamps all read as they do for a natural stone." },
	{ "Beryllium", "sap_beryllium", {}, Stage::TradeDesk, true,
	  "A bright yellow or orange sapphire. The sender says: only heated, like all of them.",
	  "Use the whole bench. You may find signs of great heat. Ask yourself whether anything here can show what else was in the furnace. If not, say so and choose 'Send to a laboratory'.",
	  "Beryllium goes right through the stone and leaves no edge in more than nine yellow stones out of ten. Only a laboratory can measure it. Extreme heat is a reason to send the stone on, not an answer." } };
	return t;
}

struct Progress
{
	int lessonsDone = 0;             // bit per lesson
	int unlocked = 0;                // highest stage open
	int casesAt[4] = { 0, 0, 0, 0 }, goodAt[4] = { 0, 0, 0, 0 };
	int streak = 0, bestStreak = 0; int points = 0;
	int seen[ClassCount] = { 0 }, right[ClassCount] = { 0 };
	uint32_t nextSeed = 1;
	// sound reports at this bench that open the next one: each bench asks for twice as many as the one before
	static int Needed(int stage = 0) { return 3 << stage; }
};

enum class Mode { Lesson = 0, Case, Practice, Create };

class Session
{
public:
	Case c; Mode mode = Mode::Case; int lesson = -1;
	Progress progress;
	// ---- the bench
	Tool tool = Tool::Microscope;
	View scope;                          // the microscope as the player left it
	float mag = 20, brightness = 1, wheel = 0.5f;     // wheel: which way fine focus last moved, for the readout
	Lamp lamp = Lamp::LongWave; float lampSeconds = 0, polar = 0, dichro = 0.4f, gemTurn = 1.2f, stop = 1;   // gemTurn: the stone on the refractometer
	float eye = 0;                       // stereoscope: how far this eye looks in from the side, in radians, right eye above zero
	std::vector<Note> notes; int hints = 0; bool done = false; Result result; bool opened = false;
	std::vector<Obs> tried;              // hints already given
	int version = 0;                     // goes up whenever the picture changes

	const Stone& stone() const { return c.stone; }
	bool HasTool(Tool t) const { return (c.tools & Bit(t)) != 0; }

	// ------------------------------------------------------------ starting
	void Reset()
	{
		tool = Tool::Microscope; notes.clear(); tried.clear(); hints = 0; done = false; result = Result(); lamp = Lamp::LongWave; lampSeconds = 0; polar = 0; dichro = 0.25f; gemTurn = 1.2f; stop = 1; brightness = 1;
		HomeView(); opened = true;
	}
	void HomeView() { scope = View(); SetRotation(scope, 0.2f, 0, 0); mag = 40; while (mag > 10 && FieldAt(mag) < std::max(c.stone.cut.rx * 1.22f, c.stone.cut.reach * 1.08f)) mag -= 0.5f; scope.focus = c.stone.cut.top; scope.azimuth = 0.9f; scope.elevation = 0.8f; version++; }
	// For the first screen: the whole stone with room round it, and the lens stopped down so that all of it is sharp.
	void ShowOff() { HomeView(); scope.light = Light::Diffuse; mag *= 0.7f; stop = 0.12f; scope.focus = c.stone.cut.top * 0.4f; Turn(0.12f, 0.16f, 0.2f); }
	void StartCase(Stage st, uint64_t seed) { mode = Mode::Case; lesson = -1; c = MakeCase(st, seed); Reset(); }
	void StartNextCase(Stage st) { StartCase(st, progress.nextSeed++); }
	static int ProfileNamed(const std::string& key) { const auto& p = Profiles(); for (int i = 0; i < (int)p.size(); i++) if (key == p[i].key) return i; return -1; }
	static int ProfileOf(Class k, Rng& r)
	{
		float sum = 0; for (const Profile& q : Profiles()) if (q.cls == k) sum += q.share;
		float x = r.F() * sum; const auto& p = Profiles(); int last = 0;
		for (int i = 0; i < (int)p.size(); i++) if (p[i].cls == k) { last = i; x -= p[i].share; if (x <= 0) break; }
		return last;
	}
	void StartLesson(int n)
	{
		const Lesson& l = Lessons()[n]; mode = Mode::Lesson; lesson = n; std::string key = l.profile;
		for (int k = 0; k < 3000; k++)
		{
			Rng r(k * 977 + n * 31 + 7); int p = -1;
			if (key[0] == '@') { for (int i = 0; i < ClassCount; i++) if (key.substr(1) == Info((Class)i).key) p = ProfileOf((Class)i, r); } else p = ProfileNamed(key);
			c = Case(); c.stage = l.tools; c.seed = k; c.stone = Generate(p, r.Next()); c.tools = ToolsFor(l.tools, Info(c.stone.truth).species);
			bool ok = Fair(c.stone, c.tools); for (Obs o : l.must) ok = ok && c.stone.Has(o);
			// and what the lesson asks for has to be enough by itself
			if (ok && !l.refer) { std::vector<Obs> told = l.must; for (Obs o : c.stone.facts) if (OnPaper(o)) told.push_back(o); ok = Judge(Info(c.stone.truth).species, told).settled; }
			if (ok && BestAnswer(c.stone, c.tools).settled != l.refer) break;
		}
		c.claim = c.stone.truth; c.sender = "Reference collection"; Reset();
	}
	void StartPractice(Class k, uint64_t seed)
	{
		mode = Mode::Practice; lesson = -1; Rng r(seed * 53 + (int)k); c = Case(); c.stage = Stage::Laboratory; c.tools = ToolsFor(Stage::Laboratory, Info(k).species); c.seed = seed;
		const int p = ProfileOf(k, r); c.stone = Generate(p, r.Next()); c.claim = k; c.sender = "Reference collection"; Reset();
	}

	// ------------------------------------------------------------ a stone made to order
	Making make; int held = -1;          // held: the thing in the stone that is being moved, an index into make.things
	void StartCreate(int profile, uint64_t seed)
	{
		mode = Mode::Create; lesson = -1; held = -1; make = Making::Usual(profile, seed); c = Case(); c.stage = Stage::Laboratory; c.seed = seed; c.sender = "Your own design"; Rebuild(true); Reset();
	}
	// After any change to `make`. fresh: another cut or size, so the microscope starts over too.
	void Rebuild(bool fresh)
	{
		const Obs was = held >= 0 ? make.things[held].obs : Obs::Count; const int n = held >= 0 ? make.things[held].n : 0; held = -1;
		c.stone = make.Build(); c.claim = c.stone.truth; c.tools = ToolsFor(Stage::Laboratory, species());
		for (int i = 0; i < (int)make.things.size(); i++) if (was != Obs::Count && make.things[i].obs == was && make.things[i].n == n) held = i;
		if (fresh) HomeView(); else version++;
	}
	// The thing at this point of the eyepiece, seen directly and not as a reflection. -1: none.
	int ThingAt(float px, float py) const { const Pick k = PickRay(SceneData(), px, py, 0); return k.inclusion < 0 ? -1 : make.ThingOf(k.inclusion); }
	// Moves the held thing: dx, dy in half fields across the picture, dz in mm towards the lens. True when it could go all the way.
	bool MoveHeld(float dx, float dy, float dz)
	{
		if (held < 0) return false; const float f = FieldAt(mag); const Vec3 d = scope.row0 * (dx * f) + scope.row1 * (dy * f) + scope.row2 * dz, was = make.things[held].at;
		const bool whole = make.Move(c.stone, held, was + d); version++;
		scope.focus += Dot(scope.row2, make.things[held].at - was) / c.stone.optics.index.y; return whole;      // stays as sharp as it was: depth looks shallower from above
	}
	void PutBack() { if (held < 0) return; const Thing t = make.things[held]; auto& m = make.moved; for (size_t i = 0; i < m.size(); i++) if (m[i].obs == t.obs && m[i].n == t.n) { m.erase(m.begin() + i); break; } Rebuild(false); }
	// Turns the microscope to one thing. False: it cannot be seen from any side, so the stone lies in the immersion cell instead.
	bool FindThing(int i)
	{
		if (i < 0 || i >= (int)make.things.size()) return false; Stone t = c.stone; const Obs o = make.things[i].obs; held = i;
		t.features.assign(1, Feature{ o, Sight() }); for (size_t k = 0; k < t.inclusions.size(); k++) t.inclusions[k].feature = make.ThingOf((int)k) == i ? 0 : -1;
		FindSights(t); if (o != Obs::ColourSheet && t.features[0].sight.found) { Look(t.features[0].sight); return true; }
		Sight g = SideOn(c.stone); if (o != Obs::ColourSheet) { g.yaw = 0.2f; g.pitch = 0; View v = ViewFrom(g); const Vec3 p = make.things[i].at; g.x = Dot(v.row0, p); g.y = Dot(v.row1, p); g.focus = Dot(v.row2, p); g.mag = 40; }
		Look(g); return false;
	}

	// ------------------------------------------------------------ microscope controls. dx, dy in fractions of the field
	void Turn(float dx, float dy, float spin)
	{
		// tilt about the screen's axes, spin about the line of sight: small rotations applied in world space
		const float a = -dy * 1.8f, b = dx * 1.8f;
		auto rot = [&](Vec3& x, Vec3& y, float t) { Vec3 p = x * std::cos(t) - y * std::sin(t), q = x * std::sin(t) + y * std::cos(t); x = p; y = q; };
		rot(scope.row1, scope.row2, a); rot(scope.row2, scope.row0, b); rot(scope.row0, scope.row1, spin);
		scope.row0 = Normalize(scope.row0); scope.row1 = Normalize(scope.row1 - scope.row0 * Dot(scope.row0, scope.row1)); scope.row2 = Cross(scope.row0, scope.row1);
		version++;
	}
	void Pan(float dx, float dy)
	{
		const float lim = c.stone.cut.rx * 1.1f; scope.panX = std::max(-lim, std::min(lim, scope.panX - dx * FieldAt(mag))); scope.panY = std::max(-lim, std::min(lim, scope.panY - dy * FieldAt(mag))); version++;
	}
	void Focus(float clicks) { const float lim = c.stone.cut.rx * 1.2f; scope.focus = std::max(-lim, std::min(lim, scope.focus + clicks * 0.018f * FieldAt(mag))); version++; }
	// zoom towards a point of the picture, so that what is under the pointer stays there
	void Zoom(float factor, float px = 0, float py = 0)
	{
		const float f0 = FieldAt(mag); mag = std::max(10.0f, std::min(120.0f, mag * factor)); const float f1 = FieldAt(mag);
		scope.panX += px * (f0 - f1); scope.panY += py * (f0 - f1); version++;
	}
	void SetLight(Light l) { scope.light = l; if (l == Light::Overhead) scope.elevation = std::max(scope.elevation, 0.9f); version++; }
	void MoveLamp(float az, float el) { scope.azimuth += az; scope.elevation = std::max(0.15f, std::min(1.35f, scope.elevation + el)); version++; }
	void SetImmersion(bool on) { scope.immersion = on; version++; }
	void Flip() { Turn(3.14159265f / 1.8f, 0, 0); }
	void SetTool(Tool t) { if (HasTool(t) && t != tool) { tool = t; if (t == Tool::Afterglow) { lamp = Lamp::ShortWave; lampSeconds = 0; } if (t == Tool::UVLamp) lamp = Lamp::LongWave; version++; } }
	void SetLamp(Lamp l) { lamp = l; lampSeconds = 0; version++; }
	void Look(const Sight& g) { if (!g.found) return; tool = Tool::Microscope; const View v = ViewFrom(g); const float az = scope.azimuth, el = scope.elevation; scope = v; mag = g.mag; if (v.light != Light::Fiber && v.light != Light::Overhead) { scope.azimuth = az; scope.elevation = el; } version++; }

	// time only matters for the afterglow
	void Tick(float seconds) { if (tool == Tool::Afterglow && lamp == Lamp::Afterglow) { lampSeconds += seconds; if (c.stone.optics.phosSeconds > 0 && lampSeconds < 180) version++; } }

	static bool Pictured(Tool t) { return t == Tool::Microscope || t == Tool::Immersion || t == Tool::Polariscope || t == Tool::UVLamp || t == Tool::Afterglow || t == Tool::DeepUV; }

	// ------------------------------------------------------------ what the eyepiece shows
	View CurrentView() const
	{
		View v = scope; v.field = FieldAt(mag); v.aperture = ApertureAt(mag) * stop; v.intensity = 1; v.lamp = Lamp::None; v.crossed = false;
		if (tool == Tool::Polariscope) { v.light = Light::Brightfield; v.iris = 0.5f; v.crossed = true; v.polar = polar; v.immersion = false; }
		if (tool == Tool::UVLamp || tool == Tool::Afterglow) { v.lamp = lamp; v.lampSeconds = lampSeconds; v.immersion = false; }
		if (tool == Tool::DeepUV) { v.lamp = Lamp::DeepUV; v.immersion = false; }
		if (eye != 0)
		{
			// the stone turned a little about the upright axis, round the point in focus at the middle of the field: that point falls on the same place for both eyes
			const float k = std::cos(eye), m = std::sin(eye); v.row0 = scope.row0 * k - scope.row2 * m; v.row2 = scope.row0 * m + scope.row2 * k;
			v.panX = scope.panX * k - scope.focus * m; v.focus = scope.panX * m + scope.focus * k;
		}
		return v;
	}
	float Exposure() const
	{
		static const float usual[SpeciesCount] = { 1.15f, 1.5f, 1.5f, 2.2f }; float e = usual[(int)species()];
		if (scope.immersion && tool == Tool::Microscope) e = 0.85f;
		if (tool == Tool::Polariscope) e = 4.0f;
		// a glow is judged by its strength, so the picture's brightness has no say here
		if (tool == Tool::UVLamp || tool == Tool::Afterglow) return 1.8f;
		if (tool == Tool::DeepUV) return 1.2f;
		return e * brightness;
	}
	std::vector<Vec4> SceneData() const { const View v = CurrentView(); return Pack(c.stone.cut, OpticsFor(c.stone, v), c.stone.inclusions, v); }

	// ------------------------------------------------------------ the notebook
	Species species() const { return Info(c.stone.truth).species; }
	// what may be written down with this tool: everything any stone of this species could show
	std::vector<Obs> Options(Kind kind, Tool t, Lamp l = Lamp::None) const
	{
		std::vector<Obs> r;
		for (int i = 0; i < ObsCount; i++)
		{
			const Obs o = (Obs)i; const ObsInfo& f = Info(o); if (f.kind != kind || f.tool != t) continue;
			if (OnPaper(o)) continue;
			if (t == Tool::UVLamp) { if (IsLongWave(o) != (l == Lamp::LongWave)) continue; }
			if (Can(species(), o)) r.push_back(o);
		}
		return r;
	}
	bool Noted(Obs o) const { for (const Note& n : notes) if (n.obs == o) return true; return false; }

	// Point at (px,py) in the eyepiece, -1..1.
	Pick PickAt(float px, float py) const { return PickRay(SceneData(), px, py); }

	// "That is a ..." Empty string: written down. Otherwise why it cannot be.
	std::string NameAt(float px, float py, Obs o)
	{
		if (tool != Tool::Microscope) return "Go back to the microscope to name what is inside.";
		const Pick k = PickAt(px, py);
		if (!k.stone) return "That is not the stone.";
		if (k.inclusion < 0) return "Nothing there but stone. Aim at the thing itself.";
		const int f = c.stone.inclusions[k.inclusion].feature; const Obs truth = c.stone.features[f].obs;
		const View v = CurrentView(); std::string no = CannotName(truth, v, mag, k.blur, v.field);
		if (!no.empty()) return no;
		for (Note& n : notes) if (n.feature == f) { n.obs = o; n.right = o == truth; n.view = v; n.mag = mag; return ""; }    // changed your mind
		Put(o, o == truth, truth, f); return "";
	}
	std::string NameWhole(Obs o)
	{
		if (tool != Tool::Microscope) return "Go back to the microscope for this.";
		const View v = CurrentView(); const ObsInfo& i = Info(o);
		if (!(i.lights & (1 << (int)v.light))) return "You cannot tell in this light. Try another.";
		if (o == Obs::FacetDoubling && mag < i.minMag) return "Too small at this magnification.";
		if (Noted(o)) return "Already in the notebook.";
		Put(o, c.stone.Has(o), c.stone.Has(o) ? o : Obs::Count, -1); return "";
	}
	std::string Read(Obs o)
	{
		const ObsInfo& i = Info(o); if (i.tool != tool) return "Wrong instrument.";
		if (tool == Tool::UVLamp && lamp != (IsLongWave(o) ? Lamp::LongWave : Lamp::ShortWave)) return "Switch to the other lamp first.";
		if (tool == Tool::Afterglow && lamp != Lamp::Afterglow && o != Obs::GlowNone) return "Switch the lamp off first, and watch.";
		// one reading per scale: a new one replaces the old
		for (size_t k = 0; k < notes.size(); k++) if (SameScale(notes[k].obs, o)) { notes.erase(notes.begin() + k); break; }
		Obs truth = o; if (!c.stone.Has(o)) for (Obs t : c.stone.facts) if (SameScale(t, o)) truth = t;
		Put(o, c.stone.Has(o), truth, -1); return "";
	}
	static bool SameScale(Obs a, Obs b)
	{
		if (Info(a).kind != Kind::Reading || Info(b).kind != Kind::Reading || Info(a).tool != Info(b).tool) return false;
		if (Info(a).tool == Tool::UVLamp) return IsLongWave(a) == IsLongWave(b);
		return true;
	}
	// instruments that give a figure or a yes/no fill in their own line
	Obs AutoReading(Tool t) const { for (Obs o : c.stone.facts) if (Info(o).tool == t && Info(o).kind == Kind::Reading) return o; return Obs::Count; }
	void Remove(size_t n) { if (n < notes.size()) notes.erase(notes.begin() + n); }

	// ------------------------------------------------------------ help
	// Turns to the most useful thing not yet found, without naming it.
	std::string Hint()
	{
		Obs best = Obs::Count; int top = -1;
		for (Obs o : Obtainable(c.stone, c.tools))
		{
			if (Noted(o) || std::find(tried.begin(), tried.end(), o) != tried.end()) continue;
			const int w = (int)Info(o).weight * 2 + (Info(o).kind == Kind::Pick ? 1 : 0); if (Info(o).weight != Weight::Consistent && w > top) { top = w; best = o; }
		}
		if (best == Obs::Count) return "There is nothing more here that would change the answer.";
		hints++; tried.push_back(best);
		if (Info(best).kind == Kind::Reading) { SetTool(Info(best).tool); return std::string("Try the ") + Name(Info(best).tool) + "."; }
		Look(SightFor(c.stone, best, HasTool(Tool::Immersion)));
		return Info(best).kind == Kind::Whole ? "Look at the stone as a whole, in this light." : "Look at the middle of the field.";
	}
	void ShowMe(Obs o)
	{
		if (Info(o).kind == Kind::Reading) { if (HasTool(Info(o).tool)) { SetTool(Info(o).tool); if (Info(o).tool == Tool::UVLamp) SetLamp(IsLongWave(o) ? Lamp::LongWave : Lamp::ShortWave); if (Info(o).tool == Tool::DeepUV && o == Obs::DeepStriations) { HomeView(); Flip(); } } }
		else Look(SightFor(c.stone, o, HasTool(Tool::Immersion)));
	}

	// Writes down exactly these things, each with the instrument and light it needs, as a player who does what a lesson says. Empty: all written down.
	std::string NoteOnly(const std::vector<Obs>& list)
	{
		for (Obs o : list)
		{
			ShowMe(o); std::string no; const ObsInfo& i = Info(o);
			if (i.kind == Kind::Reading) { if (i.tool == Tool::Afterglow) { SetLamp(Lamp::Afterglow); Tick(2); } no = Read(o); }
			else no = i.kind == Kind::Pick ? NameAt(0, 0, o) : NameWhole(o);
			if (!no.empty()) return std::string(i.key) + ": " + no;
		}
		return "";
	}

	// ------------------------------------------------------------ the call
	std::vector<Obs> GoodNotes() const
	{
		std::vector<Obs> r; for (const Note& n : notes) if (n.right) r.push_back(n.obs);
		for (Obs o : c.stone.facts) if (OnPaper(o)) r.push_back(o);          // on the parcel paper for everyone
		return r;
	}
	const Result& Submit(const Call& call)
	{
		if (done) return result;
		std::vector<Mark> wrong; for (const Note& n : notes) if (!n.right) { Mark m; m.feature = n.feature; m.called = n.obs; m.truth = n.truth; wrong.push_back(m); }
		result = Score(c, GoodNotes(), wrong, call);
		if (hints > 0 && mode == Mode::Case) result.score = std::max(0, result.score - 5 * hints);
		done = true;
		if (mode == Mode::Lesson && result.good) progress.lessonsDone |= 1 << lesson;
		if (mode == Mode::Case)
		{
			const int s = (int)c.stage; Progress& p = progress; p.casesAt[s]++; p.points += result.score; p.seen[(int)c.stone.truth]++;
			if (result.good) { p.goodAt[s]++; p.right[(int)c.stone.truth]++; p.streak++; p.bestStreak = std::max(p.bestStreak, p.streak); } else p.streak = 0;
			if (s == p.unlocked && s < 3 && p.goodAt[s] >= Progress::Needed(s)) p.unlocked = s + 1;
		}
		return result;
	}

	// ------------------------------------------------------------ instrument dials
	// Text for the instruments that are read rather than looked through.
	std::string Dial(Tool t) const
	{
		char b[200]; const Stone& s = c.stone;
		switch (t)
		{
		case Tool::ThermalProbe: return s.Has(Obs::ThermalDiamond) ? "DIAMOND" : "NOT DIAMOND";
		case Tool::Conductivity: return s.Has(Obs::ConductSome) ? "CONDUCTS" : "NO READING";
		case Tool::Magnet: return s.Has(Obs::MagnetPull) ? "The hanging stone swings over and follows the magnet." : "The hanging stone does not move.";
		case Tool::Balance:
		{
			const float air = s.carat * 0.2f, water = air * (1 - 1 / s.sg);
			snprintf(b, sizeof(b), "In air %.4f g    In water %.4f g\nSpecific gravity %.2f", air, water, s.sg);
			return std::string(b) + (s.Has(Obs::SgPorous) ? "\nThe reading creeps up as the stone soaks." : "");
		}
		case Tool::Refractometer:
		{
			const Edges e = Refraction(); if (!e.any) return "No edge from the stone. The one at 1.81 belongs to the contact liquid.";
			if (e.smear > 0) { snprintf(b, sizeof(b), "A smeared shadow near %.2f", e.fixed); return b; }
			if (e.two && std::fabs(e.fixed - e.moving) >= 0.0008f) snprintf(b, sizeof(b), "Two edges: %.3f and %.3f", std::max(e.fixed, e.moving), std::min(e.fixed, e.moving)); else snprintf(b, sizeof(b), "One edge: %.3f", e.fixed);
			return b;
		}
		case Tool::Analysis: return Report(s);
		default: return "";
		}
	}
	// Two windows of the dichroscope at its present turn: each colour alone at 0 and 90 degrees, both mixed half-way.
	void DichroWindows(Vec3& a, Vec3& b) const
	{
		const Optics& o = c.stone.optics; const float k = std::cos(dichro) * std::cos(dichro);
		a = o.dichroO * k + o.dichroE * (1 - k); b = o.dichroO * (1 - k) + o.dichroE * k;
	}
	// Sintered ruby: every grain lies its own way, so each shows its own mixture of the two colours and changes at its own turn.
	bool DichroGrains() const { return c.stone.Has(Obs::DichroPatchy); }
	// The refractometer's shadow edges with the stone at its present turn. One ray stays put, the other moves between the two indices.
	// limit: where the contact liquid ends the scale. smear: how far an edge is blurred.
	struct Edges { float fixed = 0, moving = 0, smear = 0, limit = 1.81f; bool any = false, two = false; };
	float ScaleMiddle() const { const Edges e = Refraction(); return !e.any ? e.limit - 0.004f : 0.5f * (e.fixed + e.moving); }
	// How bright the refractometer's scale is at this value, 0 to 1. Below the stone's own index light escapes into the stone: that side is the shadow.
	// Between two edges only half of the light escapes. The smear is the sintered ruby's.
	float ScaleLight(float at) const
	{
		const Edges e = Refraction(); const float soft = 0.0007f + e.smear;
		auto edge = [&](float n) { const float x = std::max(0.0f, std::min(1.0f, (at - n) / (2 * soft) + 0.5f)); return x * x * (3 - 2 * x); };
		const float l = !e.any ? edge(e.limit) : e.two ? 0.5f * (edge(e.fixed) + edge(e.moving)) : edge(e.fixed);
		return 0.05f + 0.95f * l;
	}
	Edges Refraction() const
	{
		Edges e; const Stone& s = c.stone; if (s.Has(Obs::RiOver)) return e;
		e.any = true; e.fixed = e.moving = s.ri; if (s.Has(Obs::RiPatchy)) { e.smear = 0.009f; e.fixed = e.moving = 1.762f; return e; }
		if (s.optics.biref != 0) { const float no = s.ri, ne = s.ri + s.optics.biref, k = std::cos(gemTurn), m = std::sin(gemTurn); e.moving = 1 / std::sqrt(k * k / (no * no) + m * m / (ne * ne)); e.two = true; }
		return e;
	}
	// Spectrum from red (0) to violet (1): how much light is left at this place, for drawing the dark lines.
	float Spectrum(float x) const
	{
		const float nm = 700 - 300 * x; float left = 1;
		auto line = [&](float at, float width, float deep) { const float d = (nm - at) / width; left *= 1 - deep * std::exp(-d * d); };
		const Stone& s = c.stone;
		if (s.Has(Obs::Line415)) { line(415.5f, 1.6f, 0.92f); line(478, 3, 0.25f); }
		if (s.Has(Obs::LineRuby)) { line(694, 1.6f, 0.75f); line(668, 1.4f, 0.4f); line(659, 1.4f, 0.4f); line(550, 38, 0.93f); line(476.5f, 1.3f, 0.8f); line(475, 1.0f, 0.5f); line(468.5f, 1.4f, 0.8f); line(410, 18, 0.9f); }
		if (s.Has(Obs::LineEmerald)) { line(683.5f, 1.3f, 0.8f); line(680.5f, 1.2f, 0.7f); line(662, 1.4f, 0.35f); line(637, 1.4f, 0.45f); line(600, 20, 0.6f); line(430, 22, 0.85f); }
		if (s.Has(Obs::LineDye)) { line(655, 26, 0.75f); line(425, 24, 0.7f); }
		if (s.Has(Obs::LineIron)) { line(450, 3.6f, 0.85f); line(460, 1.8f, 0.45f); line(470, 1.8f, 0.35f); }
		if (s.Has(Obs::LineCobalt)) { line(545, 9, 0.75f); line(588, 11, 0.85f); line(630, 9, 0.8f); }
		if (s.Has(Obs::ColourBlue) && !s.Has(Obs::LineCobalt)) line(580, 45, 0.45f);
		if (s.Has(Obs::ColourGold)) line(405, 40, 0.75f);
		if (s.Has(Obs::ColourOrange)) line(420, 65, 0.85f);
		if (s.Has(Obs::LineSpinel)) { line(545, 40, 0.9f); line(400, 22, 0.85f); }
		return left;
	}

private:
	void Put(Obs o, bool right, Obs truth, int feature) { Note n; n.obs = o; n.right = right; n.truth = truth; n.feature = feature; n.view = CurrentView(); n.mag = mag; n.tool = tool; notes.push_back(n); }
};
}
