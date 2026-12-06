# EPL Invincibles: Game Design and Build Plan

Status: Draft 7 (2026-12-06). Section 6 has the built match engine and its calibration. Section 8.3 has the data source check. Section 4 (player stats) is adopted. Game modes are in Section 7.1. Open decisions are in Section 10. D3 is decided. Section 2.4 adds measured 82-0 engine data.

## 1. Goal

Build a web game. The player drafts a Premier League squad from real players of the Premier League era (1992-93 to 2025-26). The game then simulates one season. The player must finish the 38 league matches unbeaten. Draws are permitted.

In the Full Season ruleset, the squad also plays FA Cup, EFL Cup and UEFA Champions League matches. The results of these matches do not count. These matches use the squad's energy (see Section 5). The Classic ruleset has league matches only (see Section 7.1).

Players can play solo or against friends. The game stores all runs, seasons and stats.

### 1.1 Corrections to the brief

- The FA Premier League was founded in February 1992. The first matches were on 15 August 1992. Season 1 is 1992-93.
- Seasons 1992-93, 1993-94 and 1994-95 had 22 clubs and 42 league matches. The 38-match format started in 1995-96. See decision D2.
- The EFL Cup had many sponsor names (Coca-Cola Cup, Worthington Cup, Carling Cup). The game uses one name: "League Cup".
- Before 1997-98, only league champions entered the Champions League. The format also changed in 2024-25 (an 8-match league phase). The game uses one fixed calendar template for each era. See Section 5.2.
- 2026-27 is in progress. Do not include it until it ends.

## 2. How NBA 82-0 works (reverse engineered)

