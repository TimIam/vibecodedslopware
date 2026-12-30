extends RefCounted
## What a customer thinks of their visit, and what the shop's rating does with it. Pure rules, so the
## game, the tests and balance.gd share them.
##
## Tim: a star rating "should be something you want to achieve, not something you're automatically
## granted". So every visit ends in a score, 0 to 100, and the rating moves a little way toward it: it
## cannot be piled up, only kept up. A better rating brings more people in (traffic), which makes longer
## lines, which lowers the scores: the shop settles where its hands are quick enough to hold it.
##
## A visit's score is CHARM of who served them and the rest how it went.

const START := 80.0              # how it goes for someone who is seen to at once and well
const BROWSE_PER_SECOND := 2.0   # gained while looking round the cases...
const BROWSE_MOST := 12.0        # ...up to this much
const GRACE := 12.0              # seconds in line that nobody minds
const PER_SECOND := 1.8          # lost for each second after that
const ATTENDED := 0.25           # a second of your own serving counts as this much of a second in line
const CHARM := 0.25              # Tim: the skill of whoever serves is about a quarter of it
const MEMORY := 0.05             # how far one visit moves the rating toward its own score

# What happened, in points of "how it went".
const RIGHT := 4.0               # a stone called rightly
const WRONG := -65.0             # called wrongly
const NEEDLESS_LAB := -10.0      # a laboratory fee that was not needed
const NOTHING_TO_SELL := -60.0   # the counters were empty
const TILL_SLIP := -10.0         # a mistake at the register
const WRONG_CHANGE := -6.0       # and too much change on top
const HAGGLE := 5.0              # for each of the haggle's points, good or bad (barter/rules.gd)
const CUT := {"chipped": -60.0, "fair": -20.0, "fine": 0.0, "superb": 8.0}    # their own stone, cut
const TURNED_DOWN := -30.0       # an order you would not take
const COZY := 4.0                # the soft rug
const TALKED_ABOUT := -8.0       # while an insult is still going round

## How it went: kept is the seconds they were left in line, browsed the seconds they looked round.
static func service(kept: float, browsed: float, bonus := 0.0) -> float:
	return clampf(START + minf(browsed * BROWSE_PER_SECOND, BROWSE_MOST) - maxf(0.0, kept - GRACE) * PER_SECOND + bonus,
		0.0, 100.0)

## Their score, 0..100. `skill` is the stars of the hired person who served them, or 0 for you.
static func satisfaction(how_it_went: float, skill := 0) -> float:
	var charm := 1.0 if skill <= 0 else clampi(skill, 1, 5) / 5.0
	return clampf((1.0 - CHARM) * how_it_went + CHARM * 100.0 * charm, 0.0, 100.0)

## The rating (0..100, five stars) after one more visit.
static func after(rating: float, score: float, weight := MEMORY) -> float:
	return clampf(rating + (score - rating) * weight, 0.0, 100.0)

## A score as the player reads it: "4.5 stars".
static func words(score: float) -> String:
	return "%.1f stars" % (score / 20.0)

## How busy the rating keeps the shop, against a two-star shop's 1.0.
static func traffic(rating: float) -> float:
	var r := clampf(rating / 100.0, 0.0, 1.0)
	return 0.6 + 2.0 * r * r    # the last star brings the most: that is the hardest one to hold
