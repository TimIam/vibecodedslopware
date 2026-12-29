extends SceneTree
## Everything a player reads uses American spelling. Reads the string literals of every
## .gd file (never comments or identifiers) and lists British forms with file and line.
##   node gem-dandy/tools/godot.mjs script res://cardreader/test_spelling.gd
## Test scripts are skipped: players never see them.

const BRITISH := [
	# -our
	"(colour|favour|neighbour|harbour|honour|flavour|humour|behaviour|labour|armour|vapour|odour|rumour|savour|splendour|parlour|valour|vigour|endeavour|saviour)",
	# -re
	"(centre|theatre|fibre|lustre|litre|calibre|sombre|spectre|meagre)", "\\b(centi|milli|kilo)?metres?\\b",
	# -ise, -yse
	"(organ|recogn|real|special|custom|categor|memor|apolog|personal|final|summar|minim|maxim|priorit|util|symbol|crystall|critic|emphas|famili|general|harmon|magnet|mesmer|modern|neutral|normal|optim|patron|polar|popular|random|stabil|standard|steril|synchron|visual|oxid|legal|author|character|capital|central|initial|item|local|material)is(e|es|ed|ing|er|ers|able|ation|ations)\\b",
	"(analys|paralys|catalys)(e|ed|ing|er)\\b",
	# doubled and single letters
	"jewell", "\\b(travell|cancell|labell|modell|levell|fuell|signall|counsell|marvell)(ed|ing|er|ers|or|ous)\\b", "\\bwoollen", "\\b(skil|wil)ful", "\\b(fulfil|enrol|instal)s?\\b",
	# others
	"grey", "whilst", "amongst", "\\btowards\\b", "\\b(learnt|spelt|dreamt)\\b", "moustache", "pyjama", "cheque", "catalogue", "\\bcos(y|ier|iest|ily)\\b", "\\btyres?\\b", "\\bkerb", "\\bstoreys?\\b", "aluminium", "sceptic", "\\b(s?mould|moult|smoulder)", "\\bplough", "\\bdraught", "\\bjudgement", "\\bageing\\b", "artefact", "sulphur", "manoeuvr", "\\bprogrammes?\\b", "\\b(defence|offence|pretence|licence)", "\\bpractis(e|ed|ing)\\b", "\\bmum\\b", "\\bmaths\\b",
]
## "till" (register) and "note" (bill): a lone lowercase word is an internal id, not text.
const TILL := "\\btill(s)?\\b"
const NOTE := "\\bnotes?\\b"
## Lone lowercase words the code uses as keys (the 3D models' data).
const INTERNAL := ["centre"]
## Words that make "note" mean money.
const MONEY := "\\$|\\b(cash|coins?|change|money|drawer|pay|paid|bills?|ones?|fives?|tens?|twenty|twenties|fifty|fifties|hundreds?|dollars?|cents?|quarters?|dimes?|nickels?|penn(y|ies))\\b"


func _init() -> void:
	var british := _regex("(?i)(" + "|".join(PackedStringArray(BRITISH)) + ")")
	var till := _regex("(?i)" + TILL)
	var note := _regex("(?i)" + NOTE)
	var money := _regex("(?i)" + MONEY)
	var word := _regex("^[a-z0-9_]+$")
	var found := 0
	var files := _scripts("res://")
	files.sort()
	for path in files:
		for literal in _literals(FileAccess.get_file_as_string(path)):
			var text: String = literal[1]
			# Paths and snake_case names (colour_sheet, save keys) are internal.
			if text.begins_with("res://") or text.begins_with("user://") or text in INTERNAL or (text.contains("_") and not text.contains(" ")):
				continue
			var hit := british.search(text)
			if hit == null and word.search(text) == null:
				hit = till.search(text)
				if hit == null and (path.contains("cashdrawer") or money.search(text) != null):
					hit = note.search(text)
			if hit != null:
				found += 1
				print("%s:%d  [%s]  %s" % [path.trim_prefix("res://"), literal[0], hit.get_string(), text.c_escape()])
	print("spelling: %d British forms in %d scripts" % [found, files.size()])
	quit(1 if found > 0 else 0)


func _regex(pattern: String) -> RegEx:
	var r := RegEx.new()
	var err := r.compile(pattern)
	assert(err == OK, pattern)
	return r


func _scripts(folder: String) -> Array[String]:
	var out: Array[String] = []
	for sub in DirAccess.get_directories_at(folder):
		if not sub.begins_with(".") and sub != "tests":
			out.append_array(_scripts(folder.path_join(sub)))
	for file in DirAccess.get_files_at(folder):
		if file.ends_with(".gd") and not file.begins_with("test_"):
			out.append(folder.path_join(file))
	return out


## [line, text] for every string literal, skipping comments.
func _literals(source: String) -> Array:
	var out := []
	var line := 1
	var i := 0
	var n := source.length()
	while i < n:
		var c := source[i]
		if c == "\n":
			line += 1
		elif c == "#":
			while i + 1 < n and source[i + 1] != "\n":
				i += 1
		elif c == "\"" or c == "'":
			var close := c.repeat(3) if source.substr(i, 3) == c.repeat(3) else c
			var start_line := line
			var start := i + close.length()
			i = start
			while i < n and source.substr(i, close.length()) != close:
				if source[i] == "\\":
					i += 1
				if i < n and source[i] == "\n":
					line += 1
				i += 1
			out.append([start_line, source.substr(start, i - start)])
			i += close.length() - 1
		i += 1
	return out