Sources: 82-0-challenge.com (How to Play, How It's Calculated, Cap Mode pages). The site does not publish exact formulas. The items below marked "inferred" are our reconstruction.

### 2.1 Game flow

1. Spin. The game gives a random franchise and decade (example: Chicago, 1990s).
2. Skip (optional). Each game has 1 team skip and 1 era skip.
3. Pick. The user selects 1 player from that franchise-decade roster. The list shows PPG, RPG, APG, SPG, BPG.
4. Place. The player goes into an open position (PG, SG, SF, PF, C). The player must have played that position. Each position takes 1 player.
5. Repeat until the 5 positions are full.
6. Simulate. The engine gives a projected record (0-82 to 82-0) and the "biggest weakness".

### 2.2 Engine

- Inputs: each player's per-game PTS, REB, AST, STL, BLK.
- Era adjustment: the engine deflates pace-inflated stats to a common baseline.
- The engine sums each category across the 5 players.
- Win curve: non-linear. Each extra win costs more strength. 55 to 60 wins is cheap. 75 to 80 wins is very expensive.
- Category floor: a category near zero caps the record. A balanced team beats a team with high scoring and zero blocks.
- Cap Mode example: 82-0 is possible only at weighted strength >= 0.80 with no category below 0.55 (Level 1).
- Inferred (82-0-challenge.com; see Section 2.4 for measured data from 82-0.com): the engine normalises each category to 0..1, takes a weighted sum, applies the floor rule, and maps the result to an expected win percentage. Then it rolls each game (or the season) with randomness.

### 2.3 Modes

| Mode | Rule |
|---|---|
| Classic | All teams and eras |
| Salary Cap | Budget ($120 at Level 1, minus $10 each level, floor $30). Player price comes from the production score. Unspent budget adds 0.3 rating per $1. Score = levels cleared. |
| No MVPs | Removes the most expensive greats |
| One Franchise | Draft from one franchise only |
| One Decade | Draft from one decade only |
| Era Mode | One player per decade |
| Hard Mode | Steeper win curve |
| Daily Run | Same spins for all users each day (inferred) |
| Hoop IQ | Stats hidden. Players listed A-Z, not best first. (82-0.com name; 82-0-challenge.com calls it Blind Draft.) |

### 2.4 Measured engine (from bharthun7/82-0-formula)

Source: https://github.com/bharthun7/82-0-formula. The author used a browser robot to play 3,000 Classic games on 82-0.com and recorded each player's stats, the team Score and the Wins. We re-ran the regression on the author's CSV files (our own code; the repo has no license, so we copy no code).

Important: 82-0.com (the original app) and 82-0-challenge.com (Sections 2.1 to 2.3) are different sites. Their engines may differ. Where they conflict, the measured data below is stronger evidence for 82-0.com.

Findings:

1. Score is a linear weighted sum of team totals (R2 = 0.998):
   Score = 0.35 PTS + 0.72 REB + 0.65 AST + 0.40 STL + 1.12 BLK + 1.3
   Rare stats have higher weights. One block is worth about 3 points. This is close to z-scoring each category.
2. Wins come from Score only, with no randomness. Every team with the same Score got the same Wins (657 of 657 repeated Scores).
3. The win curve is close to linear: Wins = 0.78 x Score - 5.7 (R2 = 0.999). The curve is a little steeper at both ends (S shape). It is not "brutal at the top". About 1.2 Score points buy 1 win near 82.
4. 82-0 needs Score of about 109.5. Only 1 of 3,000 teams got there (Iverson, Jordan, Kobe, Garnett, Elvin Hayes).
5. No floor rule is visible. Residuals do not correlate with any category. The "weakest category caps your record" rule (82-0-challenge.com) is not in this data.

Limits of this data: unknown capture date (the engine may have changed since), Classic mode only, skips and rerolls not used, pick methods biased to high scorers.

What this changes in our plan:

- Ratings (Section 4): keep z-scored categories. The measured weights support this.
- Floor rule (Section 6, step 6): remove it. In football, the goals-against side of the model already punishes a weak defence. Draws are permitted, so defence matters more for an unbeaten season.
- Randomness: 82-0 is a pure draft puzzle. The dice are in the spins, not in the season. Our plan adds match randomness. This is a real design change. See D7.

### 2.5 What 82-0 does not have

- No opponents. The schedule is abstract.
- No fatigue, injuries or rotation.
- No accounts. Social play is "share your record".

Our game adds all three. These additions are the main difference from 82-0. Note: 82-0 is a third-party game. We copy mechanics only. Do not use its name, art or branding.

## 3. Translation table: NBA to EPL

| 82-0 concept | EPL Invincibles concept |
|---|---|
| Franchise + decade spin | Club + season spin (example: Leeds United, 1999-2000). Season is more specific than decade because squads change each year. |
| 5 positions | Formation slots. The user picks a formation (4-4-2, 4-3-3, 3-5-2, 4-2-3-1). Then 11 slots filled from 6 position groups: GK, CB, FB, CM, AM, ST (Section 4.3). |
| (none) | Bench: 5 extra picks for rotation, Full Season ruleset only. Classic = 11 spins, Full Season = 16 spins. |
| 1 team skip + 1 era skip | 2 club skips + 2 season skips (more spins, so more skips). |
| PTS, REB, AST, STL, BLK | 7 categories: Finishing, Creating, Defending, Goalkeeping, Winning, Availability, Discipline. Weighted by position group (Section 4). |
| Era adjustment | Z-score each stat within its own season. |
| 82 games | 38 league matches against real opponents from a "host season". |
| Win curve | Per-match result model (Section 6). |
| Record 82-0 | Unbeaten: W + D = 38, L = 0. Rank by points (max 114), then goal difference. Benchmark: Arsenal 2003-04, W26 D12 L0, 90 pts. |
| Salary Cap mode | Transfer Budget mode. Prices in GBP m. |
| One Franchise | One Club |
| One Decade | One Era (90s / 00s / 10s / 20s) |
| No MVPs | No Legends (remove the top 5% by price) |

## 4. Player values

Status: ADOPTED by Andy 2026-12-06 (D10 to D13).

### 4.1 Rule: one stat set for all eras

Every stat must exist for every season from 1992-93. If a stat starts later (tackles, interceptions, saves and xG start about 2006-07 or later), we do not use it. Reason: a 1994 defender and a 2018 defender must be rated on the same scale. Otherwise the modern player always looks better because he has more data.

### 4.2 Raw data per player-season

| Field | Source (1992-93 on) | Confidence the data exists and is usable |
|---|---|---|
| Appearances, starts, sub appearances | FBref, PL site, Transfermarkt | 0.95 |
| Minutes | FBref match logs. If missing, estimate (starts x 85 + subs x 20). | 0.85 |
| Goals, penalty goals | All sources | 0.95 |
| Assists | FBref finished a full assist record back to 1992-93 in Dec 2023. Early-season assists are less consistent. | 0.8 |
| Yellow and red cards | FBref, Transfermarkt | 0.85 |
| Match lineups and minutes for each match | FBref match logs, Transfermarkt match reports. Needed for 4.5. | 0.6 (not yet checked after FBref's Jan 2026 data loss) |
| Detailed position (CB, LB, DM, LW...) | Transfermarkt main position. FBref only has GK/DF/MF/FW. | 0.75 |
| Team results for each match | openfootball, football-data.co.uk | 0.95 |

### 4.3 Position groups

Six groups. Each group has its own category weights and its own z-score pool (a CB is compared only with other CBs from the same season).

| Group | Includes | Formation slots it can fill |
|---|---|---|
| GK | Goalkeeper | GK |
| CB | Centre-back, sweeper | CB |
| FB | Full-back, wing-back | LB, RB, LWB, RWB (CB at 10% penalty) |
| CM | Defensive mid, central mid | DM, CM (AM at 10% penalty) |
| AM | Attacking mid, winger | AM, LM, RM, LW, RW |
| ST | Centre-forward, second striker | ST (AM/W at 10% penalty) |

A player who played more than one role (example: Lampard CM/AM) gets both tags. This is the same as 82-0, where a player can only go in a position he played.

### 4.4 Categories

Each category is a z-score within (season, position group). This removes era effects (goals per match was about 2.65 in 1992-93 and about 3.3 in 2023-24).

| Category | Formula | Notes |
|---|---|---|
| Finishing | Non-penalty goals per 90 | Penalties added at 0.3 weight |
| Creating | (Assists - penalty-won assists) per 90 | epldata credits the player fouled for a penalty with an assist. These skew to FW (7.7% of FW assists vs 3.9% for MF, 2004-05/2010-11/2016-17), so they are removed. |
| Defending | Team goals against per 90 while on pitch, team-adjusted (4.5) | Lower is better |
| Goalkeeping | Same as Defending, plus clean-sheet rate in his starts | GK only |
| Winning | Team points per match in his starts, team-adjusted (4.5) | Captures what stats miss (leaders, holding mids) |
| Availability | Share of team league minutes played | Rewards the ever-present. Also needed for Full Season fatigue. |
| Discipline | Cards per 90 (red = 3 yellows) | Negative. Small weight. |

Minimum sample: 900 minutes (10 full matches). Below this, the player is not in the spin list.

### 4.5 Fix for "defender rating = team quality"

The problem: there are no individual defensive stats before about 2006. So "goals against" belongs to the team. A squad player at a great defensive team looks great.

The fix: on/off adjustment with shrinkage.

1. For each player, calculate team goals against per 90 when he is on the pitch (on) and when he is not (off). Same for points per match (Winning).
2. Impact = off minus on. Positive Impact means the team defends better with him.
3. Shrink Impact toward 0 by sample size: shrunk = Impact x off_minutes / (off_minutes + k). Use k = 900 minutes, tune in calibration. Reason: an ever-present has almost no "off" minutes, so his raw Impact is noise.
4. Defending = 0.5 x team defence z-score + 0.5 x shrunk Impact z-score.

Why keep 50% team credit: in 82-0, stats also come from team context (pace, usage). Drafting "Tony Adams, Arsenal 1997-98" should feel strong. Pure on/off is too noisy for one season (confidence 0.5 that it means anything for a single player-season alone). Pure team credit makes the back-up CB at a title team as good as the starter. 50/50 is the middle. See D10.

Known limits:
- On/off needs match lineups with minutes (confidence 0.6 that we can get these for all seasons). If we cannot, the fallback is team credit x minutes share. A back-up then gets less credit, but two starters at one club are still equal.
- Opponent strength is not adjusted. A player who missed the easy matches looks worse. Accept this for v1.

### 4.6 Position weights

Category weights for each group (each row sums to 1.00):

| Group | Finishing | Creating | Defending | Goalkeeping | Winning | Availability | Discipline |
|---|---|---|---|---|---|---|---|
| GK | 0 | 0 | 0 | 0.60 | 0.15 | 0.20 | 0.05 |
| CB | 0.07 | 0.03 | 0.55 | 0 | 0.15 | 0.15 | 0.05 |
| FB | 0.05 | 0.20 | 0.40 | 0 | 0.15 | 0.15 | 0.05 |
| CM | 0.15 | 0.25 | 0.25 | 0 | 0.15 | 0.15 | 0.05 |
| AM | 0.35 | 0.35 | 0.05 | 0 | 0.15 | 0.10 | 0 |
| ST | 0.60 | 0.15 | 0 | 0 | 0.15 | 0.10 | 0 |

Holding midfielders (Transfermarkt detail "Defensive Midfield") stay in the CM pool but use DM weights: Finishing 0.05, Creating 0.15, Defending 0.45, Winning 0.20, Availability 0.10, Discipline 0.05. Without this, Makelele and Vieira rated below goal-scoring CMs.

Goalkeeping uses the Defending formula for now (no clean sheets per player yet). GK weight 0.60 is applied to it.

Implemented in `lib/engine/ratings.ts` (2026-12-06). Report: `npm run ratings:report`.

Category z-scores are capped at +/-2.5, so one rare stat cannot dominate a rating.

Calibration to-do (review of first results, 2026-12-06):
- FB: top 3 (Riise 01-02, Harte 00-01, Irwin 92-93) are set-piece takers. Test lower FB Finishing/Creating weights.
- CB: Vidic and Ferdinand peak at 84-87, below Koscielny 13-14 (90). Test the team vs on/off split (teamShare) and the shrinkage constant.
- CM/DM: Keane 98-99 rates 72. Holding players at average defensive teams are under-rated.
- GK: no clean sheets per player yet.

Rating review (2026-12-06, Andy: "too many players are great"):
- Before: 309 of 8,572 player-seasons at 85+ (3.6%), 49 at 90+. 22 of the 81 strikers at 85+ played under 1,800 minutes.
- Change 1: per-90 Finishing and Creating are shrunk toward the group average by minutes / (minutes + 900). A part-time striker can no longer be "great".
- Change 2: above 80 Overall, each point counts 0.6 (topKnee 80, topSlope 0.6). 90 is now the top of the scale (Henry 2003-04, Lampard 2004-05, Pires 2003-04).
- After: 134 at 85+ (1.6%), 4 at 90+. Calibration refitted (R2 0.755 / 0.815). Points correlation 0.921.
- Still open: Riise 2001-02 and Harte 2000-01 are still the top FBs (88, 87). Keane 1998-99 is still 72.

Totals-only test (2026-12-06, `npm run totals-lab`). Question: if 2018-26 has season totals only (no lineups, so no on/off), are those defenders rated the same way? Test on 1992-2018, where we have both:
- Attackers barely move (AM/ST rank correlation 0.97-0.98, mean change about 1 point).
- Defenders move a lot: GK/CB/FB/DM rank correlation 0.75-0.80, mean change about 4 points, only about half within 3 points. Refitting the weights to copy the full model does not help (0.77-0.82). Totals cannot recover the on/off information.
- But the on/off information is noise. For defenders who stay at the same club, this season's on/off goals-against impact predicts next season's with r = 0.00 (on/off points: 0.01). Team goals against repeats with r = 0.64. So the gap between the two models is mostly the noise that on/off adds.
- Match engine: totals-only ratings predict real points as well as the full model (correlation 0.94 vs 0.93). This is partly circular, because team-record ratings follow the team's results.
- Effect if adopted: more elite CBs (85+: 66 vs 40 of 1,751), and all of them from strong defensive teams. Champions' XIs get much stronger defence, so `luck` must be tuned again (Arsenal 2003-04 goes to about 61% unbeaten at luck 0.6).
- D15 DECIDED by Andy 2026-12-06: keep the 50/50 model (team record + on/off) where on/off exists (1992-2018 epldata, and later seasons if Since92Stats sends lineups). Seasons with totals only use the team record only (teamShare 1), set by `hasOnOff: false` in the season file. Expect defenders in those seasons to differ by about 4 points on average from what the full model would give.

These are starting values. Calibration (Section 6) tunes them. The measured 82-0 weights (Section 2.4) give one lesson: rare stats get bigger weights. Z-scores do this for us.

### 4.7 Player rating (what the user sees)

- Overall = 70 + 8 x (weighted category z-score sum). Clamp to 40..99. Example: +2.5 z = 90.
- Show the Overall and the top 2 categories on the draft card (example: "88 CB. Defending A, Winning A").
- Football IQ mode hides all of this.
- Price (Transfer Budget mode) = convex function of Overall. About 2m at 60, about 30m at 95.

### 4.8 From players to the team (engine input)

Football has two sides, so the team gets two numbers, not one Score like 82-0.

Each position group sends its rating to Attack and Defence by a fixed split:

| Group | To Attack | To Defence |
|---|---|---|
| GK | 0 | 1.00 |
| CB | 0.10 | 0.90 |
| FB | 0.30 | 0.70 |
| CM | 0.50 | 0.50 |
| AM | 0.80 | 0.20 |
| ST | 0.95 | 0.05 |

- Team Attack = sum over the XI of (player Overall x Attack split), divided by the sum of the splits. Same for Defence.
- GK counts double in Defence (one player, big effect).
- Formation slots force balance: every XI has 1 GK, 3-5 defenders, and so on. This takes the place of 82-0's "one player per position" rule.
- Section 6 turns Attack and Defence (with fatigue in Full Season) into expected goals for and against.

### 4.9 Checks before we trust it

- Top 10 by group must look right to a fan. Examples we expect high: Henry 2003-04, Shearer 1994-95, Salah 2017-18 (ST/AM); Terry 2004-05, Van Dijk 2018-19 (CB); Schmeichel 1995-96, Cech 2004-05 (GK). If the list has odd names, fix the data or weights.
- Backtest: build each real team's Attack and Defence from its real players. Predict its real goals for and against. Target R2 >= 0.7.
- Squad-player test: a back-up CB at Chelsea 2004-05 must rate lower than Terry and Carvalho.

### 4.10 Missing stats and estimates (like 82-0's pre-1973 players)

What 82-0 does (measured from the bharthun7 data): steals and blocks were not recorded before 1973-74. 82-0.com shows them as 0.0, but the engine still gives each of these players about +1.8 Score (2,999 teams). The credit is almost flat: it does not depend much on the player's position or other stats (R2 = 0.17). So 82-0 fills the gap with about a league-average value. It does not estimate each player.

(The 3-point shot does not matter here. 82-0 uses total points only, not 3PT.)

Same problem in football: tackles, interceptions, clearances, saves and save % exist only from about 2006-07. Before that, we have no individual defensive data.

Options:

| Option | How | Problem |
|---|---|---|
| A. Core only | Use only stats from 1992-93 on (Sections 4.2 to 4.6). No estimates. | Ignores good modern data. |
| B. Flat fill (82-0 method) | Use detail stats from 2006-07. Older players get the average value (z = 0). | A great 1990s defender gets "average". Old greats lose to modern players. 82-0 has this same bias. |
| C. Model fill | Use detail stats from 2006-07. For older seasons, estimate each detail stat from the core stats with a regression trained on 2006-07 onward. | Estimates move toward average, so old greats are still a little under-rated. More work. |

Recommendation: C, with limits.

- Detail stats get at most 25% of the Defending and Goalkeeping categories. Core stats keep 75%. So an estimate cannot change a rating by much.
- Every estimated value shows "est." on the player card and in the data files (field `estimated: true`).
- Check: train the regression on 2006-07 to 2015-16. Test on 2016-17 onward. If the estimate is weak (R2 below 0.3), drop it and use option A for that stat.
- Other estimates already in the plan: minutes when missing (Section 4.2), and early-season assists (flagged as lower quality).

Detail stats to test (2006-07 on): tackles won + interceptions per 90 (CB, FB, CM), aerial duels won (CB), save % (GK), key passes per 90 (CM, AM). Note: FBref lost its advanced Opta data in January 2026. Source for these is the PL site. Confidence 0.6 that we can get them for all seasons from 2006-07.

See D12.

### 4.11 Era: a 1990s CB is not a 2020s CB

True. The game of the 1990s had more long balls, more aerial duels and fewer ball-playing CBs. Three layers handle this:

1. **Z-scores within (season, position group).** A CB is rated only against CBs of the same season. Example: 2 assists was very good for a 1995 CB and is ordinary for a 2022 CB. The z-score shows this. So every player is rated by how good he was against his own peers. 82-0 does the same with its era adjustment.
2. **Weights stay fixed in v1.** One weight table for all eras (Section 4.6). Reason: the data cannot see style before 2006. We have no passing or aerial data for a 1994 CB, so "aerial CB vs ball-playing CB" is not something we can measure for him.
3. **Test era weights in calibration.** Fit the weights separately for each decade with the backtest (Section 4.9). Use era weights only if they improve the backtest R2 by 0.05 or more. If they do not, the difference is in the style and not in the results, and fixed weights are correct.

No era penalty in the match engine: a 1994 CB in a 2023-24 host season plays at his rating. This is the 82-0 rule (players from all eras play together at their normalised value). A later mode could add an "era fit" modifier. See D13.

Optional flavour (no effect on ratings): show an era tag on the card (example: "90s stopper").

## 5. Calendar, cups and fatigue

### 5.1 Concept

Applies to the Full Season ruleset only. Cup results do not matter. The cups are used because they cost energy. This gives the user a real choice: play strong in cup matches (no benefit) or rotate (risk nothing, keep legs fresh for league matches). Decision D3: fatigue and rotation (decided).

### 5.2 Calendar template

- League: 38 matches on the real dates of the host season.
- League Cup: up to 6 rounds (Aug to Feb).
- FA Cup: up to 6 rounds plus final (Jan to May).
- Champions League: 8 league-phase matches plus knockouts (Sep to May) for 2024-25 on. 6 group matches plus knockouts for older host seasons.
- Cup results are simulated. A cup win adds the next round. A cup loss removes the remaining matches in that cup. So cup success adds fatigue. Early cup exit is good for the league.

### 5.3 Fatigue model

- Each player has Freshness 0..100. Start 100.
- A full match costs about 12. Recovery is about 4 per rest day.
- League match strength uses the XI's current freshness. Freshness below 70 reduces player rating linearly.
- Injury chance per match increases when freshness is low.
- Before each cup match the user (or an auto setting) picks: Full XI, Mixed, or Reserves. Reserves = bench picks.

## 6. Match simulation

Built 2026-12-06 (Classic ruleset): lib/engine/{team,calibration,match,season,xi}.ts. `npm run calibrate` fits the constants. `npm run backtest` checks them.

1. Team ratings: Attack and Defence from the XI (Section 4.8), adjusted by freshness in Full Season.
2. Opponent ratings: from the opponent's real goals for and against per match in the host season, divided by the league average. (Changed from club Elo: the season data already has this, it needs no extra source, and it matches the host season exactly.)
3. Expected goals: log-linear. User goals = league average x exp(a + b x Attack) x opponent defence x home factor. Opponent goals = league average x opponent attack x exp(c + d x Defence) / home factor. The constants are fitted on 526 real club-seasons (each club's most-used XI vs its real goals). R2 is 0.76 for attack and 0.83 for defence. Home factor is 1.167 (sqrt of home goals / away goals).
4. Score: Poisson goals for each side. This gives real scorelines and allows draws.
5. Low variance (D7): each side's random draw is squeezed toward its median scoreline by the `luck` setting (1 = plain Poisson, 0 = always the median). Expected goals do not change, so scorelines stay normal. Game setting: luck 0.6.
6. The user's XI takes the place of one club in the host season (default: the champion) and plays that club's 38 real fixtures in date order.
7. Optional, not built: assign goal scorers from the XI by Attack share for match reports.
8. (Removed in Draft 2: no floor rule. The measured 82-0 data shows none. See Section 2.4.)
9. Use a seeded random number generator. The same seed and squad give the same season. This is necessary for daily runs, friend challenges and replay checks.

Difficulty, free slots (D19, 2026-12-06). `npm run bot-sim` now drafts with the real rules in lib/engine/draft.ts. "best" takes the highest-rated player on offer and puts him in his most specific open slot; "top3" picks at random from the 3 best. 4,000 runs each, 2 + 2 skips:

| luck | best | top3 | Real Arsenal 2003-04 XI |
|---|---|---|---|
| 0.6 | 5.0% | 1.2% | 19% |
| 0.7 | 2.1% | 0.6% | |
| 0.75 | 1.4% | 0.35% | |
| 0.8 (default) | 0.7% | 0.23% | 3% (avg 89 pts; real 90) |
| 0.85 | 0.35% | 0.17% | |

Earlier (superseded) slot-locked result, kept for reference:

Difficulty (2026-12-06, Andy: target about 1% or below). Measured with `npm run bot-sim`: a bot that takes the highest-rated player on each spin ("best"), and a weaker bot that takes a random one of the 3 best ("top3"). 5,000-10,000 runs each, club + season spins, 2 + 2 skips, new ratings:

| Setting | best | top3 |
|---|---|---|
| Free slots, luck 0.6 | 5.1% | 1.2% |
| Free slots, luck 0.8 | 0.7% | 0.2% |
| Slot-locked spins, luck 0.6 (default) | 0.5% | 0.03% |
| Slot-locked spins, luck 0.7 | 0.2% | 0.0% |

Default (lib/engine/rules.ts): slot-locked spins (each spin names the open slot to fill) with luck 0.6. The draft makes it hard, not the dice, so the real Arsenal 2003-04 XI still goes unbeaten about 19% of the time. The gap between the best and weaker bot is about 15x (vs about 3.5x for the free-slot, luck 0.8 option).

Calibration results (2026-12-06, `npm run backtest`):

- Realism (luck 1): simulated vs real points for all 526 club-seasons, correlation 0.925 (target >= 0.8). Mean error 4.9 points per 38 games.
- At luck 1, the real Arsenal 2003-04 XI goes unbeaten in about 0.2-0.6% of runs. Real football makes this near impossible, so a game needs the luck setting.
- At luck 0.6: Arsenal 2003-04 XI about 25% unbeaten (target 15-30%). Chelsea 2004-05 XI 34%. Other champions 0-30%. Mid-table, relegated and random XIs 0%.
- Known effects: at luck 0.6, strong teams score about 7 more points than their real totals (Arsenal 2003-04 averages 97). The best-per-slot dream XI goes unbeaten 98% of the time, so the spins (not the dice) must stop players from building it. Check this when D5 (spin unit) is decided.

## 7. Modes and competition

### 7.1 Game modes

A game mode is 3 settings. Each run stores all 3. Leaderboards are split by ruleset and by info level, and tagged by draft pool.

| Setting | Options |
|---|---|
| Ruleset | **Classic**: 38 league matches only. XI only, no bench, no fatigue, no cups. Closest to 82-0. **Full Season**: league plus FA Cup, League Cup and Champions League. XI + 5 bench, fatigue, injuries, rotation choices. |
| Info | **Stats shown**, or **Football IQ** (stats hidden, players A-Z; like 82-0 Hoop IQ) |
| Draft pool | All, Transfer Budget, One Club, One Era, No Legends |

Both rulesets use seeded match randomness (D7). Randomness is not a mode setting.

The default for new players: Classic, Stats shown, All.

### 7.1a Solo

- Classic: all clubs and seasons.
- Transfer Budget: levels with a falling budget. Score = levels cleared.
- One Club, One Era, No Legends. Each works with both rulesets and both info levels.

### 7.2 Against friends

- Daily Challenge: one seed per day. All users get the same spins. Global and group leaderboards.
- Head-to-head: user A creates a challenge. The challenge has a seed. User B plays the same spins. The game compares results.
- Leagues: a private group with an invite code. Members play a set number of challenges in a "season" (example: one per week for 10 weeks). Ranking by points.

### 7.3 Stored stats

- Each run: seed, mode, squad, formation, choices for each cup match, full match results, final table position.
- User career: runs, unbeaten seasons, best points, longest unbeaten streak inside runs, most-drafted players.
- Global: most-picked players, pick rate vs unbeaten rate for each player.

## 8. Technical plan

### 8.1 Stack (fits your current workflow)

- Next.js (App Router, TypeScript) on Vercel. Auto deploy on each push to main.
- Supabase (shared "playpen" project) for auth and storage. Put all tables in a separate Postgres schema `epl` so they do not mix with other apps. Add `epl` to the API exposed schemas in Supabase settings. Alternative: table prefix `epl_` in `public`.
- Supabase Auth: magic link email. Anonymous play is permitted. A user signs in to save runs and join groups.
- Game data (players, fixtures, Elo) is read-only. Ship it as static JSON files in the app, split by season. It does not go in the database. This keeps the database small and the free tier safe.
- The simulation runs in the browser. For leaderboard runs, a Vercel API route runs the same simulation again with the same seed and squad and checks the result before it saves. This stops fake scores.

### 8.2 Database tables (schema `epl`)

- `profiles` (user id, display name)
- `runs` (id, user id, mode, seed, formation, squad json, cup choices json, result summary, created at)
- `run_matches` (run id, match number, competition, opponent, score, scorers)
- `challenges` (id, seed, mode, created by, expires at)
- `groups`, `group_members`, `group_seasons`
- `daily_seeds` (date, seed)
- Row Level Security on all tables. Users write only their own runs.

### 8.3 Data pipeline

Location: `/scripts` (run locally on Andy's PC). Output: `/data/*.json`, bundled at build.

#### 8.3.1 Source check (2026-12-06)

Checked live in a browser, except where noted.

| Source | What it has | From | Access | Terms | Verdict |
|---|---|---|---|---|---|
| FBref | Minutes, goals, assists, cards for each player in each match. Broad position (DF/MF/FW). Squad season totals. | 1992-93 (match minutes seen for 1995-96) | Cloudflare challenge ("Just a moment", HTTP 403) blocked our automated browser. Cloud proxy also blocks it. | No automated access that harms the site. No tools that compete with SR. No custom bulk data (paid, $5,000 minimum). No use of content to prompt or train AI. Facts can be reused. | Best data, worst access. Not usable for bulk match collection. |
| FotMob | Lineups, sub minutes, 40+ stats per player per match (tackles, interceptions, xG...) | 2013-14 (2010-11 and 2012-13 matches have no lineups) | Open | "The use of automatic services (robots, crawler, indexing etc.)" is not permitted. | Too late, and bots prohibited. |
| Premier League site (API) | Lineups, detailed season stats (tackles, duels...) | 2008-09 | Open | No reuse except private and personal. Expressly forbids "creating a database" from its material. | Do not use as a data source. |
| 11v11 (AFS) | Lineups, sub minutes, goals, cards | 1880s on | Open | Not checked | Gaps seen: one 1996 match lists only 10 starters for one side. |
| Transfermarkt | Lineups, sub minutes, detailed positions | 1992-93 (from memory, not checked) | Not opened. It needs your OK first. | Not checked | Unknown. |
| football-data.co.uk, openfootball | Results only | 1993-94 / 1992-93 | Open CSV | Free use, credit asked | Use for fixtures and team results. |
| datahub.io english-premier-league | Results only (no players). Half-time scores from 1995-96. Shots, corners, cards, referee by team from 2000-01. | 1993-94 | Open CSV | ODC-PDDL (public domain). Data is football-data.co.uk repackaged. | Use. Same data as football-data. Does not have 1992-93. |
| Fjelstul English Football Database (github jfjelstul/englishfootball) | Results and final tables only (no players). 12,406 PL matches, 1992-93 to 2023-24. No match dates. | 1992-93 | Open CSV/SQLite | CC BY-SA 4.0: credit needed, and work built on it must also be CC BY-SA | Use for results and tables from 1992-93. Take dates from openfootball. If we commit data derived from it, license `/data` as CC BY-SA 4.0. |
| Kaggle samoilovmikhail (same data on github Samoilov2004/premier_league_dataset) | Squad lists for each club-season: Transfermarkt player ID, name, detailed position, birth date, height, foot. 24,541 rows, 6,880 players. Only 95 rows have a vague position. No stats: no appearances, minutes, goals or assists. Squad lists also include players who never played. Position is the player's main career position, not his position that season. | 1992-93 to 2026-27 | Open (git clone) | Kaggle says Apache 2.0. The GitHub repo has no license. The data was collected from Transfermarkt through transfermarkt-api, so the uploader cannot give rights over Transfermarkt's data. | Use for detailed positions (D11) and Transfermarkt IDs to join sources. Better than Wikidata for this. |
| **epldata (github pssguy/epldata)** | Every PL match 1992-93 to 2017-18: all 11 starters (20,252 of 20,258 team-matches have exactly 11), sub on/off minute, cards, own goals, missed penalties. Goals with minute, method and type. Up to 2 assists per goal. Players with G/D/M/F position. 330,287 player-match rows. | 1992-93 to 2017-18 | Open (git clone, .rda files; we read them with Python pyreadr) | MIT license | **Use. This gives on/off for 26 seasons.** |
| **Since92Stats (since92stats.shinyapps.io)** | Same data as epldata, kept up to date: 35 seasons, 13,296 matches, through 3 Dec 2026. Lineups and subs from Soccerbase. Goal detail and assists are their own research. | 1992-93 to now | Web app only. No download. | No terms page. They sell "custom extracts" (contact@since92stats.com). | Ask them for 2018-19 to 2025-26 (or the full set). Do not scrape the app. |
| Wikidata | Detailed positions (centre-back, left-back...) | All eras | Open API | CC0 (public domain) | Use for positions. Coverage not yet measured. |
| clubelo.com | Club Elo for each date | All eras | Open CSV API | Not checked | Use for opponent strength. |

#### 8.3.2 What this means

1. **Match lineups for on/off (Section 4.5) are available for 1992-93 to 2017-18** from epldata (MIT). This covers 26 of 34 seasons.
2. **2018-19 to 2025-26 (8 seasons) need one more source.** Best option: a paid or free extract from Since92Stats (same data format, same lineage). Other sources for these years (FBref, FotMob, PL site) block bots or forbid this use.
3. **Detail stats (Section 4.10) are worse than planned.** They start in 2008-09 (PL site) or 2013-14 (FotMob), and both forbid this use. Drop them in v1 (option A, core stats only). Revisit if we find a licensed source.
4. **Positions:** Samoilov2004 squad files (detailed Transfermarkt positions), with epldata G/D/M/F as a check.

Notes on epldata data:
- Assists: up to 2 per goal. Official PL counts 1. Use the first assister only (`assist_id` = 1) so the numbers match what fans know. Keep the second as a "secondary assist" stat for flavour.
- Minutes: computed from start, time_on and time_off, with 90 for a full match. A player sent off is recorded as 90 minutes. Fix with the card data where possible.
- One extra match in 1998-99 (381 rows). Find it and remove it.

See D14.

Rules for any collection:
- Run on Andy's PC, not on a server. One page every 6 seconds or slower. Cache every page, never fetch twice.
- Keep the game private (Andy and friends). No commercial use.
- Store raw pages and raw tables locally only (`/scripts/cache`, git-ignored). Commit only the derived ratings and the season facts the game shows.
- Credit sources on an About page.

Do not use club crests or Premier League logos. They are trademarks. Use club names and colours.

### 8.4 Repository layout

```
/app            Next.js pages and API routes
/lib/engine     rating, simulation, calendar, fatigue (pure TypeScript, no UI)
/lib/data       loaders for static JSON
/scripts        data pipeline
/data           generated JSON (committed, or built in CI)
/supabase       SQL migrations
/docs           this plan, decisions
/tests          engine unit tests and calibration script
```

The engine is pure TypeScript with no UI dependency. The browser and the API route use the same code.

## 9. Build phases

| Phase | Output | Done when |
|---|---|---|
| 0. Setup | Next.js app, Vercel deploy, Supabase `epl` schema, env vars | Empty app deploys from a push |
| 1. Data v0 | 3 seasons of player and fixture data as JSON (1995-96, 2003-04, 2023-24) | Engine can load a club-season |
| 2. Engine v0 | Ratings, Poisson match sim, seeded RNG, unit tests | A fixed squad gives the same result for the same seed |
| 3. Calibration | Backtest on the 3 seasons | Correlation target met |
| 4. Draft UI | Formation, spins, skips, slot placement | Can draft and simulate a league season. Classic built 2026-12-06: /play, lib/engine/draft.ts, data in public/data/game.json (`npm run game-data`). |
| 5. Full Season ruleset | Bench, calendar, cup choices, freshness, injuries | Full Season mode is playable |
| 6. Data v1 | All 34 seasons | Spins cover all clubs and seasons |
| 7. Accounts and stats | Auth, saved runs, career stats | Signed-in user sees run history |
| 8. Friends | Daily challenge, head-to-head, groups, server check | Two users can compete on one seed |
| 9. Extra modes | Football IQ, Transfer Budget, One Club, One Era, No Legends | Each mode has a leaderboard tag |

Phases 1 to 4 give a playable game. Do these first.

## 10. Open decisions

| ID | Question | Recommendation |
|---|---|---|
| D1 | Squad size: 11 only, or 11 + 5 bench? | DECIDED by D8: XI in Classic, XI + 5 in Full Season. |
| D2 | Host seasons 1992-93 to 1994-95 had 42 matches. Use real 42, or limit host seasons to 38-match years? | DECIDED 2026-12-06: host fixtures from 1995-96 on only (38 matches). Players from all seasons. |
| D3 | Cups: fatigue only (results irrelevant), or no effect at all? | DECIDED 2026-12-06: fatigue and rotation, in the Full Season ruleset (revised by D8). |
| D4 | Host season: random, user choice, or always the same? | DECIDED 2026-12-06: random host season (1995-96 on) in Classic. Daily Challenge host still open. |
| D5 | Spin unit: club + season, or club + decade (like 82-0)? | DECIDED 2026-12-06: club + season. |
| D6 | Show player stats while drafting? | Yes by default. Hidden in Football IQ. |
| D7 | Season result: random each match (seeded), or fixed from squad rating like 82-0? | DECIDED 2026-12-06: seeded random, low variance, in all modes. |
| D8 | Fatigue always on, or a separate mode? | DECIDED 2026-12-06 (Andy): separate rulesets, Classic (no fatigue, no cups) and Full Season (cups, fatigue). |
| D9 | Mode names: Classic / Full Season / Football IQ? | Proposed. Andy to confirm or rename. |
| D10 | Defender and GK rating: team credit only, on/off only, or 50/50 hybrid? | DECIDED 2026-12-06: 50/50 hybrid with shrinkage (Section 4.5). |
| D11 | Position groups: 4 (GK/DF/MF/FW) or 6 (GK/CB/FB/CM/AM/ST)? | DECIDED 2026-12-06: 6 groups. Needs Transfermarkt positions. |
| D12 | Missing pre-2006 stats: core only, flat fill (82-0), or model fill? | DECIDED 2026-12-06: model fill, max 25% weight, flagged "est." (Section 4.10). |
| D13 | Should players from other eras get a penalty in the host season? | DECIDED 2026-12-06: no penalty (82-0 rule). Maybe a later mode. |
| D14 | Data for on/off: epldata (1992-2018, MIT) plus a Since92Stats extract for 2018-2026? | DECIDED 2026-12-06: yes. epldata for 1992-2018; Andy asks Since92Stats for 2018-19 onward. Detail stats dropped in v1. |
| D15 | Defender ratings for seasons with totals only (no on/off)? | DECIDED 2026-12-06: keep 50/50 where on/off exists; totals-only seasons use the team record only (see Section 4). |
| D16 | Hit the ~1% target through the draft or more luck? | SUPERSEDED by D19 (2026-12-06). Was: slot-locked spins, luck 0.6. |
| D17 | Skips per draft? | DECIDED 2026-12-06: 2 club skips + 2 season skips. |
| D18 | Spin weighting? | DECIDED 2026-12-06: every real club-season equally likely (not every club). |
| D19 | Slot choice | DECIDED by Andy 2026-12-06: free slots. A spin offers the club-season roster; the player goes in any open slot that takes the position he played that season. luck 0.8 to keep the best-pick bot near 1%. |

## 11. Sources

- https://82-0-challenge.com/how-to-play
- https://www.82-0-challenge.com/how-its-calculated
- https://www.82-0-challenge.com/82-0-cap-mode
- https://82-0-challenge.com/82-0-filter
- https://awfulannouncing.com/soccer/sports-reference-pulls-advanced-data-agreement-violation-dispute.html (FBref advanced data removed, Jan 2026)
- https://baselight.app/u/kaggle/dataset/samoilovmikhail_all_premier_league_team_and_players_1992_2024 (candidate starter dataset, not yet checked)
