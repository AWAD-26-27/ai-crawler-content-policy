# Thiết kế kỹ thuật E2 — AI crawlers and content policy: robots.txt, llms.txt, pay-per-crawl with HTTP 402

**Nhóm** `23120101-23120105-23120111`  
**Lịch triển khai** 14–20/12/2026. Xem [kế hoạch và rubric](SEMINAR_PLAN.md).

## 1. Crawler là client, chính sách nằm ở server

Nhóm dựng một website có trang chủ HTML, liên kết nội bộ và vài bài viết được server trả qua HTTP/1.1 trên `127.0.0.1`. Đây là website do nhóm sở hữu theo yêu cầu của brief. GitHub public dùng cho mã và bằng chứng nghiên cứu. Nhóm có thể chạy demo website ngay từ máy local. Dùng Node.js cho server, crawler và runner.

- **Crawler demo** bắt đầu ở trang chủ, đọc `robots.txt`, lấy các liên kết nội bộ, chuẩn hóa URL, loại URL trùng và lần lượt gửi `GET` trong cùng origin. Nó đọc và ghi dấu hiệu đã nhận văn bản bài viết khi có `200`. Dùng một URL được chỉ thị tránh để cho thấy crawler tuân thủ sẽ bỏ qua từ phía client. Crawler cũng đọc `llms.txt` để tìm và tải một tài liệu công khai. Model huấn luyện, lập chỉ mục hay tạo câu trả lời nằm ngoài phép đo HTTP. [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), [đề xuất llms.txt](https://llmstxt.org/)
- **Chủ website quy định quyền đọc; backend hoặc lớp edge thực thi.** Frontend có thể hiển thị trang chủ, giá hoặc thông báo dựa trên phản hồi. Backend kiểm tra quyền trước khi đọc hoặc gửi toàn văn bài viết. Phần công khai cung cấp tiêu đề, liên kết và chỉ dẫn. Toàn văn dùng để đo được phục vụ qua route có chính sách.
- **Runner benchmark** phát lại cùng 1.000 `GET` tới các URL bài viết thật trên website local cho mọi cấu hình. Fixture quyết định thành phần, URL và thứ tự gửi. Lượt demo khám phá liên kết và lượt replay benchmark dùng chung website và chính sách, với log riêng. Mô tả số đo là traffic AI crawler giả lập trong workload đã định. Kết quả áp dụng cho chính sách server của nhóm trong các điều kiện đo.

```mermaid
flowchart LR
    F[Fixture 1.000 request] --> R[Runner local]
    R --> S[GET /articles/:id]
    S --> P[Chính sách của lượt đo]
    P --> A[200 và nội dung]
    P --> B[403 hoặc 402]
    A --> M[Runner ghi kết quả]
    B --> M
    M --> O[Log thô và bảng tổng hợp]
```

Hai tệp chỉ dẫn được phục vụ giống nhau ở mọi cấu hình. `/articles/:id` là cùng một route ở mọi chế độ. Runner chọn chế độ khi khởi động server. Một URL được phép crawl theo chỉ thị vẫn có thể yêu cầu quyền đọc ở backend.

### Kiểm tra crawler có tuân thủ `robots.txt`

Chạy một ca kiểm tra nhỏ trước benchmark trên website local. Trang chủ trỏ tới cả URL `Allow` và URL `Disallow` áp dụng cho cùng crawler. Ghi đúng bản `robots.txt` mà crawler đọc. Crawler ghi `run_id`, URL đã phát hiện, quy tắc áp dụng và quyết định `fetch` hoặc `skip`. Access log của server ghi URL thực sự nhận được trong lượt đó. Kiểm tra crawler đã khám phá URL thuộc cả hai nhóm và đã yêu cầu ít nhất một URL được phép để xác nhận lượt crawl hoạt động.

Tính **tỷ lệ tuân thủ** bằng số URL mà crawler ghi `skip` vì `Disallow` và server xác nhận không nhận request, chia cho tổng số URL `Disallow` mà crawler đã phát hiện. Đếm mỗi URL một lần trong mỗi lượt. Request đến server với URL `Disallow` là bằng chứng về vi phạm trong ca kiểm tra này. Đánh dấu lượt bị lỗi hoặc thiếu log là chưa đủ bằng chứng. Báo cả số đếm và mẫu số. Nếu crawler chưa phát hiện URL `Disallow` nào, lượt đó chưa đo được tỷ lệ. Lưu log dưới `results/` cùng bằng chứng xem crawler đã dùng bản chính sách nào. Ca kiểm tra xác minh hành vi của crawler do nhóm viết. [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html)

### Demo khám phá tài liệu qua `llms.txt`

Thêm một tài liệu Markdown công khai, chẳng hạn `/docs/crawl-guide.md`, được giới thiệu trong `/llms.txt`. Dùng tài liệu riêng cho ca kiểm tra để log cho thấy nguồn phát hiện link. Crawler gửi `GET /llms.txt`, đọc link Markdown, áp dụng `robots.txt` cho URL đích rồi tải tài liệu. Trace ghi nguồn link là `llms.txt`, URL tài liệu và kết quả `200`. Đây là bằng chứng của việc khám phá nội dung. Quyền đọc bài trả phí được kiểm tra ở luồng `402` bên dưới. [Đề xuất llms.txt](https://llmstxt.org/)

### Demo giao dịch pay-per-crawl

1. Crawler phát hiện URL bài viết có giá mà `robots.txt` cho phép nó yêu cầu, rồi gửi `GET` lần đầu.
2. Gate trả `402 Payment Required` với giá bằng đơn vị thử nghiệm và mã báo giá gắn với URL. Crawler dừng nếu chính sách chi tiêu không chấp nhận giá.
3. Với kịch bản chấp nhận, bộ mô phỏng thanh toán xác nhận báo giá và cấp token thử nghiệm cho bài đó. Crawler gửi lại cùng URL với token. Backend xác minh quyền rồi trả `200` và toàn văn. Lưu trace để video có bằng chứng về cả lần từ chối và lần được cấp nội dung.

Demo dùng giá, biên nhận và token do nhóm định nghĩa. Theo trace, kiểm tra crawler dừng khi từ chối giá và chỉ retry sau khi được cấp token khi chấp nhận giá. Đối chiếu với access log để xác nhận lần `402` chưa gửi nội dung bảo vệ và lần `200` đã gửi. RFC 9110 dành mã 402 cho sử dụng tương lai. Cloudflare là ví dụ về triển khai có báo giá và quy trình xác thực crawler riêng. Phép đo chính cấp token sẵn để giữ tải tương đương và đo bước xác minh. Lần `402` đầu tiên, thanh toán và retry của demo được ghi riêng khỏi workload 1.000 request. [RFC 9110 §15.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.3), [Cloudflare Pay Per Crawl](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/use-pay-per-crawl-as-ai-owner/crawl-pages/)

## 2. Workload và hợp đồng của từng chính sách

Các mã bên dưới là **kỳ vọng để kiểm tra implementation**. Kết quả trên report và slide lấy từ log các vòng đo thực tế.

| Nhóm trong workload | Số request | A · `robots.txt` thụ động | B · lọc User-Agent | C · gate HTTP 402 |
| --- | ---: | ---: | ---: | ---: |
| Người dùng hợp lệ, có quyền đọc | 400 | 200 | 200 | 200 |
| Crawler đã thanh toán giả lập, User-Agent nằm trong danh sách lọc | 100 | 200 | 403 | 200 |
| Crawler chưa trả phí, User-Agent nằm trong danh sách lọc | 300 | 200 | 403 | 402 |
| Crawler chưa trả phí, User-Agent ngoài danh sách lọc | 200 | 200 | 200 | 402 |

Fixture do runner tạo từ seed và chứa `request_id`, `article_id`, nhóm, User-Agent mẫu và thông tin để cấp token. Runner giữ nhãn nhóm để tổng hợp log. Trong B, server chỉ phân loại theo danh sách User-Agent giả lập. Trong C, server xét quyền đọc trên token được cấp trước cho nhóm hợp lệ. Tất cả request được lặp lại với cùng nội dung và header đầu vào theo từng cấu hình.

Token thử nghiệm mang quyền đọc nội dung và thời hạn. Harness ký token trước vòng đo. Verifier kiểm tra tính hợp lệ và quyền đọc tại lúc xử lý request. Ca thiếu token, chữ ký không hợp lệ hoặc token hết hạn dùng để kiểm tra quyết định của gate trước khi khóa workload. Dùng khóa thử nghiệm riêng cho mỗi lần chạy và ghi log bằng `request_id`. Các ca xác minh token là kiểm tra logic cấp quyền của server nhóm.

## 3. Runner và số đo

1. **Một lệnh chạy đủ.** `npm run measure` tạo fixture, khởi động server, warm-up, chạy bốn cấu hình và sinh log. Chạy tối thiểu năm vòng đối chiếu, mục tiêu mười. Mỗi cấu hình nhận cùng 1.000 request và cùng lịch gửi trong một vòng. Sau pilot, cố định mức tải, cấu hình kết nối, cache và nén. Đổi thứ tự cấu hình giữa các vòng để giảm ảnh hưởng của thứ tự chạy.
2. **Phần trăm chặn.** Đếm số request chưa trả phí bị chính sách từ chối và không nhận nội dung, chia cho 500. Đếm riêng việc crawler có quyền bị từ chối khi dùng UA filter. Lỗi kết nối hoặc timeout được ghi riêng. Smoke test kiểm tra status và kiểm tra bằng một marker trên nội dung thử nghiệm.
3. **MB outbound.** Runner đọc hết mỗi response. Đề xuất dùng chênh lệch `socket.bytesRead` giữa lúc bắt đầu request và lúc đọc xong response. Giới hạn một request đang chờ trên mỗi socket đã được gán, với HTTP/1.1 rõ ràng trên loopback. Cách này tính cả status line, header và body của `200`, `403`, `402`. Đối chiếu bằng response nhỏ có kích thước biết trước và hai request tuần tự trên cùng kết nối. Báo `baseline − gate`, theo tổng workload và riêng nhóm chưa trả phí, quy đổi 1 MB = 1.000.000 byte. [Tài liệu Node.js về `socket.bytesRead`](https://nodejs.org/api/net.html#socketbytesread)
4. **p95 do xác minh.** Mỗi vòng có cặp C và C đối chứng, chạy cùng 1.000 request và giữ mọi nhánh accept/reject cùng status và nội dung. Đối chứng tra quyết định đã tính từ verifier trong harness local. Đo từng request từ lúc gửi đến khi đọc hết body, dùng mốc thời gian `performance.now()`. Tính p95 trên đúng 500 request hợp lệ ở từng lượt rồi lấy `p95(C) − p95(C đối chứng)`. Benchmark đối chứng được chọn khi khởi động tiến trình local. [Tài liệu Node.js về `performance.now()`](https://nodejs.org/api/perf_hooks.html#performancenow)
5. **Tổng hợp từ log server và runner.** Access log phía server ghi `run_id`, `mode`, `request_id`, URL, trạng thái và quyết định phục vụ. Runner ghi nhãn nhóm, marker nội dung, `response_bytes`, `latency_ms` và lỗi nếu có. Đối chiếu hai log theo `request_id` trong từng cấu hình và vòng. Từ log đã ghép, báo tỷ lệ request crawler đã tới server, MB phản hồi phục vụ crawler và kết quả của từng chính sách. Tỷ lệ request crawler mô tả mix giả lập của bài đo. Ghi log giống nhau trong mọi cấu hình, lưu metadata về seed, runtime, OS và lịch gửi. Sinh summary gồm median, min–max của mỗi chỉ số và các chênh lệch theo cặp. Kiểm tra từ fresh clone trên máy thành viên khác.

Tài liệu kỹ thuật trên được đọc ngày 13/12/2026. Khi chạy chính thức, ghi phiên bản Node.js đã pin và trỏ `REPORT.md` tới tài liệu đúng phiên bản.

## 4. Phần kỹ thuật và phần bài nộp

| Hạng mục | Cần hoàn thành | Đề xuất phụ trách |
| --- | --- | --- |
| Server demo | Trang chủ và các trang bài viết có link nội bộ, A/B/C, `robots.txt`, `llms.txt`, báo giá 402, thanh toán giả lập, verifier và access log | `23120101` |
| Crawler, runner và dữ liệu | Crawl theo link trên website local, trace 402 → xác nhận giả lập → 200, một lệnh benchmark 1.000 GET, đối chứng p95, log thô và summary | `23120105` |
| Tái lập và nguồn | `README.md` từ fresh clone, chạy đối chiếu, kiểm chứng API và nguồn chính thức có ngày đọc | `23120111` điều phối |
| Báo cáo | `REPORT.md` ≤3 trang, link repo dòng đầu. Trình bày câu hỏi, setup, kết quả có đơn vị và độ dao động, khuyến nghị và giới hạn. | `23120111` tổng hợp |
| Slide và video | `slides.pdf` và `TALK.md` dẫn video ≤8 phút mở được bằng link. Ba thành viên nói về câu hỏi, demo crawl và 402, cách chạy phép đo rồi kết quả/khuyến nghị. | Cả nhóm |
| Nhật ký AI và tự chấm | `AI-LOG.md` có công cụ, Changed/Rejected thực tế và cách phát hiện một lỗi từ AI. `SELF_ASSESSMENT_REPORT.md` chỉ rõ bằng chứng cho sáu tiêu chí. | Cả nhóm |
| Nộp và red team | GitHub public, zip có `.git`, tên theo MSSV và tổng điểm tự chấm. Nộp Classroom, đăng bài theo brief. Theo dõi cặp để mở issue kèm lệnh, số liệu và bằng chứng. | `23120101` điều phối |

Đến cuối **16/12**, lệnh đo cần chạy qua tất cả cấu hình và xuất log kiểm tra. Ngày **17/12**, chốt bộ dữ liệu có thể chạy lại. Dùng cùng summary cho báo cáo, slide và video. Khi thảo luận, nói rõ kết quả phụ thuộc vào mix crawler, kích thước nội dung, tỷ lệ crawler tự tuân thủ chỉ thị, môi trường loopback và mô hình token cục bộ.
