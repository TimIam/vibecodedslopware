// The web page's side of the game: GemSession behind plain C functions. Built by build.sh into gem.wasm.
// Also compiles with g++ (test_bridge.cpp), so the browser's stones can be compared with the ones the Unreal tests check.
#include "core/GemSession.h"
#include <cstdio>
using namespace Gem;
#ifdef __wasm__
#define API(name) extern "C" __attribute__((export_name(#name), used))
#else
#define API(name) extern "C"
#endif

static Session G;
static std::string Out;
static std::vector<Vec4> Scene;

static void S(const std::string& t)
{
	Out += '"';
	for (char c : t) { if (c == '"' || c == '\\') { Out += '\\'; Out += c; } else if (c == '\n') Out += "\\n"; else Out += c; }
	Out += '"';
}
static void N(float v) { char b[32]; snprintf(b, sizeof b, "%.4f", v); Out += b; }
static void I(int v) { char b[16]; snprintf(b, sizeof b, "%d", v); Out += b; }
static void K(const char* k) { char c = Out.empty() ? '{' : Out.back(); if (c != '{' && c != '[') Out += ','; Out += '"'; Out += k; Out += "\":"; }
static void KS(const char* k, const std::string& v) { K(k); S(v); }
static void KI(const char* k, int v) { K(k); I(v); }
static void KN(const char* k, float v) { K(k); N(v); }
static void Next() { char c = Out.back(); if (c != '[') Out += ','; }
static const char* Done(const std::string& s) { Out = s; return Out.c_str(); }

// ---------------------------------------------------------------- facts that never change
API(statics) const char* statics()
{
	Out = "{"; K("species"); Out += '[';
	for (int i = 0; i < SpeciesCount; i++) { Next(); Out += '{'; const SpeciesInfo& s = Info((Species)i); KS("key", s.key); KS("one", s.one); KS("many", s.many); KS("tag", s.tag); Out += '}'; }
	Out += ']'; K("classes"); Out += '[';
	for (int i = 0; i < ClassCount; i++) { Next(); Out += '{'; const ClassInfo& c = Info((Class)i); KS("key", c.key); KS("name", c.name); KS("short", c.shortName); KI("species", (int)c.species); KI("benches", CanReport((Class)i, Stage::Training) + 2 * CanReport((Class)i, Stage::Counter) + 4 * CanReport((Class)i, Stage::TradeDesk) + 8 * CanReport((Class)i, Stage::Laboratory)); Out += '}'; }
	Out += ']'; K("tools"); Out += '[';
	for (int i = 0; i < ToolCount; i++) { Next(); S(Name((Tool)i)); }
	Out += ']'; K("stages"); Out += '[';
	for (int i = 0; i < 4; i++) { Next(); S(Name((Stage)i)); }
	Out += ']'; KS("cvdNote", CvdNote); K("lessons"); Out += '[';
	for (const Lesson& l : Lessons()) { Next(); Out += '{'; KS("title", l.title); KS("brief", l.brief); KS("teacher", l.teacher); KS("after", l.after); K("must"); Out += '['; for (Obs o : l.must) { Next(); I((int)o); } Out += "]}"; }
	Out += ']'; K("obs"); Out += '[';
	for (int i = 0; i < ObsCount; i++)
	{
		const ObsInfo& o = Info((Obs)i);
		Next(); Out += '{'; KS("key", o.key); KS("name", o.name); KI("weight", (int)o.weight); KI("kind", (int)o.kind); KI("tool", (int)o.tool);
		// one entry for each kind of gem, or null where it cannot turn up or the instrument is left out
		K("in"); Out += '[';
		for (int k = 0; k < SpeciesCount; k++)
		{
			Next(); if (OnPaper(o.id) || !Can((Species)k, o.id) || !Tells(o.tool, (Species)k)) { Out += "null"; continue; }
			const Says a = About(o.id, (Species)k); Out += '{'; KS("look", a.look); KS("meaning", a.meaning); KS("fits", a.fits.size() > std::string(Word(a.claim)).size() ? a.fits.substr(std::string(Word(a.claim)).size() + 1) : ""); KI("claim", (int)a.claim); KS("source", a.source);
			K("kinds"); Out += '['; for (const Shower& w : Showers((Species)k, o.id)) if (w.often > 0.03f) { Next(); I((int)w.cls); } Out += "]}";      // commonest first
		}
		Out += "]}";
	}
	Out += ']'; K("cuts"); Out += '[';
	for (int i = 0; i < CutCount; i++) { const CutInfo& c = Info((Cut)i); Next(); Out += '{'; KS("key", c.key); KS("name", c.name); KS("when", c.when); KS("about", c.about); KS("source", c.source); Out += '}'; }
	Out += ']'; K("profiles"); Out += '['; for (const Profile& p : Profiles()) { Next(); Out += '{'; KS("key", p.key); KS("name", p.name); KI("cls", (int)p.cls); Out += '}'; }
	Out += ']'; K("needed"); Out += '['; for (int i = 0; i < 3; i++) { Next(); I(Progress::Needed(i)); } Out += "]}"; return Out.c_str();
}

