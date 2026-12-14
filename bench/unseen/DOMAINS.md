# Unseen-domain benchmark: domains

Each domain uses a fictional organisation and rulebook. Gold answers follow only from the text in the request. Every domain has 12 cases: 6 choice, 4 noul and 2 score. None of these domains appears in Keel's public training splits (`artifacts/parity/public/TRAIN_SPLITS.md`) or in the Keel-Pro corpus (`artifacts/parity/pro/DATA.md`).

- **beekeeping** (Larchmere Apiary Hive Code rev. 4). Outside training data because the training sets contain no apiculture text, and the mite thresholds, action priority and placement rules are invented. 12 cases.
- **cargo-stowage** (Grevan Lines Stowage Manual ed. 7). Outside training data because no maritime or stowage data was trained on, and the segregation table, weight limits and tier limits are fictional. 12 cases.
- **radio-bandplan** (KIARS Band Plan 2026). Outside training data because no radio-regulation data was trained on, and the segments, licence classes and sideband-occupancy rules are invented for a fictional society. 12 cases.
- **library-cataloguing** (Ashgrove Library Code 2026). Outside training data because the training sets have no cataloguing or loan-policy data, and the classification scheme and loan-priority rules are fictional rather than Dewey or LCC. 12 cases.
- **orchard-irrigation** (Redfern Valley Schedule v3). Outside training data because no agronomy or water-rostering data was trained on, and the triggers, drought caps and roster are invented. 12 cases.
- **rowing-regatta** (Tamsin Water Rules 2026). Outside training data because no sports-rulebook data was trained on, and the age bands, handicaps and penalties are fictional rather than World Rowing rules. 12 cases.
- **museum-conservation** (Halloway HCS-3). Outside training data because no collections-care data was trained on, and the lux, RH and loan thresholds are fictional and differ from published guidance. 12 cases.
- **glacier-permits** (Skarnfell Ice Park Regulation 2026). Outside training data because no permit or mountaineering-regulation data was trained on, and the permit types, guide ratios and fees are invented. 12 cases.
- **brewing-fermentation** (Copperwell Cellar SOP-12). Outside training data because no brewing-process data was trained on, and the strains, pitch rates and packaging gates are fictional. 12 cases.
- **railway-signalling** (Linden Branch Rulebook Module S 2026). Outside training data because no railway-operations data was trained on, and the aspects, speed limits, token and lookout rules belong to an invented rulebook. 12 cases.
- **vet-dosing** (Brindle Hill Formulary 2026). Outside training data because the drugs (Pravexin, Calmidrol), doses and tiers are invented, and the closest training data, MedMCQA, is human-medicine trivia, not table-driven dosing. 12 cases.
- **garden-allocation** (Millbrook Allocation Rules 2026). Outside training data because no allocation or points-scheme data was trained on, and the waiting-list points, fees and inspection rules are fictional. 12 cases.

Total: 144 cases. Difficulty: 43 easy, 58 medium, 43 hard.
