# Kiểm tra độc lập trước benchmark · 20/12/2026 (UTC+7)

Đã clone từ GitHub ở nhánh `main`, commit `7d90a039f573848bb08db07d5aa61c204a788ee4`. Môi trường kiểm tra server dùng Node.js `v26.12.0`, npm `12.2.1`, Linux `7.2.15-1-omarchy` x86_64 và Intel Core i5-7200U. Metadata của benchmark sẽ lấy từ lượt chạy runner thực tế.

```bash
git clone --branch main https://github.com/AWAD-26-27/ai-crawler-content-policy.git
cd ai-crawler-content-policy
npm ci --no-audit --no-fund
npm run check:server
git status --short
```

Kết quả `Server handoff passed`. Hai file bằng chứng tái sinh trùng với bản trong Git, thể hiện bằng output rỗng từ `git status --short`. Đọc lại hai file và xác nhận 53 dòng access log hoàn thành, khóa `(run_id, mode, request_id)` duy nhất, cùng status với mọi ô ma trận và response mẫu. [Ma trận và mẫu HTTP](../server-handoff/http-samples.json) · [Access log](../server-handoff/access.jsonl)

## Mốc đối chiếu đếm byte

Chạy `SITE_MODE=C PORT=0 node server/start.mjs`. Dùng một kết nối TCP tới port loopback, gửi hai request tuần tự với ID `byte-reference-1` và `byte-reference-2`. Đọc status line và header thô tới CRLF trống, sau đó đọc đủ body theo `Content-Length`. Request đầu giữ kết nối, request thứ hai yêu cầu đóng.

| Tuyến kiểm tra | Status | Status line | Header và CRLF trống | Body | Tổng byte HTTP |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/docs/crawl-guide.md` | 200 | 17 B | 208 B | 644 B | 869 B |
| `/articles/ai-agent-observability-and-evaluation` thiếu token | 402 | 31 B | 197 B | 493 B | 721 B |

Các giá trị này kiểm tra ranh giới phản hồi trên socket dùng lại. Header có thể thay đổi theo runtime và cách thiết lập kết nối. Khi có runner, xác minh bộ đếm của runner trên cùng ca và cùng cấu hình kết nối với phép đếm thô. Nếu runner dùng `socket.bytesRead`, đối chiếu chênh lệch trước và sau từng phản hồi. [Node.js `socket.bytesRead`](https://nodejs.org/docs/latest-v22.x/api/net.html#socketbytesread)

## Nghiệm thu sau khi có dữ liệu từ issue #1

- [ ] Clone đúng commit có runner, chạy đúng lệnh trong README, ghi lại máy, runtime, lệnh, đường dẫn raw log và bảng tổng hợp. Xác nhận README đi từ clone sạch đến `npm run measure` và chỉ đúng nơi lưu kết quả.
- [ ] Khớp duy nhất từng request giữa hai log. Kiểm tra 1.000 request đo mỗi cấu hình mỗi vòng, đủ các nhóm fixture, và ít nhất 5 vòng hợp lệ. Warm-up, demo, timeout và lỗi harness có dấu hiệu riêng.
- [ ] Đối chiếu byte HTTP và kết quả chính sách, kể cả `403`/`402`. Đối chiếu C và C đối chứng từng request về status và nội dung, rồi tính p95 trên đúng 500 request có quyền.
- [ ] Tính lại ít nhất một vòng từ raw log. Đối chiếu median, min–max và chênh lệch theo cặp với bảng tổng hợp. Ghi mọi chênh lệch khi tái lập và lý do đã kiểm chứng.
- [ ] Điền liên kết bằng chứng, metadata và số liệu vào `REPORT.md`. Soát lại khuyến nghị theo kết quả đo và giới hạn.

`npm run measure` chưa có trên commit kiểm tra này. Mẫu HTTP và 53 dòng log ở trên thuộc smoke test của server. [Issue runner](https://github.com/AWAD-26-27/ai-crawler-content-policy/issues/1) · [Issue kiểm chứng](https://github.com/AWAD-26-27/ai-crawler-content-policy/issues/2)

**Ngày truy cập tài liệu Node.js** 20/12/2026.