// ---------------------------------------------------------------- starting
API(startLesson) void startLesson(int n) { G.StartLesson(n); }
API(startCase) void startCase(int stage) { G.StartNextCase((Stage)stage); }
API(startCaseSeed) void startCaseSeed(int stage, int seed) { G.StartCase((Stage)stage, (uint64_t)seed); }
API(startPractice) void startPractice(int cls, int seed) { G.StartPractice((Class)cls, (uint64_t)seed); }

// ---------------------------------------------------------------- a stone made to order (GemMake.h)
static void Fresh() { const Light l = G.scope.light; const bool wet = G.scope.immersion; G.Rebuild(true); G.scope.light = l; G.scope.immersion = wet; }
API(startCreate) void startCreate(int profile, int seed) { G.StartCreate(profile, (uint64_t)seed); }
API(makeCut) void makeCut(int cut, float carat) { G.make.cut = (Cut)std::max(0, std::min(CutCount - 1, cut)); G.make.carat = std::max(0.2f, std::min(6.0f, carat)); Fresh(); }
API(makeSeed) void makeSeed(int seed) { G.make.seed = (uint64_t)seed; G.make.moved.clear(); G.held = -1; G.Rebuild(false); }
API(makeSet) void makeSet(int o, int on) { G.make.Set((Obs)o, on != 0); G.Rebuild(false); }
// back to a saved creation: first what is on, then where things were moved to, then makeCut
API(makeClear) void makeClear() { for (Obs o : std::vector<Obs>(G.make.on)) if (Offered(G.make.kind(), o) == Offer::Switch) G.make.Set(o, false); G.make.moved.clear(); G.held = -1; G.Rebuild(false); }
API(makeMoved) void makeMoved(int o, int n, float x, float y, float z) { G.make.moved.push_back(Making::Moved{ (Obs)o, n, Vec3(x, y, z) }); }
API(hold) void hold(int i) { G.held = i >= 0 && i < (int)G.make.things.size() ? i : -1; }
API(thingAt) int thingAt(float x, float y) { return G.mode == Mode::Create ? G.ThingAt(x, y) : -1; }
API(moveHeld) int moveHeld(float x, float y, float z) { return G.MoveHeld(x, y, z); }
API(putBack) void putBack() { G.PutBack(); }
API(findThing) int findThing(int i) { return G.FindThing(i); }
API(heldAt) float heldAt(int up) { return G.held < 0 ? 0 : Dot(up ? G.scope.row1 : G.scope.row0, G.make.things[G.held].at) / FieldAt(G.mag); }
API(making) const char* making()
{
	const Making& m = G.make; const Profile& v = m.kind(); Out = "{"; KI("profile", m.profile); KI("seed", (int)m.seed); KI("cut", (int)m.cut); KN("carat", m.carat); KI("held", G.held); K("offers"); Out += '[';
	for (const auto& q : v.p) { const Offer f = Offered(v, q.first); if (f == Offer::None) continue; Next(); Out += '{'; KI("obs", (int)q.first); KI("how", (int)f); KI("scale", ScaleOf(q.first)); KI("on", f == Offer::Always || m.On(q.first)); Out += '}'; }
	Out += ']'; K("things"); Out += '['; for (const Thing& t : m.things) { Next(); Out += '{'; KI("obs", (int)t.obs); KI("n", t.n); KI("fixed", t.fixed); KI("level", t.level); Out += '}'; }
	Out += ']'; K("moved"); Out += '['; for (const Making::Moved& t : m.moved) { Next(); Out += '['; I((int)t.obs); Out += ','; I(t.n); for (float x : { t.at.x, t.at.y, t.at.z }) { Out += ','; N(x); } Out += ']'; }
	Out += "]}"; return Out.c_str();
}

