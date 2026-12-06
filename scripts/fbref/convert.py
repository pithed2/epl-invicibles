"""Build totals-only season files for 2018-19 onward from FBref "Player Standard
Stats" CSV exports (one league-wide CSV per season, exported by hand) plus
openfootball match results.

Usage:
    # results (CC0): one file per season
    for s in 2018-19 ... 2025-26; do
      curl -o scripts/cache/openfootball/$s.json \
        https://raw.githubusercontent.com/openfootball/football.json/master/$s/en.1.json
    done
    python scripts/fbref/convert.py data/fbref scripts/cache/openfootball \
        scripts/cache/premier_league_dataset data/epl

Run it AFTER scripts/epldata/convert.py and scripts/positions/build.py: those
rewrite players.json, clubs.json and positions.json from epldata only, and this
script adds the new seasons' players, clubs and positions on top.

What it does:
- Players already in epldata (2017-18 or earlier) keep their epldata id, matched
  by name + birth year. New players get id "FB" + FBref's player id.
- Positions for new players come from Transfermarkt (same season, surname +
  birth year). Existing players keep their epldata-era position.
- Season totals only, no lineups: hasOnOff is false, and on/off fields are set
  to the player's pro-rata share of the team record, so they carry no signal (D15).
- Team record and fixtures come from openfootball. Each club's goal total is
  checked against the FBref goals of its players (own goals make up the gap).
"""

from __future__ import annotations

import csv
import json
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "positions"))
from build import COMPATIBLE, DETAIL_TO_GROUP, date_variants  # noqa: E402

# FBref squad name -> (club id, display name). Display names match clubs.json.
FBREF_CLUBS = {
    "Arsenal": "arsenal", "Aston Villa": "aston-villa", "Bournemouth": "afc-bournemouth",
    "Brentford": "brentford", "Brighton": "brighton--hove-albion", "Burnley": "burnley",
    "Cardiff City": "cardiff-city", "Chelsea": "chelsea", "Crystal Palace": "crystal-palace",
    "Everton": "everton", "Fulham": "fulham", "Huddersfield": "huddersfield-town",
    "Ipswich Town": "ipswich-town", "Leeds United": "leeds-united", "Leicester City": "leicester-city",
    "Liverpool": "liverpool", "Luton Town": "luton-town", "Manchester City": "manchester-city",
    "Manchester Utd": "manchester-united", "Newcastle": "newcastle-united", "Newcastle Utd": "newcastle-united",
    "Norwich City": "norwich-city", "Nottingham": "nottingham-forest", "Nott'ham Forest": "nottingham-forest",
    "Sheffield United": "sheffield-united", "Sheffield Utd": "sheffield-united", "Southampton": "southampton",
    "Sunderland": "sunderland", "Tottenham": "tottenham-hotspur", "Watford": "watford",
    "West Brom": "west-bromwich-albion", "West Ham": "west-ham-united", "Wolves": "wolverhampton-wanderers",
}
# FBref names that the fuzzy rules match to the wrong epldata player (checked by hand from the
# "matched with a different spelling" list): Johansen and Savic share a birth date, the Murphy
# twins share everything but a first name, Brereton Diaz is not Brahim Diaz.
NOT_EPLDATA = {"Stefan Johansen", "Jacob Murphy", "Ben Brereton Díaz"}
NEW_CLUB_NAMES = {"brentford": "Brentford", "luton-town": "Luton Town"}


TRANSLIT = str.maketrans({"ß": "ss", "ð": "d", "Ð": "d", "ø": "o", "Ø": "o", "æ": "ae", "Æ": "ae",
                          "ł": "l", "Ł": "l", "đ": "d", "Đ": "d", "ı": "i", "þ": "th", "Þ": "th"})


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.translate(TRANSLIT))
    s = s.encode("ascii", "ignore").decode().lower()
    return " ".join("".join(c if c.isalpha() or c == " " else " " for c in s).split())


def words(n: str) -> set[str]:
    return {t for t in n.split() if len(t) >= 3}


def of_slug(name: str) -> str:
    """openfootball team name -> club id."""
    n = norm(name.replace("&", "and"))
    for junk in (" fc", " afc"):
        n = n.removesuffix(junk)
    n = n.removeprefix("afc ")
    special = {"bournemouth": "afc-bournemouth", "brighton and hove albion": "brighton--hove-albion",
               "wolverhampton wanderers": "wolverhampton-wanderers", "west bromwich albion": "west-bromwich-albion"}
    return special.get(n, n.replace(" ", "-"))


def num(s: str) -> int:
    s = (s or "").replace(",", "").strip()
    return int(float(s)) if s else 0


