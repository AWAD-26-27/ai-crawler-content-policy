# Benchmark summary

Valid rounds: **5/5**. Values are median [min to max].

| Mode | Unpaid block (%) | Total outbound (MB) | Unpaid outbound (MB) | Crawler outbound (MB) | p95 on labeled valid clients (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 0.000 [0.000 to 0.000] | 16.224 [16.224 to 16.224] | 8.117 [8.117 to 8.117] | 9.735 [9.735 to 9.735] | 4.541 [3.093 to 6.554] |
| B | 60.000 [60.000 to 60.000] | 9.843 [9.843 to 9.843] | 3.326 [3.326 to 3.326] | 3.353 [3.353 to 3.353] | 4.099 [3.517 to 5.133] |
| C | 100.000 [100.000 to 100.000] | 8.464 [8.464 to 8.464] | 0.356 [0.356 to 0.356] | 1.974 [1.974 to 1.974] | 4.073 [3.754 to 5.285] |
| C-control | 100.000 [100.000 to 100.000] | 8.464 [8.464 to 8.464] | 0.356 [0.356 to 0.356] | 1.974 [1.974 to 1.974] | 3.621 [3.060 to 4.474] |

| Comparison | Block gain (pp) | Total saved (MB) | Unpaid saved (MB) |
| --- | ---: | ---: | ---: |
| C vs A | 100.000 [100.000 to 100.000] | 7.760 [7.760 to 7.760] | 7.760 [7.760 to 7.760] |
| C vs B | 40.000 [40.000 to 40.000] | 1.379 [1.379 to 1.379] | 2.970 [2.970 to 2.970] |

Paired C − C-control p95 (ms) **0.717 [-0.720 to 1.664]**.

| Round | Order | C p95 (ms) | Control p95 (ms) | Paired Δ p95 (ms) |
| --- | --- | ---: | ---: | ---: |
| round-01 | A → B → C → C-control | 4.083 | 3.060 | 1.023 |
| round-02 | B → C → C-control → A | 5.285 | 3.621 | 1.664 |
| round-03 | C → C-control → A → B | 3.754 | 4.474 | -0.720 |
| round-04 | C-control → A → B → C | 4.073 | 4.399 | -0.326 |
| round-05 | A → B → C → C-control | 3.875 | 3.158 | 0.717 |

[Full per-round and per-group results](summary.json)
