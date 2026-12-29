// Are these the stones every other build makes?   stones          compares with Source/GemCore/Public/GemExpected.h
//                                                stones --write  prints that file anew, for when the stones are meant to change
#include "../core/GemPrint.h"
using namespace Gem;
#ifndef GEM_WRITE
#include "../core/GemExpected.h"
#endif
int main(int argc, char** argv)
{
	if (argc > 1)
	{
		printf("// Written by Tools/stones.sh. The stones every compiler has to make; see GemPrint.h.\n#pragma once\n#include \"GemPrint.h\"\n\nnamespace Gem\n{\ninline const std::vector<Print>& Expected()\n{\n\tstatic const std::vector<Print> t = {\n");
		EachPrinted([](const char*, int, int, const Stone& s) { Print p = PrintOf(s); printf("\t{ %d, %d, %#.6gf, %#.6gf, %#.6gf },\n", p.facts, p.things, p.place + 1e-7f, p.shape + 1e-7f, p.look + 1e-7f); });
		printf("\t};\n\treturn t;\n}\n}\n"); return 0;
	}
#ifndef GEM_WRITE
	size_t n = 0, bad = 0;
	EachPrinted([&](const char* what, int a, int b, const Stone& s)
	{
		const Print p = PrintOf(s); const size_t i = n++;
		if (i < Expected().size() && Matches(p, Expected()[i])) return;
		if (bad++ < 12) { const Print e = i < Expected().size() ? Expected()[i] : Print(); printf("FAIL %s %d %d is another stone: %d %d %g %g %g, expected %d %d %g %g %g\n", what, a, b, p.facts, p.things, p.place, p.shape, p.look, e.facts, e.things, e.place, e.shape, e.look); }
	});
	if (n != Expected().size()) { bad++; printf("FAIL %d stones, %d expected\n", (int)n, (int)Expected().size()); }
	printf("stones: %d compared, %d differ\n", (int)n, (int)bad); return bad ? 1 : 0;
#endif
}
