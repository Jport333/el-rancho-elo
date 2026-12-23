# Prototype tools

The three pages one folder up are made from the originals by `build.py`. Nothing here changes the originals.

| Step | Command |
|---|---|
| Set up | `npm install`, then `sh get-ext.sh /tmp/ext` and `export EXT_DIR=/tmp/ext` |
| Build | `python3 build.py` |
| Check the data | `python3 verify-data.py` |
| Check the history views | `node verify-views.js <phone\|desktop> <seasons\|league\|cloud\|rosters\|loyalty\|cold>` |
| Check pictures, charts and taps | `node verify-pixels.js <phone\|desktop> <charts index c\|charts index c2\|charts luck-history c\|charts luck-history c2\|history\|taps>` |
| Measure | `node measure.js 5 <phone\|desktop> <first job> <last job>` |

Playwright and Chromium must already be installed. The test server stands in for GitHub Pages, jsDelivr, Google Fonts
and ESPN; ESPN's photos are replaced by a one-pixel image.
