# Kế hoạch seminar E2 — AI crawlers and content policy: robots.txt, llms.txt, pay-per-crawl with HTTP 402

**Nhóm** `23120101-23120105-23120111`  
**Cập nhật** 13/12/2026, giờ Việt Nam (UTC+7)

Nhóm làm một nghiên cứu thực nghiệm trên web server local của nhóm. Ưu tiên số một là để người chấm clone repo, chạy một lệnh và đối chiếu mọi số trên báo cáo và slide với log. Mục tiêu hoàn thành và nộp **trước 22:00 ngày 20/12/2026**, trong tuần 14–20/12. Hạn chính thức là **22:00 ngày 30/12/2026**. Mốc bình chọn 29/11 và buổi trình bày trực tiếp 03/12 đã qua. Bài nộp sau mốc bình chọn vẫn chấm theo rubric trên video. [Brief và rubric CQ2023/3](<SEMINAR — brief and rubric (CQ2023-3).pdf>)

## 1. Câu hỏi và phạm vi

> Trên cùng một workload hỗn hợp 1.000 HTTP request, gate pay-per-crawl trả HTTP 402 chặn được bao nhiêu phần trăm request crawler chưa trả phí khỏi nhận nội dung và tiết kiệm bao nhiêu MB phản hồi outbound so với `robots.txt` thụ động và lọc User-Agent? Việc xác minh token làm p95 của request hợp lệ tăng bao nhiêu ms?

