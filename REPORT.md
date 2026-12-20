[Repository · AWAD-26-27/ai-crawler-content-policy](https://github.com/AWAD-26-27/ai-crawler-content-policy)

# E2 · AI crawlers và chính sách truy cập nội dung

**Nhóm** `23120101–23120105–23120111`

## Câu hỏi

Với cùng 1.000 HTTP request tới một website local, gate HTTP 402 ngăn thêm bao nhiêu request crawler chưa trả phí nhận toàn văn và giảm bao nhiêu MB phản hồi so với `robots.txt` thụ động và lọc User-Agent? Bước xác minh token ảnh hưởng thế nào đến p95 của request có quyền đọc?

## Thiết lập

| Cấu hình | Quyết định tại `GET /articles/:id` |
| --- | --- |
| A · `robots.txt` thụ động | Phục vụ request đã tới endpoint. |
| B · Lọc User-Agent | Trả `403` khi tên crawler thuộc danh sách lọc. |
| C · Gate HTTP 402 | Token hợp lệ nhận toàn văn. Request thiếu quyền nhận `402`. |
| C đối chứng | Dùng kết quả verifier tính trước. Giữ cùng status và nội dung phản hồi với C. |

Mỗi cấu hình nhận **400 request người dùng có quyền**, **100 crawler có quyền** và **500 crawler chưa trả phí**. Trong nhóm chưa trả phí, 300 dùng User-Agent trong danh sách và 200 ngoài danh sách. Cả 100 crawler có quyền dùng tên trong danh sách. **60%** traffic là crawler theo fixture giả lập.

Chạy **5 vòng**, mỗi vòng phát cùng 1.000 request qua bốn cấu hình cùng nội dung và chỉ dẫn. Node `v26.12.0`, Linux `7.2.15-1-omarchy`, Intel i5-7200U, commit runner `662076b`. TCP loopback qua HTTP/1.1, concurrency 8, keep-alive, tắt cache, nén và retry. Mỗi cấu hình có 40 request warm-up ngoài mẫu. Dùng hàng đợi theo seed `20261220` đến `20261224`, phát liên tục và luân phiên thứ tự chế độ. [Metadata](results/reference/runs/round-01/meta.json) · [Tái lập](README.md#tái-lập-benchmark-từ-clone-sạch)

Crawler demo phát hiện và skip **1/1** URL bị `Disallow`, rồi tìm được tài liệu công khai qua `llms.txt`. Demo thanh toán hoàn tất `402 → xác nhận giả lập → 200` và dừng trước POST khi từ chối giá. `robots.txt` là chỉ dẫn client theo RFC 9309. `llms.txt` là đề xuất cung cấp nội dung có cấu trúc. RFC 9110 dành `402` cho sử dụng tương lai. Cloudflare là ví dụ sản phẩm dùng mã này với báo giá riêng. Benchmark cấp token sẵn. [Trace crawl](results/reference/demos/crawler-demo.json) · [Trace thanh toán](results/reference/demos/payment-demo.json) · [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html#section-1) · [Đề xuất `llms.txt`](https://llmstxt.org/#format) · [RFC 9110 §15.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.3) · [Cloudflare](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/use-pay-per-crawl-as-ai-owner/crawl-pages/)

## Kết quả

Bảng ghi median mỗi vòng. Tỷ lệ chặn và byte HTTP có cùng giá trị ở cả năm vòng tại độ chính xác hiển thị. Byte gồm status line, header và body của mọi phản hồi, kể cả `403`/`402`. Một MB bằng 1.000.000 byte.

| Chỉ số | A | B | C | C đối chứng |
| --- | ---: | ---: | ---: | ---: |
| Chưa trả phí bị chặn (% trên 500) | 0% | 60% | 100% | 100% |
| Outbound toàn workload (MB) | 16,224 | 9,843 | 8,464 | 8,464 |
| Outbound nhóm chưa trả phí (MB) | 8,117 | 3,326 | 0,356 | 0,356 |
| Outbound của mọi crawler (MB) | 9,735 | 3,353 | 1,974 | 1,974 |
| p95 trên 500 request có quyền (ms), median [min đến max] |  |  | 5,476 [3,180 đến 7,178] | 4,188 [3,043 đến 5,600] |

C tăng **100 điểm phần trăm** so với A, giảm **7,760 MB** trên toàn workload và nhóm chưa trả phí. So với B, C tăng **40 điểm phần trăm**, giảm **1,379 MB** trên toàn workload và **2,970 MB** ở nhóm chưa trả phí. B còn từ chối **100/100** request crawler có quyền, trong khi C phục vụ cả **100/100**. A, B và C đều phục vụ **400/400** request người dùng có quyền. [Bảng tổng hợp](results/reference/SUMMARY.md) · [Kết quả theo nhóm và vòng](results/reference/summary.json) · [Raw log](results/reference/runs/)

Lấy p95 theo nearest-rank từ lúc gửi đến lúc đọc hết response. Chênh lệch ghép cặp C − C đối chứng có median **1,901 ms**, min–max **−1,008 đến 4,135 ms**. Clone sạch cho cùng tỷ lệ chặn và byte outbound. Median chênh lệch p95 khi chạy lại là **0,717 ms** với khoảng **−0,720 đến 1,664 ms**. Cả hai khoảng đi qua 0. Với cấu hình local này, chi phí p95 chưa tách ổn định khỏi dao động giữa các vòng. [Lượt tái lập](results/reproduction/SUMMARY.md) · [Đối chiếu độc lập](results/QA.md)

## Khuyến nghị và giới hạn

Cân nhắc gate khi cần cấp quyền đọc ở server và tỷ lệ tải chưa được cấp quyền đủ lớn. Với nội dung công khai cần được index rộng và chi phí phục vụ thấp, chỉ dẫn crawl có thể đủ. A đo các request đã tới server. Crawler chủ động skip được kiểm tra trong demo riêng. Kết quả phụ thuộc vào tỷ lệ tải, User-Agent và kích thước payload của fixture. Loopback loại khỏi phép đo DNS, TLS, CDN và mạng Internet. Phí giao dịch, cấp token và các round trip thanh toán cũng nằm ngoài mẫu đo.

**Ngày truy cập nguồn kỹ thuật** 20/12/2026.
