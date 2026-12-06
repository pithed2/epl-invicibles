"""Attach detailed positions (Transfermarkt, via Samoilov2004/premier_league_dataset)
to epldata player IDs.

Usage:
    git clone --depth 1 https://github.com/Samoilov2004/premier_league_dataset scripts/cache/premier_league_dataset
    python scripts/positions/build.py scripts/cache/premier_league_dataset data/epl

Match rule: same normalised surname (last word of the name) AND birth date
within 1 day (or with day and month swapped). Else: exact birth date and same
first initial, if those candidates agree on one position. Unmatched players
fall back to their epldata broad position (GK/DF/MF/FW); unmatched
defenders with a high assist rate become full-backs.

Writes data/epl/positions.json: { epldataId: { group, detail, source } }.
"""

from __future__ import annotations

import json
import sys
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

DETAIL_TO_GROUP = {
    "Goalkeeper": "GK",
    "Centre-Back": "CB", "Sweeper": "CB", "Defender": "CB",
    "Left-Back": "FB", "Right-Back": "FB",
    "Defensive Midfield": "CM", "Central Midfield": "CM", "Midfielder": "CM",
    "Attacking Midfield": "AM", "Left Winger": "AM", "Right Winger": "AM",
    "Left Midfield": "AM", "Right Midfield": "AM",
    "Centre-Forward": "ST", "Second Striker": "ST", "Striker": "ST",
}
BROAD_TO_GROUP = {"GK": "GK", "DF": "CB", "MF": "CM", "FW": "ST"}

# A Transfermarkt position is accepted only if it fits epldata's broad
# position. This rejects wrong matches (e.g. a namesake born a day apart)
# and big career drift.
COMPATIBLE = {
    "GK": {"GK"},
    "DF": {"CB", "FB", "CM"},
    "MF": {"CM", "AM", "FB", "ST"},
    "FW": {"ST", "AM", "CM"},
}

# Hand fixes where the automatic match fails (bad birth date or spelling in
# epldata) or Transfermarkt's career position is wrong for his PL years.
MANUAL = {
    "VIEIRAP": "Defensive Midfield",  # epldata: "Patrik", born 1976-06-02 (real: 23rd)
    "PIRESR": "Left Winger",
    "ROONEYX": "Centre-Forward",  # epldata birth date wrong; matched a namesake
    "ALONSOM2": "Left-Back",  # PL years at Chelsea as left wing-back; TM now says CB
}

# Unmatched defenders: career (assists + secondary assists) per 90 above this
# are treated as full-backs. Matched players: CB median 0.04, FB median 0.10.
FB_ASSIST_RATE = 0.08


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return "".join(c for c in s if c.isalpha() or c == " ").strip()


def surname(name: str) -> str:
    parts = norm(name).split()
    return parts[-1] if parts else ""


def date_variants(born: str) -> set[str]:
    """Birth dates in the two sources can be 1 day apart (epldata time zone)
    and Transfermarkt sometimes swaps day and month. Return all near matches."""
    out = set()
    try:
        d = date.fromisoformat(born)
    except ValueError:
        return out
    for base in {d, *([date(d.year, d.day, d.month)] if d.day <= 12 else [])}:
        for delta in (-1, 0, 1):
            out.add((base + timedelta(days=delta)).isoformat())
    return out


def main(src: Path, out: Path) -> None:
    tm = defaultdict(list)  # surname -> [(full name, birth date, position)]
    for f in sorted((src / "dataset" / "DATA_JSON").glob("Season_*/*.json")):
        for p in json.loads(f.read_text(encoding="utf-8"))["players"]:
            born = (p.get("dateOfBirth") or "")[:10]
            pos = p.get("position") or ""
            if born and pos in DETAIL_TO_GROUP:
                tm[surname(p["name"])].append((p["name"], born, pos))

    players = json.loads((out / "players.json").read_text(encoding="utf-8"))
    career = defaultdict(lambda: (0, 0))  # id -> (assists incl. secondary, minutes)
    for f in sorted((out / "seasons").glob("*.json")):
        for ps in json.loads(f.read_text(encoding="utf-8"))["players"]:
            a, m = career[ps["id"]]
            career[ps["id"]] = (a + ps["assists"] + ps["assists2"], m + ps["minutes"])
    result, stats = {}, defaultdict(int)
    for p in players:
        if p["id"] in MANUAL:
            detail = MANUAL[p["id"]]
            result[p["id"]] = {"group": DETAIL_TO_GROUP[detail], "detail": detail, "source": "manual"}
            stats["manual"] += 1
            continue
        near = date_variants(p["born"] or "")
        ok = COMPATIBLE.get(p["pos"], set(DETAIL_TO_GROUP.values()))
        hit = [c for c in tm.get(surname(p["name"]), [])
               if c[1] in near and DETAIL_TO_GROUP[c[2]] in ok]
        if not hit:
            # Same birth date, any surname (nicknames, e.g. "Juninho"), if one position.
            hit = [c for cs in tm.values() for c in cs if c[1] == (p["born"] or "-")
                   and norm(c[0])[:1] == norm(p["name"])[:1]]
            if len({c[2] for c in hit}) != 1 or DETAIL_TO_GROUP[hit[0][2]] not in ok:
                hit = []
        if hit:
            detail = max({c[2] for c in hit}, key=lambda d: sum(1 for c in hit if c[2] == d))
            group = DETAIL_TO_GROUP[detail]
            if (group == "GK") != (p["pos"] == "GK"):
                stats["conflict_gk"] += 1
                group = BROAD_TO_GROUP.get(p["pos"], group)
            result[p["id"]] = {"group": group, "detail": detail, "source": "transfermarkt"}
            stats["matched"] += 1
        else:
            group = BROAD_TO_GROUP.get(p["pos"], "CM")
            a, m = career.get(p["id"], (0, 0))
            if group == "CB" and m >= 900 and a / m * 90 > FB_ASSIST_RATE:
                group = "FB"
                stats["fallback_fb_by_assists"] += 1
            result[p["id"]] = {"group": group, "detail": None, "source": "epldata"}
            stats["fallback"] += 1

    (out / "positions.json").write_text(json.dumps(result, separators=(",", ":"), sort_keys=True))
    print(dict(stats), "of", len(players))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]))