def load_results(path: Path):
    doc = json.loads(path.read_text(encoding="utf-8"))
    matches, table = [], defaultdict(lambda: {"played": 0, "gf": 0, "ga": 0, "pts": 0})
    for i, m in enumerate(sorted(doc["matches"], key=lambda m: (m["date"], m.get("time", "")))):
        sc = m.get("score")
        ft = sc if isinstance(sc, list) else (sc or {}).get("ft")  # 2025-26 has a few bare [h, a] scores
        if not ft:
            raise SystemExit(f"{path.name}: no full-time score for {m['team1']} v {m['team2']} on {m['date']}")
        h, a = of_slug(m["team1"]), of_slug(m["team2"])
        hg, ag = ft
        matches.append({"id": i + 1, "date": m["date"], "home": h, "away": a, "hg": hg, "ag": ag})
        for t, f, g in ((h, hg, ag), (a, ag, hg)):
            r = table[t]
            r["played"] += 1; r["gf"] += f; r["ga"] += g
            r["pts"] += 3 if f > g else 1 if f == g else 0
    return matches, table


def read_fbref(path: Path):
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as f:
        for r in csv.reader(f):
            if len(r) < 25 or not r[0].strip().isdigit():  # group header rows and repeated "Rk" rows
                continue
            rows.append({
                "name": r[1].strip(), "pos": r[3].strip()[:2], "squad": r[4].strip(),
                "born": num(r[6]), "mp": num(r[7]), "starts": num(r[8]), "min": num(r[9]),
                "gls": num(r[11]), "ast": num(r[12]), "pk": num(r[15]), "pkatt": num(r[16]),
                "crdy": num(r[17]), "crdr": num(r[18]), "fbref": r[-1].strip(),
            })
    return rows


