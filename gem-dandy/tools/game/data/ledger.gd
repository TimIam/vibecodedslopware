extends RefCounted
## What the shop owes, by the week: the staff's wages, rent and power, the bank's interest and Grandma.
## On payday (the closing before a bill day) they go in that order.
## Numbers and pure rules only (no nodes, no saving). Tune the money here.
##
## The books are saved in Game.books:
##   family    still owed to Grandma
##   gran_due  what she must still have this week
##   back      wages a payday or a goodbye could not cover, paid as money comes in
##   bank      still owed to the bank
##   accrued   the bank's interest since the last bill, a little more every closing
##   bill      {} or the one waiting: {rent, power, interest, late, due: the last day to pay it by hand}
##   today     what has gone on bills since the morning, for the day's summary
##   gran_today  and to Grandma
##
## Use:  const Ledger = preload("res://data/ledger.gd")

const Cents = preload("res://data/cents.gd")
const D := Cents.DOLLAR

const WEEK := 7
const FIRST_DAY := 8          # the first morning a bill arrives: Grandma paid the first week
const GRACE := 2              # it can be paid by hand on the day it arrives and this many after
const FAMILY := 12000 * D     # what Grandma lends to open the shop. No interest: she is family.
const FAMILY_WEEK := 500 * D  # the least she must have each week; what is not paid by payday is taken then
const FAMILY_STEPS := [100 * D, 500 * D, 2500 * D]
const RENT := {1: 250 * D, 2: 1200 * D, 3: 4000 * D}    # a week, by the shop floor
const POWER := 80 * D         # a week, the lights
## What else runs off the wall, a week.
const POWER_FOR := {"desk": 150 * D, "polisher": 100 * D, "goldsign": 60 * D, "chandelier": 250 * D, "sidecases": 90 * D}
const LOANS := [1000 * D, 4000 * D, 12000 * D]
const LIMIT := {1: 1000 * D, 2: 4000 * D, 3: 12000 * D, 4: 20000 * D, 5: 30000 * D}    # most owed to the bank, by level
const BANK_STEP := 1000 * D
const INTEREST := 0.05        # a week, on what is still owed to the bank
const LATE := 0.10            # added, once, to what the register could not cover
const FLOAT := 100 * D        # the collectors leave this much, to open the door with

## A new shop owes Grandma. A shop saved before there were bills owes nobody.
static func fresh(owing := true) -> Dictionary:
	return {"family": FAMILY if owing else 0, "gran_due": mini(FAMILY, FAMILY_WEEK) if owing else 0, "back": 0,
		"bank": 0, "accrued": 0.0, "bill": {}, "today": 0, "gran_today": 0}

static func family(books: Dictionary) -> int:
	return int(books.get("family", 0))

static func gran_due(books: Dictionary) -> int:
	return mini(int(books.get("gran_due", 0)), family(books))

static func back(books: Dictionary) -> int:
	return int(books.get("back", 0))

static func bank(books: Dictionary) -> int:
	return int(books.get("bank", 0))

static func today(books: Dictionary) -> int:
	return int(books.get("today", 0))

static func bill(books: Dictionary) -> Dictionary:
	return books.get("bill", {})

static func rent(expansion: int) -> int:
	return RENT[clampi(expansion, 1, 3)]

static func power(tools: Array, upgrades: Array) -> int:
	var out := POWER
	for id in POWER_FOR:
		if id in tools or id in upgrades:
			out += POWER_FOR[id]
	return out

## About what the bank will ask for a week at today's debt.
static func interest(books: Dictionary) -> int:
	return Cents.whole(bank(books) * INTEREST)

static func total(books: Dictionary) -> int:
	var b := bill(books)
	return int(b.get("rent", 0)) + int(b.get("power", 0)) + int(b.get("interest", 0)) + int(b.get("late", 0))

static func comes(day: int) -> bool:
	return day >= FIRST_DAY and (day - FIRST_DAY) % WEEK == 0

## The day whose closing pays everybody, on the morning of `day` or later.
static func payday(day: int) -> int:
	return next_day(day) - 1

## The next morning a bill arrives, after the morning of `day`.
static func next_day(day: int) -> int:
	if day < FIRST_DAY:
		return FIRST_DAY
	return day + WEEK - (day - FIRST_DAY) % WEEK

## Each closing the bank's share grows, so borrowing the day after a bill and paying back the day before the
## next one still costs something.
static func accrue(books: Dictionary) -> void:
	books.accrued = float(books.get("accrued", 0.0)) + bank(books) * INTEREST / WEEK

## A week's bill lands, on top of whatever is still unpaid.
static func arrive(books: Dictionary, day: int, expansion: int, tools: Array, upgrades: Array) -> void:
	var b := bill(books)
	books.bill = {
		"rent": int(b.get("rent", 0)) + rent(expansion),
		"power": int(b.get("power", 0)) + power(tools, upgrades),
		"interest": int(b.get("interest", 0)) + Cents.whole(float(books.get("accrued", 0.0))),
		"late": int(b.get("late", 0)),
		"due": day + GRACE,
	}
	books.accrued = 0.0

## Pays the waiting bill if the register can, keeping `keep` back. Returns what was paid.
static func pay(books: Dictionary, money: int, keep := 0) -> int:
	var owed := total(books)
	if owed <= 0 or money - keep < owed:
		return 0
	books.bill = {}
	books.today = today(books) + owed
	return owed

## Past its day (called each morning): the collectors take what the register has, down to the float.
## Returns what they took. What is left gets the late fee, once, and they come back a few days later.
static func collect(books: Dictionary, day: int, money: int) -> int:
	var owed := total(books)
	var b := bill(books)
	if owed <= 0 or day <= int(b.get("due", 0)):
		return 0
	var taken := clampi(money - FLOAT, 0, owed)
	var left := owed - taken
	if left <= 0:
		books.bill = {}
	else:
		if not b.get("fined", false):
			left += Cents.whole(left * LATE)
		books.bill = {"rent": 0, "power": 0, "interest": 0, "late": left, "due": day + GRACE, "fined": true}
	books.today = today(books) + taken
	return taken

## Pays `owed` wages out of what the register has over the float. The rest stays owed. Returns what was paid.
static func pay_wages(books: Dictionary, money: int, owed: int) -> int:
	var paid := clampi(money - FLOAT, 0, owed)
	books.back = owed - paid
	return paid

## Grandma is paid this much, or what is left. It counts toward this week. Returns what she got.
static func repay(books: Dictionary, amount: int) -> int:
	var paid := clampi(amount, 0, family(books))
	books.family = family(books) - paid
	books.gran_due = maxi(0, int(books.get("gran_due", 0)) - paid)
	books.gran_today = int(books.get("gran_today", 0)) + paid
	return paid

## Payday, after the wages and with the week's bill in: whatever of her week is not paid yet comes out of what
## is over the float and the bill. No fee and no interest: what is short is added to next week.
static func gran_day(books: Dictionary, money: int) -> Dictionary:
	var due := gran_due(books)
	var paid := repay(books, clampi(money - FLOAT - total(books), 0, due))
	books.gran_due = mini(family(books), FAMILY_WEEK + due - paid)
	return {"paid": paid, "short": due - paid}

## Why this much cannot be borrowed, or "".
static func loan_block(books: Dictionary, amount: int, level: int) -> String:
	var most: int = LIMIT[clampi(level, 1, 5)]
	if bank(books) + amount <= most:
		return ""
	for l in range(level + 1, 6):
		if bank(books) + amount <= LIMIT[l]:
			return "Level %d" % l
	return "Too much owed"
