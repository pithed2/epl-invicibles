# Data credits

## epldata

Premier League matches, lineups, goals and assists, 1992-93 to 2017-18.
Source: https://github.com/pssguy/epldata
Author: Andrew Clark. License: MIT.

Copyright (c) 2018 Andrew Clark

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Changes made: converted to JSON, aggregated to player-seasons, 11 match scores corrected (see `scripts/epldata/README.md`), sub minute 99 replaced with 71.

## Fjelstul English Football Database

Used to check all match scores and to correct 11 of them.
© 2024 Joshua C. Fjelstul, Ph.D. https://www.github.com/jfjelstul/englishfootball
License: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/legalcode

## Detailed positions

From the Premier League squad files in https://github.com/Samoilov2004/premier_league_dataset (also on Kaggle as samoilovmikhail/all-premier-league-team-and-players-1992-2024). Those files were collected from Transfermarkt (https://www.transfermarkt.com). We use only each player's position, matched to epldata by name and birth date (`scripts/positions/build.py`).

## FBref (2018-19 to 2025-26)

Player season totals (minutes, apps, starts, goals, penalties, assists, cards) from the FBref "Player Standard Stats" table for each Premier League season, exported by hand to `data/fbref/*.csv`. Source: https://fbref.com (Sports Reference LLC). Converted by `scripts/fbref/convert.py`.

## openfootball (2018-19 to 2025-26)

Match results from https://github.com/openfootball/football.json. License: CC0 1.0 (public domain dedication).

Positions for players new since 2018-19 come from the same Transfermarkt squad files (above), matched by surname and birth year within the season.
