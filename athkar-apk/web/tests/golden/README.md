# Golden data (religious content)

`data.golden.json` is a frozen copy of every dhikr: text `t`, repetitions `n`, `tag`, fadl `f`, reference `r`,
for each mode, plus a SHA-256 per mode. It was generated from the `v3.0-baseline` build, and the morning/evening
sections were also verified identical to the user's original file (`web/original/`).

`tests/data.test.js` fails if anything in `src/js/data/*.js` differs.
To change content on purpose (adding a new dhikr or correcting a text with its source):
1. edit the data file, 2. run `npm run golden:data`, 3. review the diff of this file line by line in the PR.
Never regenerate the golden to "make the test pass" without that review.