`robots.txt` truyền đạt quy tắc crawler được yêu cầu tuân theo. Demo đối chiếu log để thấy crawler bỏ qua URL khớp `Disallow`. `llms.txt` là đề xuất cung cấp thông tin giúp agent sử dụng website. Demo cho crawler đọc tệp, lấy link tài liệu công khai rồi gửi `GET` theo link đó. Giữ cả hai tệp giống nhau ở mọi cấu hình. Lượt đo chính phát đủ 1.000 request đã được gửi tới endpoint nội dung. Vì vậy kết quả của baseline `robots.txt` áp dụng cho request đã đến server. Hành vi crawler tự ngừng hoặc khám phá URL trước khi gửi request nội dung nằm ngoài lượt đo chính. [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), [đề xuất llms.txt](https://llmstxt.org/)

Nhóm dựng website local có trang chủ, liên kết và các bài viết. Crawler demo khám phá liên kết trên chính website này. Backend giữ toàn văn và kiểm tra quyền đọc trước khi trả nội dung. Demo lưu trace `GET → 402 kèm báo giá → thanh toán giả lập cấp token → GET kèm token → 200`. RFC 9110 §15.5.3 dành mã 402 cho sử dụng tương lai. Cloudflare là ví dụ về sản phẩm dùng 402 để thông báo yêu cầu thanh toán. Benchmark phát lại workload lên cùng website với token đã cấp sẵn. Chi phí thu tiền, cấp token và round trip thanh toán nằm ngoài phép đo. Các nguồn kỹ thuật trong mục này đã được đọc ngày **13/12/2026**. [RFC 9110 §15.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.3), [Cloudflare Pay Per Crawl](https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/use-pay-per-crawl-as-ai-owner/crawl-pages/)

## 2. Thiết kế phép đo

Xem [thiết kế kỹ thuật sơ bộ](TECHNICAL_DESIGN.md) để triển khai luồng crawler, chính sách server, runner và định dạng log.

### Workload và đối chứng

Workload đề xuất cho mỗi cấu hình gồm 400 request của người dùng hợp lệ, 100 của crawler có quyền crawl đã thanh toán giả lập và 500 của crawler chưa trả phí. Trong nhóm chưa trả phí, 300 request dùng User-Agent thuộc danh sách lọc và 200 request dùng User-Agent ngoài danh sách lọc. Crawler đã trả phí dùng User-Agent thuộc danh sách lọc để kiểm tra tình huống lọc theo chuỗi từ chối cả crawler có quyền. Harness giữ nhãn thực của từng request để chấm kết quả. Chính sách chỉ đọc tín hiệu nó được thiết kế để sử dụng. Các tỷ lệ trên là giả định của workload.

| Cấu hình | Quyết định cho endpoint nội dung |
| --- | --- |
| A · `robots.txt` thụ động | Phục vụ request đến endpoint và công bố chỉ thị crawl qua `robots.txt`. |
| B · lọc User-Agent | Trả `403` cho User-Agent thuộc danh sách lọc. |
| C · gate HTTP 402 | Xác minh token cho endpoint được bảo vệ. Token hợp lệ nhận nội dung. Yêu cầu thiếu quyền nhận `402` trong mô hình thử nghiệm. |
| C đối chứng · chi phí xác minh | Chạy riêng trong harness local. Thay lời gọi verifier theo từng request bằng kết quả đã tính trước từ verifier cho cùng dữ liệu. Giữ nguyên nhánh chấp nhận/từ chối và response. |

Dùng một ứng dụng, một endpoint, cùng fixture nội dung và cùng workload trong bốn cấu hình. Chốt và ghi lại runtime, OS, máy chạy, commit, seed, lịch gửi request, warm-up, concurrency, keep-alive, cache và nén. Dùng HTTP/1.1 trên loopback, tắt nén, cache và retry của runner. Cố định seed và lịch phát trong mỗi vòng đối chiếu, đổi thứ tự chạy các cấu hình giữa các vòng. Các request warm-up nằm ngoài 1.000 request tính điểm.

### Cách tính và cách kiểm tra

| Chỉ số | Cách tính theo từng vòng |
| --- | --- |
| Tỷ lệ chặn crawler chưa trả phí | `100 × số request chưa trả phí bị chính sách từ chối / 500`. Kiểm tra phản hồi từ chối không chứa nội dung được bảo vệ. Báo tỷ lệ từng cấu hình và mức tăng của C so với A/B theo **điểm phần trăm**. Timeout và lỗi harness được báo riêng. |
| Outbound tiết kiệm | Tổng byte HTTP/1.1 phản hồi thực nhận, gồm status line, header và body, tính cả `403`/`402`. Chia chênh lệch `bytes baseline − bytes C` cho 1.000.000 để ra MB. Báo trên toàn workload và trên riêng nhóm chưa trả phí để thấy tác động của những crawler hợp lệ bị B từ chối. |
| p95 tăng do xác minh token | Tính p95 latency từ lúc gửi request đến lúc đọc hết response trên cùng 500 request hợp lệ ở C và C đối chứng, rồi lấy `p95(C) − p95(C đối chứng)` theo ms. Kiểm tra hai bên trả cùng trạng thái và nội dung cho từng request. |
| Chỉ số giải thích | Từ access log của website đối chiếu với log runner, tính tỷ lệ request crawler trong traffic giả lập và tổng MB phản hồi cho crawler. Báo số request nhận nội dung, bị từ chối và tỷ lệ chấp nhận của từng nhóm hợp lệ. |

Chạy **10 vòng đối chiếu** dự kiến, tối thiểu **5 vòng**. Mỗi vòng chạy đủ workload cho từng cấu hình. Báo median và min–max theo các vòng, bao gồm chênh lệch tính theo từng cặp trong cùng vòng. Báo cả chênh lệch p95 gần 0 nếu kết quả nằm trong độ dao động. Lỗi hạ tầng hoặc sai số lượng request phải xuất hiện trong log và được xử lý trước khi công nhận vòng đo.

Dùng một lệnh dự kiến `npm run measure` từ repo để khởi động server local, chạy các cấu hình, in kết quả và lưu access log của server cùng log phía runner dưới `results/`. Đối chiếu theo mã vòng, cấu hình và request ID. Sinh bảng tổng hợp từ hai log để dùng chung cho báo cáo, slide và video. Lưu trace demo riêng. Dùng fixture vài response nhỏ để đối chiếu việc đếm byte, rồi chạy lại từ fresh clone trên máy của thành viên khác. Kiểm tra cả sáu nhóm bằng chứng của rubric trước khi nộp.

Khi diễn giải, nêu điều kiện có lợi cho gate dựa trên số đo và một tình huống nên cân nhắc cách khác, ví dụ trang công khai cần index rộng và chi phí tải thấp. Các giới hạn cần bàn gồm tỷ lệ crawler giả lập, payload, crawler tuân thủ `robots.txt` trước khi gửi, máy local, phần mạng ngoài HTTP và việc cấp quyền/thanh toán thực tế.

## 3. Phase, người phụ trách và đầu ra

Ngày và phân công dưới đây là đề xuất cho nhóm. Các deadline chính thức dùng giờ Việt Nam.

| Phase | Ngày | Phụ trách | Điều kiện hoàn thành |
| --- | --- | --- | --- |
| 1 · Đăng ký và chốt thiết kế | 14/12 | Cả nhóm, `23120101` điều phối | Kiểm tra Classroom. Nếu hàng E2 đã có đúng ba MSSV thì giữ hàng đó. Nếu trống thì điền. Nếu nhóm khác đã đăng ký thì dùng hàng Extra với mã và tên E2. Chốt câu hỏi, workload, tiêu chí đo và repo GitHub public. |
| 2 · Làm demo và harness | 15–16/12 | `23120101` làm app, `23120105` làm crawler và runner, `23120111` dựng khung report và đọc nguồn | Cuối ngày 16/12, log demo cho thấy crawler áp dụng `robots.txt`, lấy được tài liệu qua link trong `llms.txt` và đi hết luồng 402 đến 200. Một lệnh chạy A/B/C và đối chứng trên cùng fixture, sinh log server và runner. Ghi `AI-LOG.md` từ ngày đầu dùng công cụ. |
| 3 · Đo và đối chiếu | 17/12 | `23120105` chạy, `23120111` kiểm tra từ fresh clone | Pilot để chốt tải, rồi chạy tối thiểu 5 vòng, mục tiêu 10. Chốt dữ liệu thô, bảng tổng hợp, median và min–max sau khi kiểm tra số request, cách đếm byte và công thức. |
| 4 · Viết và quay | 18–19/12 | `23120111` tổng hợp, cả ba trình bày | Hoàn thiện `REPORT.md` ≤3 trang và `slides.pdf` ngày 18/12. Quay ngày 19/12. `TALK.md` trỏ tới video ≤8 phút mở được bằng link. Video có câu hỏi, lệnh hoặc log, kết quả có đơn vị và độ dao động, rồi khuyến nghị. |
| 5 · Kiểm tra và nộp | 20/12 | `23120101` nộp, hai thành viên đối chiếu | Chấm video thực tế và điền đủ sáu hàng tự đánh giá, giải nén để kiểm tra repo và `.git`, kiểm tra link khi đăng xuất. Một thành viên nộp trên Classroom bằng tài khoản trường trước 22:00, rồi đăng Facebook theo brief. |
| 6 · Red team | Từ 21/12 theo lịch Classroom | `23120105` chạy lại study được giao, `23120111` kiểm tra bằng chứng, `23120101` mở issue | Một issue `[red-team] 23120101-23120105-23120111` ghi lệnh đã chạy, số của hai nhóm và ít nhất một phát hiện có bằng chứng. |

Để vừa một tuần, giữ một web server local, nội dung giả lập và token cấp trước. Nếu lệnh đo chưa ổn cuối ngày 16/12, dành sáng 17/12 để sửa và ưu tiên hoàn tất năm vòng có log đủ trước khi chốt số. Ngày 20/12 dành cho kiểm tra và nộp. Có thể dời sang tuần kế tiếp nếu cần sửa kết quả sau khi chạy từ fresh clone.

## 4. Đối chiếu rubric và nộp bài

| Tiêu chí | Điểm | Bằng chứng cần có |
| --- | ---: | --- |
| Câu hỏi và baseline | 15 | `REPORT.md` nêu một câu hỏi, đơn vị đo, cấu hình và các biến giữ cố định. |
| Khả năng chạy lại | 30 | `README.md` chỉ đường từ fresh clone đến lệnh đo. `results/` lưu log từng vòng và bảng tổng hợp để truy mọi số trên slide và report. |
| Kết quả và khuyến nghị | 20 | Giải thích chênh lệch, chi phí, khi nào nên dùng, khi nào nên chọn cách khác và giới hạn của phép đo. |
| Video | 15 | ≤8 phút, mở được bằng link, cả ba thành viên có phần trình bày. Có lệnh hoặc log, kết quả có đơn vị và độ dao động. |
| Nguồn và dữ kiện | 10 | Mọi thông tin về phiên bản, ngày, trạng thái, API có tài liệu chính thức hoặc release notes và ngày đọc. Phiên bản runtime thực tế lấy từ môi trường chạy. |
| Nhật ký AI | 10 | Ghi công cụ và công việc. Có mục Changed/Rejected từ quá trình làm thật, trong đó ít nhất một lỗi trợ lý và cách nhóm phát hiện, kiểm chứng. |

- Repo GitHub public và zip có `.git`. File cần có gồm `README.md`, lệnh đo, `results/`, `REPORT.md` (link repo ở dòng đầu), `slides.pdf`, `TALK.md`, `AI-LOG.md`, `SELF_ASSESSMENT_REPORT.md`.
- Tên zip là `23120101-23120105-23120111_<điểm_tự_chấm>.zip`. File tự đánh giá có điểm và vị trí bằng chứng cho cả sáu tiêu chí, kèm mục ngắn về phần chưa làm được. Điểm trong tên zip bằng tổng trong bảng. Thiếu file tự đánh giá bị trừ 10 điểm.
- Một thành viên nộp bằng tài khoản `<StudentID>@student.hcmus.edu.vn`. Bài đăng trong nhóm AWAD FIT HCMUS bắt đầu bằng `#AWADSeminar23_3` và có tiêu đề, câu hỏi, một số đo nổi bật và link video. [Nhóm AWAD FIT HCMUS](https://www.facebook.com/groups/awad.fit.hcmus)
- Nếu nộp trước **22:00 ngày 20/12**, xem Classroom ngày **21/12**. Nếu được ghép hôm đó, hạn issue là **22:00 ngày 28/12**. Nếu được ghép đợt **28/12**, hạn issue là **22:00 ngày 04/01/2027**. Theo brief, nhóm nộp sau đợt 28/12 được ghép **31/12**, hạn issue **22:00 ngày 07/01/2027**. Theo thông báo Classroom nếu tuần đó chưa được ghép. Thiếu issue đúng hạn bị trừ 10 điểm. [Brief và rubric CQ2023/3](<SEMINAR — brief and rubric (CQ2023-3).pdf>)

Tại thời điểm lập kế hoạch, workspace có brief/rubric. Tình trạng hàng E2 trong sheet cần xác nhận trên Classroom. Tỷ lệ tải, phân công và lịch nội bộ là đề xuất. Kết quả benchmark sẽ lấy từ các vòng đo thực tế.
