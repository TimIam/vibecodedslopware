extends RefCounted
## Money. Every amount in the game, in every file and in the save, is a whole number of hundredths of a gold
## (CENTS in the code), so sums are always exact: 24.75g is 2475 and one gold is DOLLAR. Nothing divides money by 100 to work with it; only
## words() turns it into what the player reads.
##
##   const Cents = preload("res://data/cents.gd")

const DOLLAR := 100

## "25g", "24.75g", "1,234.05g", "-5g": a whole price stays plain, any other shows both digits after the point.
static func words(n: int) -> String:
	@warning_ignore("integer_division")
	var s := str(absi(n) / DOLLAR)
	var part := absi(n) % DOLLAR
	var out := ""
	while s.length() > 3:
		out = "," + s.right(3) + out
		s = s.left(s.length() - 3)
	return ("-" if n < 0 else "") + s + out + (".%02d" % part if part > 0 else "") + "g"

## The nearest `step` whole gold: haggling, appraisals, wages, tips and the supplier keep to those.
static func whole(n: float, step := 1) -> int:
	return roundi(n / (step * DOLLAR)) * step * DOLLAR
