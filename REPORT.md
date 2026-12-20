[Repository · AWAD-26-27/ai-crawler-content-policy](https://github.com/AWAD-26-27/ai-crawler-content-policy)

# E2 · AI crawlers và chính sách truy cập nội dung

**Nhóm** `23120101–23120105–23120111` · **Trạng thái** Bản thảo chờ benchmark từ [issue #1](https://github.com/AWAD-26-27/ai-crawler-content-policy/issues/1).

## Câu hỏi

Với cùng workload 1.000 HTTP request tới một website local, gate HTTP 402 ngăn thêm bao nhiêu request crawler chưa trả phí nhận toàn văn và giảm bao nhiêu MB phản hồi so với `robots.txt` thụ động và lọc User-Agent? Bước xác minh token ảnh hưởng thế nào đến p95 của request có quyền đọc?

## Thiết lập

| Cấu hình | Quyết định tại `GET /articles/:id` |
| --- | --- |
| A · `robots.txt` thụ động | Phục vụ các request đã đến endpoint. Crawler có thể tự skip theo tệp chỉ dẫn trước khi gửi. |
| B · Lọc User-Agent | Trả `403` cho tên crawler thuộc danh sách lọc. |
| C · Gate HTTP 402 | Token hợp lệ nhận toàn văn. Request thiếu quyền nhận `402` kèm báo giá giả lập. |
| C đối chứng | Dùng quyết định verifier tính sẵn cho cùng request để so sánh p95. Giữ nguyên status và nội dung phản hồi. |

Workload dự kiến mỗi cấu hình gồm **400 request người dùng có quyền**, **100 request crawler có quyền** và **500 request crawler chưa trả phí**. Trong 500 request chưa trả phí có 300 User-Agent thuộc danh sách lọc và 200 ngoài danh sách. Cả 100 request crawler có quyền dùng tên trong danh sách lọc. Nhãn và tỷ lệ tải do fixture quy định.

Mỗi vòng phát cùng fixture qua bốn cấu hình trên HTTP/1.1 loopback. Giữ cố định nội dung, URL, lịch gửi, cấu hình kết nối và chỉ dẫn crawl trong từng vòng. Warm-up nằm ngoài mẫu đo. Thứ tự cấu hình thay đổi giữa các vòng. **Điền từ metadata khi nhận runner** gồm commit, Node/OS/máy, seed, số vòng hợp lệ, warm-up, concurrency, keep-alive, lịch gửi, cache, nén và retry.

Demo ghi riêng việc crawler skip URL đã phát hiện theo `robots.txt`, lần theo link công khai trong `llms.txt` và nhận nội dung sau luồng `402 → xác nhận giả lập → 200`. RFC 9309 quy định chỉ dẫn crawl mà client đọc. RFC 9110 dành mã `402` cho sử dụng tương lai. Cloudflare là ví dụ triển khai `402` với cơ chế báo giá riêng. Benchmark cấp token sẵn và đo tại endpoint bài viết. [RFC 9309 §1](https://www.rfc-editor.org/rfc/rfc9309.html#section-1) · [Đề xuất `llms.txt`](https://llmstxt.org/#format) · [RFC 9110 §15.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.3) · [Cloudflare Pay Per Crawl](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/use-pay-per-crawl-as-ai-owner/crawl-pages/)

## Chỉ số và kết quả

Báo **median [min–max]** từ tối thiểu 5 vòng hợp lệ. Tính chênh lệch trong mỗi vòng trước khi tổng hợp. Dấu `—` là ô chờ số liệu thực đo.

| Chỉ số | A | B | C | C đối chứng |
| --- | ---: | ---: | ---: | ---: |
| Crawler chưa trả phí bị chặn (% trên 500 request) | — | — | — | — |
| HTTP outbound toàn workload (MB) | — | — | — | — |
| HTTP outbound nhóm chưa trả phí (MB) | — | — | — | — |
| HTTP outbound của toàn bộ crawler (MB) | — | — | — | — |
| p95 trên 500 request có quyền (ms) |  |  | — | — |

- **Chênh lệch theo cặp.** `C − A` và `C − B` theo điểm phần trăm chặn. `A − C` và `B − C` theo MB outbound, tính trên toàn workload và riêng nhóm chưa trả phí. `p95(C) − p95(C đối chứng)` theo ms. Tất cả chờ bảng tổng hợp đã đối chiếu.
- **Quy tắc tính.** Chặn là request chưa trả phí nhận phản hồi từ chối của chính sách và không nhận toàn văn. Báo riêng timeout và lỗi harness. Byte outbound gồm status line, header và body, kể cả phản hồi từ chối. Một MB bằng 1.000.000 byte. Latency tính từ lúc gửi đến lúc đọc hết phản hồi. Chốt kết quả theo từng nhóm hợp lệ, gồm số nhận nội dung, số bị từ chối và tỷ lệ nhận nội dung.
- **Bằng chứng.** Điền liên kết raw log, bảng từng vòng, bảng tổng hợp và kết quả chạy lại từ fresh clone. Ghép server log với runner log theo `run_id`, `mode`, `request_id`. [Kiểm tra server trước benchmark](results/pre-benchmark/server-recheck.md)

## Diễn giải và giới hạn

Cân nhắc gate khi cần thực thi quyền đọc tại server, nội dung đủ lớn để bù chi phí xác minh và kết quả đối chiếu cho thấy lợi ích phù hợp. Với tài liệu công khai cần index rộng và chi phí phục vụ thấp, cân nhắc cho crawl theo chỉ dẫn và theo dõi tải. Chốt khuyến nghị sau khi có số đo và kiểm tra chênh lệch p95 so với độ dao động.

Kết quả áp dụng cho tỷ lệ crawler, User-Agent và kích thước bài trong fixture. Baseline A mô tả request đã đến server. Hiệu quả crawler chủ động skip được quan sát ở demo riêng. Byte HTTP là đại diện cho lượng dữ liệu phản hồi. DNS, TLS, CDN, latency Internet, phí thanh toán, cấp token và round trip thanh toán nằm ngoài mẫu đo.

**Ngày truy cập nguồn kỹ thuật ở trên** 20/12/2026. Cách kiểm chứng độc lập nằm trong [hồ sơ chạy lại](results/pre-benchmark/server-recheck.md).
