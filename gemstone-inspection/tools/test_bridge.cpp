// The same calls as check.mjs makes on gem.wasm, compiled with g++, so the two can be compared number by number.
#include "bridge.cpp"
int main()
{
	for (int k = 0; k < ClassCount; k++) for (int s = 1; s <= 6; s++) { startPractice(k, s); const float* d = scene(); printf("p %d %d %s", k, s, facts()); for (int i = 0; i < SceneTexels * 4; i++) if (d[i] != 0) printf(" %d:%.4g", i, d[i]); printf("\n"); }
	for (int k = 0; k < ClassCount; k++) for (int s = 1; s <= 6; s++) { startPractice(k, s); const std::string r = dial((int)Tool::Analysis); Out = ""; S(r); printf("r %d %d %s\n", k, s, Out.c_str()); }
	for (int st = 0; st < 4; st++) for (int s = 1; s <= 12; s++) { startCaseSeed(st, s); printf("c %d %d %s\n", st, s, state()); }
	for (int l = 0; l < (int)Lessons().size(); l++) { startLesson(l); printf("l %d %s\n", l, facts()); }
	for (int p = 0; p < (int)Profiles().size(); p++) { startCreate(p, 7); makeCut(p % CutCount, 1 + 0.05f * p); hold(0); moveHeld(0.3f, 0.2f, -0.1f); printf("m %d %s\n", p, making()); }
}
