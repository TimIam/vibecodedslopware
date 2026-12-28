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
	Out = "{"; K("classes"); Out += '[';
	for (int i = 0; i < ClassCount; i++) { Next(); Out += '{'; const ClassInfo& c = Info((Class)i); KS("key", c.key); KS("name", c.name); KS("short", c.shortName); KI("species", (int)c.species); Out += '}'; }
	Out += ']'; K("tools"); Out += '[';
	for (int i = 0; i < ToolCount; i++) { Next(); S(Name((Tool)i)); }
	Out += ']'; K("stages"); Out += '[';
	for (int i = 0; i < 4; i++) { Next(); S(Name((Stage)i)); }
	Out += ']'; K("lessons"); Out += '[';
	for (const Lesson& l : Lessons()) { Next(); Out += '{'; KS("title", l.title); KS("brief", l.brief); KS("teacher", l.teacher); KS("after", l.after); K("must"); Out += '['; for (Obs o : l.must) { Next(); I((int)o); } Out += "]}"; }
	Out += ']'; K("obs"); Out += '[';
	for (int i = 0; i < ObsCount; i++)
	{
		const ObsInfo& o = Info((Obs)i); int sp = 0;
		for (const Profile& p : Profiles()) for (auto& q : p.p) if (q.first == o.id) sp |= 1 << (int)Info(p.cls).species;
		Next(); Out += '{'; KS("key", o.key); KS("name", o.name); KS("look", o.look); KS("meaning", o.meaning); KS("source", o.source); KI("weight", (int)o.weight); KI("kind", (int)o.kind); KI("tool", (int)o.tool); KI("species", sp); Out += '}';
	}
	Out += ']'; KI("needed", Progress::Needed()); Out += '}'; return Out.c_str();
}

// ---------------------------------------------------------------- starting
API(startLesson) void startLesson(int n) { G.StartLesson(n); }
API(startCase) void startCase(int stage) { G.StartNextCase((Stage)stage); }
API(startCaseSeed) void startCaseSeed(int stage, int seed) { G.StartCase((Stage)stage, (uint64_t)seed); }
API(startPractice) void startPractice(int cls, int seed) { G.StartPractice((Class)cls, (uint64_t)seed); }

// ---------------------------------------------------------------- controls
API(turn) void turn(float x, float y, float s) { G.Turn(x, y, s); }
API(pan) void pan(float x, float y) { G.Pan(x, y); }
API(focus) void focus(float c) { G.Focus(c); }
API(zoom) void zoom(float f, float x, float y) { G.Zoom(f, x, y); }
API(light) void light(int l) { G.SetLight((Light)l); }
API(moveLamp) void moveLamp(float a, float e) { G.MoveLamp(a, e); }
API(immersion) void immersion(int on) { G.SetImmersion(on != 0); }
API(flip) void flip() { G.Flip(); }
API(straighten) void straighten() { const Light l = G.scope.light; const bool wet = G.scope.immersion; G.HomeView(); G.scope.light = l; G.scope.immersion = wet; }
API(tool) void tool(int t) { G.SetTool((Tool)t); }
API(lamp) void lamp(int l) { G.SetLamp((Lamp)l); }
API(polar) void polar(float a) { G.polar = a; G.version++; }
API(dichro) void dichro(float a) { G.dichro = a; }
API(brightness) void brightness(float b) { G.brightness = b; }
API(tick) void tick(float s) { G.Tick(s); }

// ---------------------------------------------------------------- the picture
API(version) int version() { return G.version; }
API(scene) const float* scene() { Scene = G.SceneData(); return &Scene[0].x; }
API(sceneTexels) int sceneTexels() { return SceneTexels; }
API(exposure) float exposure() { return G.Exposure(); }
API(spectrum) float spectrum(float x) { return G.Spectrum(x); }
API(windows) const char* windows() { Vec3 a, b; G.DichroWindows(a, b); Out = "["; for (float v : { a.x, a.y, a.z, b.x, b.y, b.z }) { Next(); N(v); } Out += ']'; return Out.c_str(); }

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
	KS("cut", G.species() == Species::Diamond ? "round brilliant" : (st.spec.cut == Cut::OvalMixed ? "oval" : "cushion"));
	KS("colour", st.Has(Obs::ColourDF) ? "D to F" : (st.Has(Obs::ColourGM) ? "G to M" : (st.Has(Obs::ColourYellow) ? "yellow" : "red")));
	KI("light", (int)G.scope.light); KI("immersion", G.scope.immersion); KI("lamp", (int)G.lamp); KN("lampSeconds", G.lampSeconds); KN("polar", G.polar); KN("dichro", G.dichro); KN("brightness", G.brightness);
	KN("azimuth", G.scope.azimuth); KN("elevation", G.scope.elevation); KN("mag", G.mag); KN("focus", G.scope.focus); KI("hints", G.hints); KI("done", G.done);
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
	Out = "{"; KI("score", r.score); KI("good", r.good); KS("headline", r.headline); KS("detail", r.detail); KI("truth", (int)G.c.stone.truth); KI("settled", r.possible.settled);
	K("odds"); Out += '['; for (int i = 0; i < ClassCount; i++) { Next(); N(r.shown.p[i]); } Out += ']';
	K("wrong"); Out += '['; for (const Mark& m : r.wrong) { Next(); Out += '{'; KI("called", (int)m.called); KI("truth", m.truth == Obs::Count ? -1 : (int)m.truth); Out += '}'; } Out += ']';
	std::vector<Obs> all = Obtainable(G.c.stone, G.c.tools);
	K("there"); Out += '[';
	for (int w = 2; w >= 0; w--) for (Obs o : all) if ((int)Info(o).weight == w && !(o >= Obs::ColourDF && o <= Obs::OverHalf))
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
API(facts) const char* facts()
{
	Out = "{"; KI("truth", (int)G.c.stone.truth); const Opinion b = BestAnswer(G.c.stone, G.c.tools); KI("settled", b.settled); K("obs"); Out += '[';
	for (Obs o : Obtainable(G.c.stone, G.c.tools)) { Next(); I((int)o); } Out += "]}"; return Out.c_str();
}
