# Benchmark summary

Valid rounds: **5/5**. Values are median [min to max].

| Mode | Unpaid block (%) | Total outbound (MB) | Unpaid outbound (MB) | Crawler outbound (MB) | p95 on labeled valid clients (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 0.000 [0.000 to 0.000] | 16.224 [16.224 to 16.224] | 8.117 [8.117 to 8.117] | 9.735 [9.735 to 9.735] | 4.410 [3.663 to 7.092] |
| B | 60.000 [60.000 to 60.000] | 9.843 [9.843 to 9.843] | 3.326 [3.326 to 3.326] | 3.353 [3.353 to 3.353] | 4.515 [3.864 to 8.616] |
| C | 100.000 [100.000 to 100.000] | 8.464 [8.464 to 8.464] | 0.356 [0.356 to 0.356] | 1.974 [1.974 to 1.974] | 5.476 [3.180 to 7.178] |
| C-control | 100.000 [100.000 to 100.000] | 8.464 [8.464 to 8.464] | 0.356 [0.356 to 0.356] | 1.974 [1.974 to 1.974] | 4.188 [3.043 to 5.600] |

| Comparison | Block gain (pp) | Total saved (MB) | Unpaid saved (MB) |
| --- | ---: | ---: | ---: |
| C vs A | 100.000 [100.000 to 100.000] | 7.760 [7.760 to 7.760] | 7.760 [7.760 to 7.760] |
| C vs B | 40.000 [40.000 to 40.000] | 1.379 [1.379 to 1.379] | 2.970 [2.970 to 2.970] |

Paired C − C-control p95 (ms) **1.901 [-1.008 to 4.135]**.

| Round | Order | C p95 (ms) | Control p95 (ms) | Paired Δ p95 (ms) |
| --- | --- | ---: | ---: | ---: |
| round-01 | A → B → C → C-control | 5.456 | 3.285 | 2.171 |
| round-02 | B → C → C-control → A | 5.476 | 5.600 | -0.124 |
| round-03 | C → C-control → A → B | 3.180 | 4.188 | -1.008 |
| round-04 | C-control → A → B → C | 6.267 | 4.366 | 1.901 |
| round-05 | A → B → C → C-control | 7.178 | 3.043 | 4.135 |

[Full per-round and per-group results](summary.json)
