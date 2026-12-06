# epldata converter

Converts the `epldata` R package (Andrew Clark, MIT) into the game's JSON files. Covers Premier League 1992-93 to 2017-18.

## Run

The generated files in `data/epl/` are committed. You only need to run this to change the converter.

```
pip install pyreadr pandas
git clone --depth 1 https://github.com/pssguy/epldata scripts/cache/epldata
python scripts/epldata/convert.py scripts/cache/epldata data/epl
npm test
```

`scripts/cache/` is git-ignored.

## Output

- `data/epl/seasons/YYYY-YY.json`: clubs (final table order), matches, player-seasons. Types: `lib/data/types.ts`.
- `data/epl/players.json`: name, broad position, birth date for each epldata player ID.
- `data/epl/clubs.json`: club slug, display name, epldata short name.

## Data checks

| Check | Result |
|---|---|
| Scores vs Fjelstul English Football Database | 11 of 9,880 differed. Fixed in `SCORE_FIXES` (Fjelstul is checked against official tables). Now 0 differ. |
| Champions' points, all 26 seasons | All match the official tables |
| Shearer 1994-95, Henry 2003-04, Salah 2017-18 goals | 34, 30, 32. Correct. |
| Arsenal 2003-04 | W26 D12 L0, 90 pts |

## Known limits

- **Sub minutes 1992-93 to 1997-98 are estimated.** epldata uses 99 for "unknown". About 2,000-2,900 subs per season. We use minute 71 (the median known sub minute). Minutes and on-pitch GF/GA for subs in these seasons are approximate.
- **Assists are not official assists.** epldata credits up to 2 per goal and also credits the player fouled for a penalty. `assists` is the first-listed assister. Totals are higher than official PL figures (example: Lampard 2004-05 has 22). Penalty-won credits skew to wingers and strikers, so `penAssists` counts them separately. The Creating rating should use `assists - penAssists`.
- **Red cards:** a sent-off player is recorded as playing until his substitution or 90 minutes.
- **Goals missing from 11 matches** (the score fixes above) have no scorer or minute.
- **28 appearance rows** in epldata have no match or club link and are dropped. **11 appearances** list a different club in the player's club record than in the match (loans). The match club is used.
- **Positions are broad** (GK/DF/MF/FW). Detailed positions come from the Transfermarkt squad files (next step).
