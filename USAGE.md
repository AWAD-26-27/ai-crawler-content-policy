# Usage Guide: `ai-crawler-content-policy`

- **Source Repository:** `https://github.com/AWAD-26-27/ai-crawler-content-policy.git`
- **Local Path:** `d:\VScode\AdvancedWeb\PA5\ai-crawler-content-policy`
- **Requirements:** Node.js `>= 22`

## 1. Install Dependencies & Verify Server

```bash
cd ai-crawler-content-policy
npm ci
npm run check:server
```

## 2. Run Demos

- **Crawler Demo** (`robots.txt` enforcement + `llms.txt` fetch, cross-checked against server access logs):
  ```bash
  node scripts/demo-crawler.mjs
  ```
  Outputs: `results/demos/crawler-demo.json`, `results/demos/crawler-access.jsonl`

- **Payment Demo** (`GET 402 -> POST /payments/simulate -> GET 200` + quote-rejection case, with redacted tokens):
  ```bash
  node scripts/demo-payment.mjs
  ```
  Outputs: `results/demos/payment-demo.json`, `results/demos/payment-access.jsonl`

## 3. Run Benchmarks & Generate Results

- **Run 5 benchmark rounds** (1,000 measured requests per mode `A`, `B`, `C`, `C-control` per round):
  ```bash
  npm run measure
  ```
  Optional environment variables: `ROUNDS=10 CONCURRENCY=8 npm run measure`
  Outputs: `results/runs/round-XX/{meta.json, runner.jsonl, server-access.jsonl}`

- **Generate summary tables** from valid rounds:
  ```bash
  node scripts/summarize-results.mjs
  ```
  Outputs: `results/SUMMARY.md`, `results/summary.json`
