# Chạy demo và benchmark E2

Dùng Node.js 22 trở lên. Từ thư mục repo, chạy `npm ci` trước khi chạy các lệnh sau.

| Lệnh | Đầu ra |
| --- | --- |
| `npm run check:server` | Mẫu HTTP và access log trong `results/server-handoff/`. |
| `node scripts/demo-crawler.mjs` | `results/demos/crawler-demo.json` và `crawler-access.jsonl` ghi các URL phát hiện, skip, fetch và link lấy từ `llms.txt`. |
| `node scripts/demo-payment.mjs` | `results/demos/payment-demo.json` và `payment-access.jsonl` ghi luồng `402 → 200 → 200` và ca dừng trước khi thanh toán. |
| `npm run measure` | `results/latest/manifest.json`, metadata và hai log JSONL trong `results/latest/runs/round-XX/`, bảng `SUMMARY.md` và `summary.json`. |
| `node scripts/summarize-results.mjs results/latest` | Sinh lại bảng từ raw log và manifest của lần chạy. |

Mặc định dùng `ROUNDS=5` và `CONCURRENCY=8`. Có thể đặt `ROUNDS=10 CONCURRENCY=8 npm run measure` hoặc `RESULTS_DIR=/tmp/e2-benchmark npm run measure`. Tất cả request demo và benchmark gửi đến server local do script khởi động.

Runner đếm byte socket theo từng phản hồi HTTP/1.1. Một ca kiểm tra đối chiếu trực tiếp với hai phản hồi có kích thước biết trước trên cùng socket. Tổng hợp chỉ nhận vòng khớp log, đủ các nhóm và có cùng status, content ID và hash body giữa C và C đối chứng. MB dùng hệ thập phân. P95 dùng nearest-rank.

Kết quả đã lưu của bài nghiên cứu nằm trong [snapshot tham chiếu](results/reference/SUMMARY.md). [README](README.md) · [Báo cáo](REPORT.md)
