"""Draws the architecture picture of the README. Needs the draw.io app and the house drawing kit."""
import os
import sys

sys.path.insert(0, os.path.expanduser("~/.claude/skills/drawio-diagrams"))
from drawio_kit import Diagram, HEAVY, build

d = Diagram("architecture", "Spoke & Pawl: who answers, who decides", 1120, 520)
d.lane(40, 70, 300, 360, "Rider's browser")
d.lane(410, 70, 300, 360, "Shop server")
d.lane(780, 70, 300, 360, "Outside")
d.box("chat", 80, 130, 220, 60, "AI Connect chat", "guards, approval card")
d.box("pages", 80, 230, 220, 60, "Shop pages", "forms work without AI")
d.box("key", 80, 330, 220, 60, "Passkey", "confirms one exact order")
d.box("mcp", 450, 130, 220, 60, "MCP server", "8 tools, 2 of them public")
d.box("api", 450, 230, 220, 60, "Shop API", "the same rules as the chat")
d.box("gate", 450, 330, 220, 60, "Fit and approval rules", "decide every write", HEAVY)
d.box("ai", 820, 130, 220, 60, "Rider's own AI", "or free answers")
d.box("db", 820, 330, 220, 60, "Postgres", "orders, stock, results")
d.edge("chat", (.5, 0), "ai", (.5, 0), wp=[(190, 112), (930, 112)], label="1")
d.edge("chat", (1, .5), "mcp", (0, .5), label="2")
d.edge("pages", (1, .5), "api", (0, .5), label="3")
d.edge("key", (1, .5), "gate", (0, .5), label="4")
d.edge("mcp", (1, .5), "gate", (1, .25), wp=[(692, 160), (692, 345)])
d.edge("api", (.5, 1), "gate", (.5, 0))
d.edge("gate", (1, .5), "db", (0, .5), label="5")
d.text(40, 445, 1040, 60, "1 The chat asks the rider's AI from the browser, never through the shop's server.  2 The AI's tool calls reach the shop.  3 The forms do the same without AI.<br>4 A passkey signs one exact order.  5 The rules check it again before anything is written.", 13)
build([d], os.path.join(os.path.dirname(os.path.abspath(__file__))))