// ---------------------------------------------------------------- controls
API(turn) void turn(float x, float y, float s) { G.Turn(x, y, s); }
API(pan) void pan(float x, float y) { G.Pan(x, y); }
API(focus) void focus(float c) { G.Focus(c); }
API(zoom) void zoom(float f, float x, float y) { G.Zoom(f, x, y); }
API(light) void light(int l) { G.SetLight((Light)l); }
API(moveLamp) void moveLamp(float a, float e) { G.MoveLamp(a, e); }
API(immersion) void immersion(int on) { G.SetImmersion(on != 0); }
API(flip) void flip() { G.Flip(); }
API(showOff) void showOff() { G.ShowOff(); }
API(straighten) void straighten() { const Light l = G.scope.light; const bool wet = G.scope.immersion; G.HomeView(); G.scope.light = l; G.scope.immersion = wet; }
API(tool) void tool(int t) { G.SetTool((Tool)t); }
API(lamp) void lamp(int l) { G.SetLamp((Lamp)l); }
API(polar) void polar(float a) { G.polar = a; G.version++; }
API(dichro) void dichro(float a) { G.dichro = a; }
API(gemTurn) void gemTurn(float a) { G.gemTurn = a; }
// stereoscope: which way the next picture or pick looks, right eye above zero; 0 again afterwards
API(eye) void eye(float a) { G.eye = a; }
API(brightness) void brightness(float b) { G.brightness = b; }
API(tick) void tick(float s) { G.Tick(s); }

// ---------------------------------------------------------------- the picture
API(version) int version() { return G.version; }
static int Hidden = -1;      // for tools/reference.mjs: the picture without this feature, to see how much it shows
API(hide) void hide(int o) { Hidden = o; }
API(scene) const float* scene()
{
	Scene = G.SceneData(); const Stone& s = G.c.stone; const Obs o = (Obs)Hidden;
	if (Hidden >= 0)
	{
		const View v = G.CurrentView(); Optics q = OpticsFor(s, v); std::vector<Inclusion> rest;
		for (auto& i : s.inclusions) if (o == Obs::ColourSheet ? i.pat != PlatePat::Solid || i.shape != Shape::Plate : Info(o).kind != Kind::Pick || s.features[i.feature].obs != o) rest.push_back(i);
		if (Info(o).kind == Kind::Whole) { if (o == Obs::SeedPlate) q.growthRatio = 0; else if (o == Obs::FacetDoubling) q.biref = 0; else if (o == Obs::GrainMosaic) q.haze = 0; else if (o != Obs::ColourSheet) q.growthStrength = 0; }
		Scene = Pack(s.cut, q, rest, v);
	}
	return &Scene[0].x;
}
API(sceneTexels) int sceneTexels() { return SceneTexels; }
API(exposure) float exposure() { return G.Exposure(); }
API(spectrum) float spectrum(float x) { return G.Spectrum(x); }
// the two windows of the dichroscope, the stone's two pure colours, and whether it is a mass of grains that each mix them in their own way
API(windows) const char* windows()
{
	Vec3 a, b; G.DichroWindows(a, b); const Optics& o = G.stone().optics; const Vec3 p = o.dichroO, q = o.dichroE; Out = "{";
	auto list = [](const char* k, const Vec3& u, const Vec3& v) { K(k); Out += '['; for (float x : { u.x, u.y, u.z, v.x, v.y, v.z }) { Next(); N(x); } Out += ']'; };
	list("now", a, b); list("pure", p, q); KI("grains", G.DichroGrains()); KN("turn", G.dichro); Out += '}'; return Out.c_str();
}

// what the refractometer shows at this turn: the fixed edge, the moving one, how blurred, the end of the scale, and whether there are any and two
API(edges) const char* edges() { const Session::Edges e = G.Refraction(); Out = "{"; KN("fixed", e.fixed); KN("moving", e.moving); KN("smear", e.smear); KN("limit", e.limit); KI("any", e.any); KI("two", e.two); Out += '}'; return Out.c_str(); }
API(scaleMiddle) float scaleMiddle() { return G.ScaleMiddle(); }
API(scaleLight) float scaleLight(float at) { return G.ScaleLight(at); }

// ---------------------------------------------------------------- notebook
// {stone, hit, no}: no is why the thing cannot be judged like this
API(pick) const char* pick(float x, float y)
{
	const Pick k = G.PickAt(x, y); std::string no;
	if (k.stone && k.inclusion >= 0) { const View v = G.CurrentView(); const Stone& st = G.stone(); no = CannotName(st.features[st.inclusions[k.inclusion].feature].obs, v, G.mag, k.blur, v.field); }
	Out = "{"; KI("stone", k.stone); KI("hit", k.inclusion >= 0); KS("no", no); Out += '}'; return Out.c_str();
}
API(nameAt) const char* nameAt(float x, float y, int o) { return Done(G.NameAt(x, y, (Obs)o)); }
API(nameWhole) const char* nameWhole(int o) { return Done(G.NameWhole((Obs)o)); }
API(read) const char* read(int o) { return Done(G.Read((Obs)o)); }
API(removeNote) void removeNote(int n) { G.Remove((size_t)n); }
API(hint) const char* hint() { return Done(G.Hint()); }
API(showMe) void showMe(int o) { G.ShowMe((Obs)o); }
API(dial) const char* dial(int t) { return Done(G.Dial((Tool)t)); }

