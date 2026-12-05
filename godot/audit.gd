extends Node
# Reads the real city-pulse building footprints (OSM/Overture data, metres from origin)
# and prints footprint statistics. Measured geometry only; no heights are invented.
func _ready():
	var f = FileAccess.open("res://city.json", FileAccess.READ)
	var d = JSON.parse_string(f.get_as_text())
	var b = d["b"]
	var n = b.size()
	var total = 0.0
	var big = 0.0
	var bins = {"<50":0,"50-100":0,"100-300":0,"300-1000":0,">1000":0}
	for e in b:
		var p = e[2]
		var a = 0.0
		var k = p.size()
		for i in range(0, k, 2):
			var j = (i + 2) % k
			a += p[i] * p[j + 1] - p[j] * p[i + 1]
		a = abs(a) / 2.0
		total += a
		big = max(big, a)
		if a < 50: bins["<50"] += 1
		elif a < 100: bins["50-100"] += 1
		elif a < 300: bins["100-300"] += 1
		elif a < 1000: bins["300-1000"] += 1
		else: bins[">1000"] += 1
	print("CITY-PULSE GODOT AUDIT (Godot ", Engine.get_version_info()["string"], ")")
	print("buildings: ", n)
	print("total footprint m2: ", snapped(total, 1))
	print("mean footprint m2: ", snapped(total / n, 0.1))
	print("largest footprint m2: ", snapped(big, 1))
	print("size bins m2: ", bins)
	print("roads: ", d["r"].size(), " rail: ", d["rail"].size(), " pois: ", d["pois"].size())
	await get_tree().create_timer(60.0).timeout
	get_tree().quit()
