extends RefCounted
## Money. Every amount in the game, in every file and in the save, is a whole number of CENTS, so sums are
## always exact: $24.75 is 2475 and a dollar is DOLLAR. Nothing divides money by 100 to work with it; only
## words() turns it into what the player reads.
##
##   const Cents = preload("res://data/cents.gd")

const DOLLAR := 100

## "$25", "$24.75", "$1,234.05", "-$5": a whole price stays plain, any other shows both digits of its cents.
static func words(n: int) -> String:
	@warning_ignore("integer_division")
	var s := str(absi(n) / DOLLAR)
	var part := absi(n) % DOLLAR
	var out := ""
	while s.length() > 3:
		out = "," + s.right(3) + out
		s = s.left(s.length() - 3)
	return ("-$" if n < 0 else "$") + s + out + (".%02d" % part if part > 0 else "")

## The nearest `step` whole dollars: haggling, appraisals, wages, tips and the supplier keep to those.
static func whole(n: float, step := 1) -> int:
	return roundi(n / (step * DOLLAR)) * step * DOLLAR
