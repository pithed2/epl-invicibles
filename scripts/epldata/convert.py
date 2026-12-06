"""Convert the epldata R package (github.com/pssguy/epldata, MIT) into game JSON.

Covers Premier League 1992-93 to 2017-18.

Usage (Python 3.10+):
    pip install pyreadr pandas
    git clone --depth 1 https://github.com/pssguy/epldata scripts/cache/epldata
    python scripts/epldata/convert.py scripts/cache/epldata data/epl

Writes one file per season (data/epl/seasons/1995-96.json) plus
data/epl/players.json and data/epl/clubs.json.

Rules (see docs/PLAN.md sections 4 and 8.3):
- A match lasts 90 minutes. Goal minutes are 1-90 (added time folded in).
- Starter: on at 0. Sub: on at time_on. Off at time_off, else 90.
- Sub minute 99 means unknown (nearly all subs 1992-93 to 1997-98): we use 71.
- Players sent off are recorded by epldata as playing on (no dismissal minute).
- Assists: epldata credits up to 2 per goal. The lowest assist_id per goal is
  the primary assist (matches official counts better); the rest are secondary.
- penAssists: primary assists on penalty goals (epldata credits the player
  fouled). Included in `assists`; subtract for open-play/set-piece creation.
- Unused substitutes (not started, never came on) are dropped.
- Own goals: epldata lists them as goals by a pseudo-player OWNGOAL on the
  team that benefits. They count in scores and on-pitch GF/GA, not for any player.
- 11 of 9,880 scores differ from the Fjelstul database. SCORE_FIXES applies
  Fjelstul's score for these (it is checked against official tables).
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd
import pyreadr

# epldata short names -> display names. Keep in sync with data/epl/clubs.json.
CLUB_NAMES = {
    "Arsenal": "Arsenal", "Aston Villa": "Aston Villa", "Barnsley": "Barnsley",
    "Birmingham C": "Birmingham City", "Blackburn": "Blackburn Rovers",
    "Blackpool": "Blackpool", "Bolton": "Bolton Wanderers", "Bournemouth": "AFC Bournemouth",
    "Bradford C": "Bradford City", "Brighton": "Brighton & Hove Albion", "Burnley": "Burnley",
    "Cardiff C": "Cardiff City", "Charlton": "Charlton Athletic", "Chelsea": "Chelsea",
    "Coventry C": "Coventry City", "Crystal P": "Crystal Palace", "Derby Co.": "Derby County",
    "Everton": "Everton", "Fulham": "Fulham", "Huddersfield": "Huddersfield Town",
    "Hull C": "Hull City", "Ipswich T": "Ipswich Town", "Leeds U": "Leeds United",
    "Leicester C": "Leicester City", "Liverpool": "Liverpool", "Man. City": "Manchester City",
    "Man. Utd.": "Manchester United", "Middlesbro": "Middlesbrough", "Newcastle U": "Newcastle United",
    "Norwich C": "Norwich City", "Nottm Forest": "Nottingham Forest", "Oldham": "Oldham Athletic",
    "Portsmouth": "Portsmouth", "QPR": "Queens Park Rangers", "Reading": "Reading",
    "Sheff. Utd.": "Sheffield United", "Sheff. Wed.": "Sheffield Wednesday",
    "Southampton": "Southampton", "Stoke C": "Stoke City", "Sunderland": "Sunderland",
    "Swansea": "Swansea City", "Swindon T": "Swindon Town", "Tottenham H": "Tottenham Hotspur",
    "Watford": "Watford", "West Brom": "West Bromwich Albion", "West Ham U": "West Ham United",
    "Wigan Ath.": "Wigan Athletic", "Wimbledon": "Wimbledon", "Wolves": "Wolverhampton Wanderers",
}

POSITIONS = {"G": "GK", "Goalkeeper": "GK", "D": "DF", "Defender": "DF",
             "M": "MF", "Midfielder": "MF", "F": "FW", "Forward": "FW"}

# Scores where epldata disagrees with the Fjelstul English Football Database.
# Fjelstul's results are cross-checked against official final tables, so we
# take its score. Goals missing from epldata also lack scorer and minute, so
# on-pitch GF/GA for these matches stays incomplete.
SCORE_FIXES = {
    ("1992-11-28", "Oldham Athletic", "Middlesbrough"): (4, 1),  # epldata had 2-1
    ("1993-01-09", "Chelsea", "Manchester City"): (2, 4),  # epldata had 2-3
    ("1993-01-27", "Aston Villa", "Sheffield United"): (3, 1),  # epldata had 2-1
    ("1993-04-20", "Middlesbrough", "Tottenham Hotspur"): (3, 0),  # epldata had 2-0
    ("1994-10-29", "Southampton", "Leeds United"): (1, 3),  # epldata had 1-2
    ("1994-11-19", "Queens Park Rangers", "Leeds United"): (3, 2),  # epldata had 3-3
    ("1999-10-16", "Wimbledon", "Bradford City"): (3, 2),  # epldata had 3-1
    ("2009-03-11", "Fulham", "Blackburn Rovers"): (1, 2),  # epldata had 0-0
    ("2013-11-09", "Southampton", "Hull City"): (4, 1),  # epldata had 3-1
    ("2014-09-15", "Hull City", "West Ham United"): (2, 2),  # epldata had 2-1
    ("2016-12-05", "Middlesbrough", "Hull City"): (1, 0),  # epldata had 0-0
}

# epldata uses 99 for "substitution minute unknown". This covers almost every
# sub from 1992-93 to 1997-98. We use 71, the median known sub minute
# (1998-99 onward), and flag those seasons as estimated.
UNKNOWN_SUB_MINUTE = 99
ESTIMATED_SUB_MINUTE = 71

PSEUDO_OWN_GOAL = "OWNGOAL"  # epldata's placeholder scorer for own goals

RED_CODES = {"R", "P", "p", "Z", "X", "YY", "T"}  # straight red or second yellow
YELLOW_CODES = {"Y", "y", "P", "p", "Z", "YY", "YW"}


def slug(name: str) -> str:
    return "".join(c.lower() if c.isalnum() else "-" for c in name).strip("-").replace("--", "-")


def season_label(start_year: int) -> str:
    return f"{start_year}-{str(start_year + 1)[-2:]}"


def load(src: Path, name: str) -> pd.DataFrame:
    return next(iter(pyreadr.read_r(str(src / "data" / f"{name}.rda")).values()))


def main(src: Path, out: Path) -> None:
    games = load(src, "games")
    game_team = load(src, "game_team")
    pg = load(src, "player_game")
    player_team = load(src, "player_team")
    players = load(src, "players")
    goals = load(src, "goals")
    assists = load(src, "assists")

    # --- normalise types -------------------------------------------------
    for c in ["own_goals", "missed_penalties"]:
        pg[c] = pd.to_numeric(pg[c], errors="coerce").fillna(0).astype(int)
    for df, cols in [(pg, ["team_game_id", "player_team_id"]),
                     (game_team, ["team_game_id", "game_id"]),
                     (player_team, ["player_team_id"])]:
        for c in cols:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        before = len(df)
        df.dropna(subset=cols, inplace=True)
        if len(df) < before:
            print(f"warning: dropped {before - len(df)} rows with missing {cols}")
        for c in cols:
            df[c] = df[c].astype(int)
    games["date"] = pd.to_datetime(games["game_date"]).dt.date
    games["season"] = games["date"].map(lambda d: d.year if d.month >= 7 else d.year - 1)

    gt = game_team.merge(games[["game_id", "date", "season"]], on="game_id")
    pt = player_team[["player_team_id", "player_id", "team"]].rename(columns={"team": "pt_team"})
    app = pg.merge(gt, on="team_game_id").merge(pt, on="player_team_id")
    mismatch = (app["team"] != app["pt_team"]).sum()
    if mismatch:
        print(f"warning: {mismatch} appearances where player_team club differs from match club")
    app["caution"] = app["caution"].fillna("").str.strip()

    for c in ["time_on", "time_off"]:
        app[c + "_est"] = app[c] == UNKNOWN_SUB_MINUTE
        app[c] = app[c].where(~app[c + "_est"], ESTIMATED_SUB_MINUTE).clip(upper=90)

    # Drop unused subs.
    app = app[app["start"] | (app["time_on"] > 0)].copy()
    app["on"] = app["time_on"].where(~app["start"], 0)
    app["off"] = app["time_off"].where(app["time_off"] > 0, 90)
    app["minutes"] = (app["off"] - app["on"]).clip(lower=0)

    # --- goals -----------------------------------------------------------
    g = goals.merge(pg[["player_game_id", "team_game_id"]], on="player_game_id")
    g = g.merge(game_team[["team_game_id", "game_id"]], on="team_game_id")
    g["goal_id"] = pd.to_numeric(g["goal_id"]).astype(int)
    a = assists.copy()
    a["goal_id"] = pd.to_numeric(a["goal_id"]).astype(int)
    a["assist_id"] = pd.to_numeric(a["assist_id"]).astype(int)
    a["rank"] = a.groupby("goal_id")["assist_id"].rank(method="first")

    # Own goals are already in `goals`, credited to a pseudo-player "OWNGOAL"
    # on the team that benefits. So the score is the plain count of goals rows.
    # (Adding the player_game.own_goals column as well double-counts them.)
    tg_goals = g.groupby("team_game_id").size().to_dict()
    other_side = {}
    for gid, grp in game_team.groupby("game_id"):
        ids = list(grp["team_game_id"])
        if len(ids) == 2:
            other_side[ids[0]], other_side[ids[1]] = ids[1], ids[0]
    score = {tg: tg_goals.get(tg, 0) for tg in game_team["team_game_id"]}

    # Goal events with minute and scoring team_game, for on-pitch GF/GA.
    events = defaultdict(list)  # game_id -> [(minute, scoring team_game_id)]
    for r in g.itertuples():
        events[r.game_id].append((int(r.time), int(r.team_game_id)))

    out.mkdir(parents=True, exist_ok=True)
    (out / "seasons").mkdir(exist_ok=True)

    player_info = players.drop_duplicates("player_id").set_index("player_id")
    all_players = {}
    clubs_seen = set()
    report = []
    fixes_used = set()

    for season, sgames in games.groupby("season"):
        label = season_label(int(season))
        sgt = gt[gt["season"] == season]
        venue = sgt.set_index("team_game_id")[["game_id", "venue", "team"]]
        tg_by_game = {gid: grp.set_index("venue")["team_game_id"].to_dict()
                      for gid, grp in sgt.groupby("game_id")}

        matches, bad = [], 0
        tg_points = {}
        for gid, sides in sorted(tg_by_game.items(), key=lambda kv: kv[0]):
            if "H" not in sides or "A" not in sides:
                bad += 1
                continue
            h, aw = sides["H"], sides["A"]
            date = sgames.loc[sgames["game_id"] == gid, "date"].iloc[0]
            home, away = venue.loc[h, "team"], venue.loc[aw, "team"]
            fix = SCORE_FIXES.get((date.isoformat(), CLUB_NAMES[home], CLUB_NAMES[away]))
            if fix:
                score[h], score[aw] = fix
                fixes_used.add((date.isoformat(), CLUB_NAMES[home], CLUB_NAMES[away]))
            hg, ag = score[h], score[aw]
            tg_points[h] = 3 if hg > ag else 1 if hg == ag else 0
            tg_points[aw] = 3 if ag > hg else 1 if hg == ag else 0
            clubs_seen.update([home, away])
            m = {"id": int(gid), "date": date.isoformat(),
                 "home": slug(CLUB_NAMES[home]), "away": slug(CLUB_NAMES[away]),
                 "hg": int(hg), "ag": int(ag)}
            if fix:
                m["scoreFixed"] = True
            matches.append(m)
        matches.sort(key=lambda m: (m["date"], m["id"]))

        sapp = app[app["season"] == season]
        # Per team-season totals.
        team_tg = sgt.groupby("team")["team_game_id"].apply(list).to_dict()
        team_stats = {}
        for team, tgs in team_tg.items():
            gf = sum(score[t] for t in tgs)
            ga = sum(score[other_side[t]] for t in tgs if t in other_side)
            pts = sum(tg_points.get(t, 0) for t in tgs)
            team_stats[team] = {"played": len(tgs), "gf": gf, "ga": ga, "pts": pts}

        # On-pitch goals per appearance (goals with minutes only; own goals have none).
        rows = []
        for r in sapp.itertuples():
            gf = ga = 0
            for minute, scorer_tg in events.get(r.game_id, []):
                if r.on < minute <= r.off:
                    if scorer_tg == r.team_game_id:
                        gf += 1
                    else:
                        ga += 1
            rows.append((r.player_game_id, gf, ga))
        onp = pd.DataFrame(rows, columns=["player_game_id", "on_gf", "on_ga"])
        sapp = sapp.merge(onp, on="player_game_id")

        sg = g[g["game_id"].isin(sgames["game_id"])]
        goal_rows = sg.merge(app[["player_game_id", "player_id", "team"]], on="player_game_id")
        sa = a.merge(app[["player_game_id", "player_id", "team"]], on="player_game_id")
        sa = sa[sa["goal_id"].isin(sg["goal_id"])]
        pen_goal_ids = set(sg.loc[sg["play"] == "P", "goal_id"])
        sa = sa.assign(on_pen=sa["goal_id"].isin(pen_goal_ids))

        out_players = []
        for (pid, team), grp in sapp.groupby(["player_id", "team"]):
            if pid == PSEUDO_OWN_GOAL:
                continue
            pgoals = goal_rows[(goal_rows.player_id == pid) & (goal_rows.team == team)]
            pas = sa[(sa.player_id == pid) & (sa.team == team)]
            started = grp[grp["start"]]
            pts_starts = sum(tg_points.get(t, 0) for t in started["team_game_id"])
            info = player_info.loc[pid] if pid in player_info.index else None
            name = (" ".join(str(x).strip() for x in (info.first_name, info.last_name)
                             if pd.notna(x) and str(x).strip())
                    if info is not None else pid) or pid
            pos = POSITIONS.get(str(info.position).strip(), "") if info is not None else ""
            all_players[pid] = {"id": pid, "name": name, "pos": pos,
                                "born": str(info.birth_date)[:10] if info is not None and pd.notna(info.birth_date) else None}
            ts = team_stats[team]
            out_players.append({
                "id": pid, "club": slug(CLUB_NAMES[team]), "pos": pos,
                "apps": int(len(grp)), "starts": int(len(started)),
                "minutes": int(grp["minutes"].sum()),
                "goals": int(len(pgoals)),
                "penGoals": int((pgoals["play"] == "P").sum()),
                "headers": int((pgoals["method"] == "H").sum()),
                "assists": int((pas["rank"] == 1).sum()),
                "assists2": int((pas["rank"] > 1).sum()),
                "penAssists": int(((pas["rank"] == 1) & pas["on_pen"]).sum()),
                "yellows": int(grp["caution"].isin(YELLOW_CODES).sum()),
                "reds": int(grp["caution"].isin(RED_CODES).sum()),
                "ownGoals": int(grp["own_goals"].sum()),
                "pensMissed": int(grp["missed_penalties"].sum()),
                "onGF": int(grp["on_gf"].sum()), "onGA": int(grp["on_ga"].sum()),
                "ptsInStarts": int(pts_starts),
                "teamPlayed": ts["played"], "teamGF": ts["gf"], "teamGA": ts["ga"], "teamPts": ts["pts"],
            })
        out_players.sort(key=lambda p: (p["club"], -p["minutes"]))

        clubs = sorted(
            ({"id": slug(CLUB_NAMES[t]), "name": CLUB_NAMES[t], **team_stats[t]} for t in team_tg),
            key=lambda c: (-c["pts"], -(c["gf"] - c["ga"]), -c["gf"]))
        est_subs = int((sapp["time_on_est"] | sapp["time_off_est"]).sum())
        doc = {"season": label, "source": "epldata",
               "notes": {"estimatedSubMinutes": est_subs, "scoreFixes": sum(1 for m in matches if m.get("scoreFixed"))},
               "clubs": clubs,
               "matches": matches, "players": out_players}
        (out / "seasons" / f"{label}.json").write_text(json.dumps(doc, separators=(",", ":")))
        report.append(f"{label}: {len(matches)} matches, {len(clubs)} clubs, "
                      f"{len(out_players)} player-club rows, champion {clubs[0]['name']} {clubs[0]['pts']} pts"
                      + (f", {bad} matches skipped" if bad else "")
                      + (f", {est_subs} sub minutes estimated" if est_subs else ""))

    (out / "players.json").write_text(json.dumps(sorted(all_players.values(), key=lambda p: p["id"]),
                                                 separators=(",", ":")))
    (out / "clubs.json").write_text(json.dumps(
        sorted(({"id": slug(CLUB_NAMES[c]), "name": CLUB_NAMES[c], "epldata": c} for c in clubs_seen),
               key=lambda c: c["id"]), indent=1))
    print("\n".join(report))
    unused = set(SCORE_FIXES) - fixes_used
    if unused:
        print(f"warning: {len(unused)} score fixes did not match a match: {sorted(unused)}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]))