// ---------------------------------------------------------------- everything the screens show
API(state) const char* state()
{
	const Stone& st = G.c.stone; Out = "{";
	KI("mode", (int)G.mode); KI("lesson", G.lesson); KI("stage", (int)G.c.stage); KI("tools", (int)G.c.tools); KI("tool", (int)G.tool); KI("species", (int)G.species());
	KI("claim", (int)G.c.claim); KS("sender", G.c.sender); KN("carat", st.carat);
	KS("cut", CutName(st)); KS("cutKey", Info(st.spec.cut).key);
	KS("colour", ColourName(st));
	KI("light", (int)G.scope.light); KI("immersion", G.scope.immersion); KI("lamp", (int)G.lamp); KN("lampSeconds", G.lampSeconds); KN("polar", G.polar); KN("dichro", G.dichro); KN("gemTurn", G.gemTurn); KN("brightness", G.brightness);
	KN("azimuth", G.scope.azimuth); KN("elevation", G.scope.elevation); KN("mag", G.mag); KN("field", FieldAt(G.mag)); KN("focus", G.scope.focus); KI("hints", G.hints); KI("done", G.done);
	K("notes"); Out += '['; for (const Note& n : G.notes) { Next(); Out += '{'; KI("obs", (int)n.obs); KI("right", n.right); Out += '}'; } Out += ']';
	auto list = [](const char* k, const std::vector<Obs>& v) { K(k); Out += '['; for (Obs o : v) { Next(); I((int)o); } Out += ']'; };
	list("picks", G.Options(Kind::Pick, Tool::Microscope));
	list("whole", G.Options(Kind::Whole, Tool::Microscope));
	list("readings", G.Options(Kind::Reading, G.tool, G.lamp));
	Out += '}'; return Out.c_str();
}
API(submit) const char* submit(int refer, int cls)
{
	const Result& r = G.Submit(Call{ refer != 0, (Class)cls }); G.SetTool(Tool::Microscope);
	Out = "{"; KI("score", r.score); KI("good", r.good); KS("headline", r.headline); KS("detail", r.detail); KS("heat", r.heat); KS("fit", r.fit); KI("truth", (int)G.c.stone.truth); KI("settled", r.possible.settled);
	K("odds"); Out += '['; for (int i = 0; i < ClassCount; i++) { Next(); N(r.shown.p[i]); } Out += ']';
	K("wrong"); Out += '['; for (const Mark& m : r.wrong) { Next(); Out += '{'; KI("called", (int)m.called); KI("truth", m.truth == Obs::Count ? -1 : (int)m.truth); Out += '}'; } Out += ']';
	std::vector<Obs> all = Obtainable(G.c.stone, G.c.tools);
	K("there"); Out += '[';
	for (int w = 2; w >= 0; w--) for (Obs o : all) if ((int)Info(o).weight == w && !OnPaper(o))
	{
		bool found = false; for (const Note& n : G.notes) if (n.obs == o && n.right) found = true;
		Next(); Out += '{'; KI("obs", (int)o); KI("found", found); Out += '}';
	}
	Out += "]}"; return Out.c_str();
}

// ---------------------------------------------------------------- progress, as numbers in a fixed order
static std::vector<int*> Slots()
{
	Progress& p = G.progress; std::vector<int*> r = { &p.lessonsDone, &p.unlocked, &p.streak, &p.bestStreak, &p.points, (int*)&p.nextSeed };
	for (int i = 0; i < 4; i++) { r.push_back(&p.casesAt[i]); r.push_back(&p.goodAt[i]); }
	for (int i = 0; i < ClassCount; i++) { r.push_back(&p.seen[i]); r.push_back(&p.right[i]); }
	return r;
}
API(progressCount) int progressCount() { return (int)Slots().size(); }
API(progressGet) int progressGet(int i) { return *Slots()[i]; }
API(progressSet) void progressSet(int i, int v) { *Slots()[i] = v; }

// ---------------------------------------------------------------- for tests on localhost: what is really in the stone
API(shows) int shows(int o) { return G.c.stone.Has((Obs)o); }
API(facts) const char* facts()
{
	Out = "{"; KI("truth", (int)G.c.stone.truth); const Opinion b = BestAnswer(G.c.stone, G.c.tools); KI("settled", b.settled); K("obs"); Out += '[';
	for (Obs o : Obtainable(G.c.stone, G.c.tools)) { Next(); I((int)o); } Out += "]}"; return Out.c_str();
}
