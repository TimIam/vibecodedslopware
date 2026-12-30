extends RefCounted
## The customers: how they look and what they say.

const PEOPLE := [
	{"name": "Mabel", "hi": "Hello, dear!", "bye": "You're a treasure.",
		"skin": "#f2c9a5", "hair": "hair_bun", "hair_color": "#cfc9d6", "shirt": "#8fa8ff", "pants": "#4a4a6a",
		"hat": "", "glasses": "glasses_round", "stache": false, "extras": ["handbag", "pearls", "skirt"]},
	{"name": "Hank", "hi": "Alright, chief.", "bye": "Cheers, chief.",
		"skin": "#e8b48c", "hair": "", "hair_color": "#5a3b28", "shirt": "#e4484f", "pants": "#3b4b68",
		"hat": "hat_cap", "glasses": "", "stache": true, "extras": []},
	{"name": "Priya", "hi": "Hi! I'm in a hurry.", "bye": "Must dash!",
		"skin": "#c68a62", "hair": "hair_long", "hair_color": "#2a1c1c", "shirt": "#1fae9b", "pants": "#2f2f45",
		"hat": "", "glasses": "", "stache": false, "extras": ["briefcase"]},
	{"name": "Cedric", "hi": "Good day to you.", "bye": "Splendid.",
		"skin": "#f0c2a0", "hair": "hair_curly", "hair_color": "#8a5a30", "shirt": "#7b4fa3", "pants": "#3a2f3f",
		"hat": "hat_tophat", "glasses": "glasses_round", "stache": true, "extras": ["bowtie"]},
	{"name": "Juniper", "hi": "Ooh, shiny in here.", "bye": "Stay sparkly!",
		"skin": "#8d5a3b", "hair": "hair_pony", "hair_color": "#1d1414", "shirt": "#ffc531", "pants": "#4f6b9a",
		"hat": "", "glasses": "", "stache": false, "extras": ["shopping_bag", "earrings_hoop"]},
	{"name": "Barnaby", "hi": "Ahoy!", "bye": "Fair winds!",
		"skin": "#dfa27c", "hair": "", "hair_color": "#e6e0d8", "shirt": "#2f6fb0", "pants": "#33333f",
		"hat": "hat_beanie", "glasses": "", "stache": true, "extras": ["beard", "scarf"]},
	{"name": "Dot", "hi": "Is this the sparkle shop?", "bye": "Ta-ra!",
		"skin": "#f6d3b8", "hair": "hair_bob", "hair_color": "#d9573c", "shirt": "#ff6f9c", "pants": "#564a72",
		"hat": "", "glasses": "glasses_square", "stache": false, "extras": ["handbag", "skirt"]},
	{"name": "Ray", "hi": "Heyyy, partner.", "bye": "Catch you on the green.",
		"skin": "#b9784f", "hair": "hair_curly", "hair_color": "#20150f", "shirt": "#3fae5a", "pants": "#e8ddc8",
		"hat": "hat_visor", "glasses": "", "stache": false, "extras": []},
	{"name": "Winnie", "hi": "Ooh, my knees.", "bye": "Next time I'll bring biscuits.",
		"skin": "#eec3a4", "hair": "hair_curly", "hair_color": "#b9b2c4", "shirt": "#f08c4a", "pants": "#5a4660",
		"hat": "", "glasses": "glasses_square", "stache": false, "extras": ["shopping_bag", "scarf"]},
	{"name": "Sir Pim", "hi": "Behold, it is I.", "bye": "I shall tell my horse.",
		"skin": "#f3caa8", "hair": "hair_long", "hair_color": "#e8c25a", "shirt": "#5a3f9a", "pants": "#2c2640",
		"hat": "hat_crown", "glasses": "", "stache": true, "extras": []},
	{"name": "Nell", "hi": "Quick one for you.", "bye": "Lovely. Bye!",
		"skin": "#a9714d", "hair": "hair_bun", "hair_color": "#3a2418", "shirt": "#d7486b", "pants": "#2e4a52",
		"hat": "hat_bucket", "glasses": "", "stache": false, "extras": ["handbag"]},
	{"name": "Moose", "hi": "Sup.", "bye": "Nice one.",
		"skin": "#e5ae88", "hair": "", "hair_color": "#4a3020", "shirt": "#6c7a3a", "pants": "#4a3a2c",
		"hat": "hat_viking", "glasses": "", "stache": true, "extras": ["beard"]},
]

## Comes round now and then with a bag of rocks (flow/prospect.gd). Not one of PEOPLE: he buys nothing.
const PROSPECTOR := {"name": "Dusty", "hi": "", "bye": "Happy diggin'!",
	"skin": "#d99a6c", "hair": "", "hair_color": "#c9bfae", "shirt": "#b08657", "pants": "#6a5640",
	"hat": "hat_prospector", "glasses": "", "stache": true, "extras": ["beard", "suspenders", "sack"]}

const BUY := [
	"I'd like the {item}, please.",
	"The {item}. It's calling my name.",
	"It's Mom's birthday. The {item}, please!",
	"I've been eyeing the {item} all week.",
	"Treating myself. The {item}!",
]
const SELL := [
	"Will you buy this? Grandma swore it's real.",
	"Found this in a sofa. A very nice sofa. Real, surely?",
	"My ex gave me this. It's real. I want money.",
	"The man at the fair said it's natural. Buy it?",
	"Uncle Bert brought it from somewhere warm. It's real, he says.",
	"A family heirloom since Tuesday. Totally natural.",
]
const APPRAISE := [
	"Could you tell me what this is?",
	"Is it worth anything? Be honest. Gently.",
	"I need to know before the wedding.",
	"My cat found this. Please appraise it.",
	"Grandma swore it's real. Was Grandma right?",
]
const PLEASED := ["Wonderful, thank you!", "Now that's a proper shop.", "I knew I came to the right place."]
const GAVE_UP := ["I can't wait any longer!", "I'll try somewhere else.", "Forget it. I'm off.", "Some of us have a bus to catch!"]
const CUT := [
	"Could you cut my rough {species} into {cut}?",
	"I dug up a rough {species}. Can you make it {cut}?",
	"This rough {species} wants to be {cut}. Will you do it?",
]
const CUT_SAYS := {     # by Business.QUALITY: what they say has to fit how the stone looks
	"superb": ["Look at it sparkle!", "My pebble is a jewel!", "I'll never take it off."],
	"fine": ["Not flawless, but I like it.", "A scratch or two. It'll do nicely.", "Nice work. Just don't look too close."],
	"fair": ["Hmm. Are those cracks?", "Well... it has character.", "I'll wear it in dim light."],
	"chipped": ["My stone! My poor stone!", "It used to be bigger.", "Oh. Oh dear."],
}
const SQUEEZED := ["Well. You know how to drive a bargain.", "I expected a bit more, truth be told.", "Hmph. Fine."]
const OFFENDED := ["Some shop this is!", "I'll be telling people about this.", "The cheek of it!"]
const PUT_OUT := ["Hmm. That's not what my cousin found out.", "I got a second opinion. Oh dear.", "I'll be telling people about this."]

## The look dictionary the shop wants.
static func look(person: Dictionary) -> Dictionary:
	return {
		"name": person.name, "skin": Color(person.skin), "hair": person.hair, "hair_color": Color(person.hair_color),
		"shirt": Color(person.shirt), "pants": Color(person.pants), "hat": person.hat, "glasses": person.glasses,
		"stache": person.stache, "extras": (person.extras as Array).duplicate()}

static func pick(list: Array, rng: RandomNumberGenerator):
	return list[rng.randi() % list.size()]