def main(fbref_dir: Path, results_dir: Path, tm_src: Path, out: Path) -> None:
    players = json.loads((out / "players.json").read_text(encoding="utf-8"))
    positions = json.loads((out / "positions.json").read_text(encoding="utf-8"))
    clubs = json.loads((out / "clubs.json").read_text(encoding="utf-8"))
    known_clubs = {c["id"] for c in clubs}

    # Existing epldata players, recent ones only (fewer namesakes).
    recent = set()
    for f in sorted((out / "seasons").glob("20*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("source") == "epldata" and d["season"] >= "2009-10":
            recent |= {p["id"] for p in d["players"]}
    by_full, by_sur, by_born = defaultdict(list), defaultdict(list), defaultdict(list)
    for p in players:
        if p["id"] not in recent or not p.get("born"):
            continue
        y = int(p["born"][:4])
        by_full[(norm(p["name"]), y)].append(p["id"])
        by_sur[(norm(p["name"]).split()[-1], y, norm(p["name"])[:1])].append(p["id"])
        by_born[p["born"]].append(p["id"])
    id_of_fbref: dict[str, str] = {}
    names_by_id = {p["id"]: p["name"] for p in players}
    fuzzy: list[str] = []
    new_players: dict[str, dict] = {}
    report, stats = [], Counter()

    for csv_path in sorted(fbref_dir.glob("*.csv")):
        label = csv_path.stem  # "2018-19"
        start = int(label[:4])
        matches, table = load_results(results_dir / f"{label}.json")
        if len(matches) != 380 or len(table) != 20:
            raise SystemExit(f"{label}: expected 380 matches / 20 clubs, got {len(matches)} / {len(table)}")

        # Transfermarkt squads for this season: surname -> [(name, birth year, position)]
        tm = defaultdict(list)
        for f in sorted((tm_src / "dataset" / "DATA_JSON" / f"Season_{start}").glob("*.json")):
            for p in json.loads(f.read_text(encoding="utf-8"))["players"]:
                born, pos = (p.get("dateOfBirth") or "")[:4], p.get("position") or ""
                if born.isdigit() and pos in DETAIL_TO_GROUP:
                    tm[norm(p["name"]).split()[-1] if norm(p["name"]) else ""].append(
                        (norm(p["name"]), int(born), pos, (p.get("dateOfBirth") or "")[:10]))

        rows = read_fbref(csv_path)
        goals_by_club = Counter()
        out_players = []
        for r in rows:
            club = FBREF_CLUBS.get(r["squad"])
            if club is None:
                raise SystemExit(f"{label}: unknown FBref squad {r['squad']!r}; add it to FBREF_CLUBS")
            if club not in table:
                raise SystemExit(f"{label}: {r['squad']} -> {club} is not in the openfootball results")
            goals_by_club[club] += r["gls"]
            if r["min"] == 0:
                continue

            # Stable id: an epldata player keeps his id, else FB<fbref id>.
            pid = id_of_fbref.get(r["fbref"])
            if pid is None:
                n = norm(r["name"])
                hit = by_full.get((n, r["born"])) or by_sur.get((n.split()[-1], r["born"], n[:1])) or []
                if not hit:
                    # Spelling differs ("Heung-Min Son" / "Son Heung-min", "Willy" / "Wilfredo Caballero").
                    # FBref has birth year only, so take the full birth date from Transfermarkt's
                    # squad list, then accept an epldata player born that day who shares a name word.
                    toks = words(n)
                    dobs = {c[3] for cs in tm.values() for c in cs if c[1] == r["born"] and words(c[0]) & toks}
                    if len(dobs) == 1:
                        dob = dobs.pop()
                        hit = [i for d in date_variants(dob) for i in by_born.get(d, [])
                               if words(norm(names_by_id[i])) & toks]
                if r["name"] in NOT_EPLDATA:
                    hit = []
                if len(set(hit)) == 1:
                    pid = hit[0]; stats["kept_epldata_id"] += 1
                    if norm(names_by_id[pid]) != n:
                        fuzzy.append(f"{r['name']} = {names_by_id[pid]}")
                else:
                    pid = "FB" + r["fbref"]; stats["new_id"] += 1
                id_of_fbref[r["fbref"]] = pid

            if pid not in positions:
                broad = r["pos"] if r["pos"] in COMPATIBLE else "MF"
                n = norm(r["name"])
                cands = [c for c in tm.get(n.split()[-1], []) if c[1] == r["born"]
                         and DETAIL_TO_GROUP[c[2]] in COMPATIBLE[broad]]
                if len({c[0] for c in cands}) > 1:
                    cands = [c for c in cands if c[0][:1] == n[:1]]
                details = {c[2] for c in cands}
                if len(details) == 1:
                    d = details.pop()
                    positions[pid] = {"group": DETAIL_TO_GROUP[d], "detail": d, "source": "transfermarkt"}
                    stats["position_tm"] += 1
                else:
                    group = {"GK": "GK", "DF": "CB", "MF": "CM", "FW": "ST"}[broad]
                    if group == "CB" and r["min"] >= 900 and r["ast"] / r["min"] * 90 > 0.08:
                        group = "FB"
                    positions[pid] = {"group": group, "detail": None, "source": "fbref"}
                    stats["position_fallback"] += 1
            if pid.startswith("FB") and pid not in new_players:
                new_players[pid] = {"id": pid, "name": r["name"], "pos": r["pos"] if r["pos"] in COMPATIBLE else "MF",
                                    "born": str(r["born"]) if r["born"] else None}

            t = table[club]
            share = r["min"] / (t["played"] * 90)
            out_players.append({
                "id": pid, "club": club, "pos": r["pos"] if r["pos"] in COMPATIBLE else "",
                "apps": r["mp"], "starts": r["starts"], "minutes": r["min"],
                "goals": r["gls"], "penGoals": r["pk"], "headers": 0,
                "assists": r["ast"], "assists2": 0, "penAssists": 0,
                "yellows": r["crdy"], "reds": r["crdr"], "ownGoals": 0, "pensMissed": r["pkatt"] - r["pk"],
                # No lineups: pro-rata shares of the team record, so on/off carries no signal.
                "onGF": round(t["gf"] * share), "onGA": round(t["ga"] * share),
                "ptsInStarts": round(t["pts"] * r["starts"] / t["played"]),
                "teamPlayed": t["played"], "teamGF": t["gf"], "teamGA": t["ga"], "teamPts": t["pts"],
            })

        # Cross-check: player goals can only fall short of team goals by own goals (a handful).
        for club, t in table.items():
            gap = t["gf"] - goals_by_club[club]
            if not 0 <= gap <= 8:
                raise SystemExit(f"{label} {club}: results say {t['gf']} goals, FBref players {goals_by_club[club]}")

        names = {c["id"]: c["name"] for c in clubs} | NEW_CLUB_NAMES
        for cid in table:
            if cid not in known_clubs:
                if cid not in NEW_CLUB_NAMES:
                    raise SystemExit(f"{label}: new club {cid}; add a display name to NEW_CLUB_NAMES")
                clubs.append({"id": cid, "name": NEW_CLUB_NAMES[cid], "fbref": True})
                known_clubs.add(cid)
        club_rows = sorted(({"id": c, "name": names[c], **t} for c, t in table.items()),
                           key=lambda c: (-c["pts"], -(c["gf"] - c["ga"]), -c["gf"]))
        out_players.sort(key=lambda p: (p["club"], -p["minutes"]))
        doc = {"season": label, "source": "fbref", "hasOnOff": False,
               "notes": {"estimatedSubMinutes": 0, "scoreFixes": 0},
               "clubs": club_rows, "matches": matches, "players": out_players}
        (out / "seasons" / f"{label}.json").write_text(json.dumps(doc, separators=(",", ":")))
        report.append(f"{label}: {len(rows)} FBref rows, {len(out_players)} with minutes, "
                      f"champion {club_rows[0]['name']} {club_rows[0]['pts']} pts")

    have = {p["id"] for p in players}
    players += [p for pid, p in new_players.items() if pid not in have]
    (out / "players.json").write_text(json.dumps(sorted(players, key=lambda p: p["id"]), separators=(",", ":")))
    (out / "positions.json").write_text(json.dumps(positions, separators=(",", ":"), sort_keys=True))
    (out / "clubs.json").write_text(json.dumps(sorted(clubs, key=lambda c: c["id"]), indent=1))
    print("\n".join(report))
    print(dict(stats))
    print(f"{len(fuzzy)} matched with a different spelling:", "; ".join(fuzzy))


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(*(Path(a) for a in sys.argv[1:]))
