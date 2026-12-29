// Plays the game through the same calls the Unreal side makes: aim, focus, name, read, decide.
#include "../core/GemSession.h"
using namespace Gem;
static int fails = 0, checks = 0;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; if (fails < 40) { printf("FAIL %d  ", __LINE__); printf(__VA_ARGS__); printf("\n"); } } } while (0)

// a careful gemologist: finds everything the bench allows and writes down only what can be seen
static void Careful(Session& s, const char* who)
{
	const Stone st = s.c.stone;
	for (Obs o : Obtainable(st, s.c.tools))
	{
		const ObsInfo& i = Info(o); if (OnPaper(o)) continue;
		std::string no; std::vector<Obs> menu;
		if (i.kind == Kind::Pick) { s.Look(SightFor(st, o, false)); no = s.NameAt(0, 0, o); menu = s.Options(Kind::Pick, Tool::Microscope); }
		else if (i.kind == Kind::Whole) { s.Look(SightFor(st, o, s.HasTool(Tool::Immersion))); no = s.NameWhole(o); menu = s.Options(Kind::Whole, Tool::Microscope); }
		else
		{
			s.SetTool(i.tool); if (i.tool == Tool::UVLamp) s.SetLamp(IsLongWave(o) ? Lamp::LongWave : Lamp::ShortWave);
			if (i.tool == Tool::Afterglow) { s.SetLamp(Lamp::Afterglow); s.Tick(2); }
			menu = s.Options(Kind::Reading, i.tool, s.lamp); no = s.Read(o);
		}
		CHECK(no.empty(), "%s: cannot write down %s: %s", who, i.key, no.c_str());
		CHECK(std::find(menu.begin(), menu.end(), o) != menu.end(), "%s: %s is not on the menu", who, i.key);
	}
	for (const Note& n : s.notes) CHECK(n.right, "%s: %s marked wrong", who, Info(n.obs).key);
}
int main(int argc, char** argv)
{
	const int per = argc > 1 ? atoi(argv[1]) : 60;
	for (int l = 0; l < (int)Lessons().size(); l++)
	{
		Session s; s.StartLesson(l); Careful(s, Lessons()[l].title); Opinion best = BestAnswer(s.c.stone, s.c.tools);
		for (Obs o : Lessons()[l].must) CHECK(s.Noted(o), "lesson %d lacks %s", l, Info(o).key);
		CHECK(best.settled != Lessons()[l].refer, "lesson %d has the wrong kind of answer", l);
		const Result& r = s.Submit(Call{ !best.settled, s.c.stone.truth }); CHECK(r.good && s.progress.lessonsDone == 1 << l, "lesson %d scores %d", l, r.score);
	}
	// a lesson has to be passed by doing what it asks and nothing more
	for (int l = 0; l < (int)Lessons().size(); l++)
	{
		Session s; s.StartLesson(l); const std::string no = s.NoteOnly(Lessons()[l].must); CHECK(no.empty(), "lesson %d asks for something that cannot be written down: %s", l, no.c_str());
		const Result& r = s.Submit(Call{ Lessons()[l].refer, s.c.stone.truth }); CHECK(r.good && s.progress.lessonsDone == 1 << l, "lesson %d, done as told, scores only %d", l, r.score);
	}
	#pragma omp parallel for schedule(dynamic, 1) collapse(2)
	for (int st = 0; st < 4; st++) for (int k = 0; k < per; k++)
	{
		Session s; s.StartCase((Stage)st, 40000 + k);
		#pragma omp critical
		{
			char who[64]; snprintf(who, 64, "case %d/%d", st, k); Careful(s, who);
			Opinion best = BestAnswer(s.c.stone, s.c.tools); const Result& r = s.Submit(Call{ !best.settled, s.c.stone.truth });
			CHECK(r.good && r.score >= 90, "%s: careful work scores %d", who, r.score);
			CHECK(!s.result.detail.empty() && s.version > 0, "no debrief"); if (st == 3) CHECK(best.settled, "%s: the laboratory has nobody to send this to", who);
		}
	}
	// controls
	{
		Session s; s.StartPractice(Class::DiaNatural, 3);
		for (int i = 0; i < 5000; i++) s.Turn(0.013f, -0.007f, 0.003f);
		const View& v = s.scope; CHECK(std::fabs(Dot(v.row0, v.row1)) < 1e-4f && std::fabs(Length(v.row2) - 1) < 1e-4f, "turning distorts the stone");
		View w; SetRotation(w, 0, 0.3f, 0); s.HomeView(); SetRotation(s.scope, 0, 0, 0); s.Turn(0, -0.3f / 1.8f, 0); CHECK(std::fabs(std::fabs(s.scope.row1.z) - std::fabs(w.row1.z)) < 1e-4f, "tilt");
		s.Zoom(100); CHECK(s.mag <= 120, "zoom limit"); s.Focus(1e5f); CHECK(s.scope.focus < 10, "focus limit"); s.HomeView();
		CHECK(!s.NameAt(0.99f, 0.99f, Obs::Feather).empty() && s.notes.empty(), "named the empty tray");
		s.SetTool(Tool::Polariscope); CHECK(!s.NameWhole(Obs::GrowthSectors).empty(), "named growth in the polariscope");
	}
	// a wrong name must be kept, shown and marked down; hints must run out
	{
		Session s; s.StartLesson(0); s.Look(SightFor(s.c.stone, Obs::ColouredCrystal, false)); CHECK(s.NameAt(0, 0, Obs::MetalFlux).empty(), "refused a wrong name instead of taking it"); CHECK(!s.notes.back().right && s.notes.back().truth == Obs::ColouredCrystal, "wrong name not caught");
		CHECK(s.NameAt(0, 0, Obs::ColouredCrystal).empty() && s.notes.size() == 1 && s.notes[0].right, "cannot change a name");
		for (int i = 0; i < 40; i++) s.Hint();
		CHECK(s.hints < 25, "hints never end");
	}
	// progress opens the benches in order
	{
		Session s; int n = 0; while (s.progress.unlocked < 3 && n++ < 90) { s.StartNextCase((Stage)s.progress.unlocked); Careful(s, "career"); Opinion b = BestAnswer(s.c.stone, s.c.tools); s.Submit(Call{ !b.settled, s.c.stone.truth }); }
		CHECK(s.progress.unlocked == 3 && n == 21, "career stuck after %d cases", n);
	}
	// no glow can be written down with the lamp still on; a glow cannot
	{
		Session s; s.StartPractice(Class::RubyNatural, 1); s.SetTool(Tool::Afterglow); if (s.HasTool(Tool::Afterglow)) { CHECK(s.lamp == Lamp::ShortWave && s.Read(Obs::GlowNone).empty(), "no glow refused with the lamp on"); CHECK(!s.Read(Obs::GlowLong).empty(), "a long glow taken with the lamp on"); }
		s.StartPractice(Class::DiaHPHT, 1); s.SetTool(Tool::Afterglow); CHECK(s.Read(Obs::GlowNone).empty() && s.notes.size() == 1, "no glow refused with the lamp on"); CHECK(!s.Read(Obs::GlowLong).empty(), "a long glow taken with the lamp on");
	}
	// two eyes: what is in focus in the middle of the field falls on the same place, what is nearer sits further left for the right eye
	{
		Session s; s.StartPractice(Class::DiaNatural, 3); s.scope.panX = 0.3f; s.scope.focus = 0.4f; auto at = [&](float eye, float up) { s.eye = 0; const View o = s.CurrentView(); const Vec3 p = o.row0 * o.panX + o.row2 * (o.focus + up); s.eye = eye; const View v = s.CurrentView(); s.eye = 0; return Dot(p, v.row0) - v.panX; };
		CHECK(std::fabs(at(0.08f, 0)) < 1e-5f && std::fabs(at(-0.08f, 0)) < 1e-5f, "the point in focus moves between the eyes"); CHECK(at(0.08f, 1) < -0.05f && at(-0.08f, 1) > 0.05f, "depth the wrong way round");
	}
	for (int k = 0; k < ClassCount; k++) { Session s; s.StartPractice((Class)k, 9); CHECK(s.c.stone.truth == (Class)k, "practice gives the wrong stone"); for (float x = 0; x <= 1; x += 0.01f) { float q = s.Spectrum(x); CHECK(q >= 0 && q <= 1, "spectrum"); } }
	printf("play: %d checks, %d failed\n", checks, fails);
	return fails ? 1 : 0;
}
