extends RefCounted
## The customers: the people of the Long Counter, which figure each is (shop/cast.gd) and what they
## say. skin colors the face on the haggling card.

const PEOPLE := [
	{"name": "Dunnet", "hi": "Morning! Mind the flour.", "bye": "Mind the draft. Eat something.",
		"model": "customer_villager", "skin": "#e9bd95", "extras": []},
	{"name": "Brindle", "hi": "Hello, love. Your rent's fine.", "bye": "Good counter, this.",
		"model": "hero_mender", "skin": "#f0c4a4", "extras": ["handbag"]},
	{"name": "Pip", "hi": "Can't stop! Well. One stop.", "bye": "And I'm off! Sporewood by noon!",
		"model": "customer_adventurer__mosskin", "skin": "#8fb06a", "extras": []},
	{"name": "Brisk", "hi": "Nobody move. Kidding.", "bye": "Carry on, citizen.",
		"model": "staff_guard", "skin": "#8a5a3c", "extras": []},
	{"name": "Grunna", "hi": "Small shop. Good smell.", "bye": "A deal we both walk away from.",
		"model": "hero_wrangler__tuskling", "skin": "#7f9a5b", "extras": []},
	{"name": "Ise", "hi": "The light in here is adequate.", "bye": "May your wick stay long.",
		"model": "hero_hexer__glimmerfae", "skin": "#cdb8ec", "extras": []},
	{"name": "Loam", "hi": "In line since spring.", "bye": "Slowly, now. Slowly.",
		"model": "hero_mender__mosskin", "skin": "#8fb06a", "extras": []},
	{"name": "Thessaly", "hi": "Nice windows. I counted.", "bye": "The count is correct.",
		"model": "hero_auditor__brassborn", "skin": "#c98f3f", "extras": ["briefcase"]},
	{"name": "Mr. Human", "hi": "Hello, fellow person.", "bye": "I will now use the door.",
		"model": "customer_disguised", "skin": "#2a2430", "extras": []},
	{"name": "Bristle", "hi": "You buy shiny? I have shiny.", "bye": "Ha! Fair. Almost.",
		"model": "customer_adventurer__tuskling", "skin": "#7f9a5b", "extras": []},
	{"name": "Percival", "hi": "Welcome to... oh. Habit.", "bye": "Have a damned nice day!",
		"model": "hero_greeter", "skin": "#c98a62", "extras": []},
	{"name": "Nobody", "hi": "You never saw me.", "bye": "Check your shelves. Kidding.",
		"model": "hero_shoplifter", "skin": "#d9a17a", "extras": []},
	{"name": "Dolly", "hi": "I'm on the list.", "bye": "Weird smell. Four stars.",
		"model": "hero_bouncer", "skin": "#e8b48c", "extras": ["handbag"]},
	{"name": "Tansy", "hi": "Ooh. It twinkles at me!", "bye": "Flutter by any time!",
		"model": "customer_villager__glimmerfae", "skin": "#e6c8ea", "extras": []},
	{"name": "Rowan", "hi": "I've got a dungeon at six.", "bye": "If I die, it was worth it.",
		"model": "customer_adventurer", "skin": "#e2ad84", "extras": ["shopping_bag"]},
	{"name": "Sprocket", "hi": "Tick tock, dearie.", "bye": "Well oiled. Lovely.",
		"model": "customer_villager__brassborn", "skin": "#c98f3f", "extras": []},
]

const BUY := [
	"I'd like the {item}, please.",
	"The {item}. It hummed at me. Politely.",
	"It's for Mother's Tally Day. The {item}, please!",
	"I sold a perfectly good sword for this. The {item}!",
	"My healer says I deserve it. The {item}!",
	"The {item}. Do you validate mounts?",
]
const SELL := [
	"Will you buy this? The skeleton wasn't using it.",
	"It fell out of a slime. It's real, I washed it. Buy it?",
	"Dropped off a boss. Nobody else rolled. Buy it?",
	"Vane's man offered me a coupon for it. You buying?",
	"My uncle was a ghoul about it. A real one. So is the stone.",
	"A family heirloom since Tuesday. Totally wild.",
]
const APPRAISE := [
	"Could you tell me what this is?",
	"Is it worth anything? Be honest. Gently.",
	"The dwarf at the gate laughed. Why did he laugh?",
	"My pet mimic coughed this up. Appraise it?",
	"It was in the Lost and Found. What is it?",
]
const PLEASED := ["Fair weight. Mother Tally would nod.", "Now that's a proper shop.", "Five stars. Carved in stone."]
const GAVE_UP := ["I can't wait any longer!", "I'll try Vane's. They have parking.", "Forget it. I'm off.", "My raid is leaving without me!"]
const CUT := [
	"Could you cut my rough {species} into {cut}?",
	"I mined a rough {species}. Can you make it {cut}?",
	"This rough {species} wants to be {cut}. Will you do it?",
]
const CUT_SAYS := {     # by Business.QUALITY: what they say has to fit how the stone looks
	"superb": ["Look at it sparkle!", "My pebble is a legendary!", "I'll be buried in it. Twice."],
	"fine": ["Not flawless, but I like it.", "A scratch or two. So have I.", "Nice work. Just don't look too close."],
	"fair": ["Hmm. Are those cracks?", "Well... it has character.", "I'll wear it in dim dungeons."],
	"chipped": ["My stone! My poor stone!", "It used to be bigger.", "Oh. Oh dear."],
}
const SQUEEZED := ["Well. You know how to drive a bargain.", "I expected a bit more, truth be told.", "Hmph. Fine."]
const OFFENDED := ["Haggla would weep!", "I'll be telling the whole tavern about this.", "I've had better offers from goblins!"]
const PUT_OUT := ["Hmm. That's not what my cousin found out.", "I got a second opinion. Oh dear.", "I'll be telling the tavern about this."]

## The look dictionary the shop wants.
static func look(person: Dictionary) -> Dictionary:
	return {"name": person.name, "model": person.model, "extras": (person.extras as Array).duplicate()}

static func pick(list: Array, rng: RandomNumberGenerator):
	return list[rng.randi() % list.size()]
