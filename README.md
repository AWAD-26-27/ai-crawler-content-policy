# Seminar E2 · Website crawl local

Website HTTP/1.1 với ba cấu hình để demo chính sách truy cập bài viết. Ứng dụng dùng Node.js 22 trở lên và lắng nghe trên `127.0.0.1`.

```bash
npm ci
SITE_MODE=C npm start
```

Mở `http://127.0.0.1:3210`. Đổi `SITE_MODE` thành `A` hoặc `B` rồi khởi động lại để chuyển cấu hình. `PORT=0` chọn một port trống. Server in URL lên `stderr` và ghi access log JSON Lines lên `stdout`. Đặt `RUN_ID` hoặc truyền trực tiếp `runId` để ghép với log crawler.

## Tuyến phục vụ

| Tuyến | Kết quả |
| --- | --- |
| `GET /` | Trang chủ có link đến ba bài. `Accept: text/html` trên route bài viết trả HTML cho trình duyệt. Request thông thường nhận Markdown. |
| `GET /robots.txt` | Công bố `Disallow` cho bài `symphony-service-specification`. A vẫn phục vụ cả URL này khi client gửi request. |
| `GET /llms.txt` | Cung cấp link tới `/docs/crawl-guide.md`. Tài liệu này công khai ở cả ba cấu hình. |
| `GET /articles/:id` | A trả `200`. B trả `403` khi User-Agent chứa tên bot `SeminarCrawler` và `200` cho request khác. C trả `200` khi có quyền đọc hoặc `402` kèm báo giá. |
| `POST /payments/simulate` | C xác nhận báo giá còn hạn và cấp token. JSON trả `200` kèm token. Form trên trình duyệt trả `303`, đặt cookie giới hạn theo URL bài và dẫn về bài. |

Luồng crawler dùng `Authorization: Bearer <access_token>` và giữ ID riêng cho mỗi request bằng header `X-Request-Id`. Các ví dụ dưới đây dùng `jq` để lấy trường từ JSON.

```bash
origin=http://127.0.0.1:3210
article=/articles/ai-agent-observability-and-evaluation

quote=$(curl -sS -H 'X-Request-Id: demo-quote' "$origin$article")
printf '%s\n' "$quote" | jq '{article_url, amount, currency, payment_url}'

receipt=$(printf '%s\n' "$quote" | jq '{quote_id}' | curl -fsS \
  -H 'X-Request-Id: demo-payment' -H 'Content-Type: application/json' \
  --data-binary @- "$origin/payments/simulate")
token=$(printf '%s\n' "$receipt" | jq -r '.access_token')

curl -fsS -H 'X-Request-Id: demo-article' \
  -H "Authorization: Bearer $token" "$origin$article"
```

Trên trình duyệt, vào bài viết khi chạy C, bấm **Xác nhận thanh toán giả lập** và xem chuỗi `402 → 303 → 200` trong Network. Báo giá có hạn 5 phút. Quyền đọc hết hạn sau 15 phút tính từ lúc tạo báo giá và gắn với URL bài. Gửi lại cùng báo giá còn hạn trả cùng biên nhận và token. `demo-credit` là đơn vị thử nghiệm.

## Hợp đồng tích hợp runner

`server/site.mjs` xuất `createSite`, `precomputeDecisions`, `articleIds`, `loopback`, `blockedUserAgent` (`SeminarCrawler/1.0`) và `otherCrawlerUserAgent` (`SeminarObserver/1.0`). `createSite` trả một `http.Server`. Runner có thể gọi `listen(0, loopback)` để lấy port trống và inject `writeAccessLog(entry)`.

- Tạo một `payments` từ `createPayments()` trong `server/payments.mjs` cho mỗi vòng đối chiếu. Dùng `payments.issueAccessToken(articleId)` để cấp sẵn quyền cho nhóm hợp lệ. Giữ cùng header request khi chạy A/B/C và C đối chứng.
- Với C đối chứng, gọi `precomputeDecisions(payments, requests)` trước lượt đo. Mỗi phần tử `requests` có `requestId`, `articleId` và `authorization`. Truyền Map vào `createSite({ mode: 'C-control', payments, precomputed, quoteIssuedAt, runId })`. Dùng cùng `payments` và cùng mốc `quoteIssuedAt` theo epoch ms cho C để giữ byte báo giá tương đương trên từng cặp request. Giữ quyền và báo giá trong thời hạn cho cả vòng.
- Chế độ đối chứng khớp request ID, bài và Authorization với fixture. Nếu lệch, server trả `500` với `control_fixture_mismatch` để runner phát hiện lỗi dữ liệu. Markdown là mặc định trên route bài. Header `X-Content-Id` và tiêu đề trong body xác nhận `200` đã trả bài.
- Access log có `run_id`, `mode`, `request_id`, `method`, `url`, `article_id`, `status`, `decision` và `completed`. Dùng `run_id`, `mode`, `request_id` để ghép log. Runner đo thời gian đến khi đọc hết response và đo byte HTTP phía client.

## Kiểm tra bàn giao

```bash
npm run check:server
```

Lệnh kiểm tra trang chủ, chỉ dẫn crawl, ma trận A/B/C, giao dịch API, form trình duyệt và token sai quyền trên một port loopback động. Kết quả ghi vào [mẫu response](results/server-handoff/http-samples.json) và [access log](results/server-handoff/access.jsonl).

## Tái lập benchmark từ clone sạch

```bash
git clone https://github.com/AWAD-26-27/ai-crawler-content-policy.git
cd ai-crawler-content-policy
npm ci
npm run measure
```

Một lệnh chạy mặc định 5 vòng với 1.000 GET tính điểm mỗi chế độ, cộng warm-up riêng. Server và client dùng HTTP/1.1 trên loopback. Runner ghi metadata và hai log thô vào `results/latest/runs/round-XX/`, rồi tổng hợp vào `results/latest/SUMMARY.md` và `results/latest/summary.json`. Batch dùng manifest để tổng hợp đúng các vòng của lần chạy hiện tại. Nếu cần chọn thiết lập khác, đặt `ROUNDS`, `CONCURRENCY` hoặc `RESULTS_DIR` trước lệnh. Các kết quả phục vụ báo cáo nằm trong [snapshot tham chiếu](results/reference/SUMMARY.md) và [báo cáo](REPORT.md).

```bash
node scripts/demo-crawler.mjs
node scripts/demo-payment.mjs
node scripts/summarize-results.mjs results/latest
```

Hai demo lưu trace và access log vào `results/demos/`. Lệnh cuối tính lại bảng từ log hiện có. [Chi tiết đầu ra](USAGE.md)

[Kế hoạch triển khai server](SERVER_TASK_PLAN.md) · [Kế hoạch seminar](SEMINAR_PLAN.md)
