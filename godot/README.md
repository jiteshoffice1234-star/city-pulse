# Godot audit (run through Godot MCP)

`audit.gd` loads `city.json` (the same real footprint data the web map uses) in Godot 4.3 headless and prints footprint statistics. It was launched through Coding-Solo/godot-mcp (MIT) using its `run_project` and `get_debug_output` tools. No heights are invented; this only measures polygon areas.

Result on the current data: 31,215 buildings, total footprint 6,371,641 m2, mean 204.1 m2, largest 33,796 m2.
