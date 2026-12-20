# Kịch bản video E2 · 7 phút 30 giây

Ba thành viên tự ghi giọng và trình bày phần của mình. Có thể ghép ba đoạn theo thứ tự dưới đây. [Slides](../slides.pdf) · [Clip màn hình demo HTTP 402](http402-demo.mp4) · [Kết quả benchmark](../results/reference/SUMMARY.md)

| Thời gian mục tiêu | Người nói | Slides |
| --- | --- | --- |
| 00:00–02:00 | `23120101` | 1–3 · Câu hỏi, các cấu hình, demo HTTP 402 |
| 02:00–04:45 | Tường · `23120105` | 4–5 · Crawler, trace và cách đo |
| 04:45–07:30 | Nam Anh · `23120111` | 6–8 · Kết quả, độ dao động, khuyến nghị |

## 23120101 · Câu hỏi và demo HTTP 402

**00:00–00:50 · Slides 1–2.**

> Trong seminar này, nhóm đặt câu hỏi: với cùng một nghìn request đã được gửi tới một website, HTTP 402 ngăn được thêm bao nhiêu crawler chưa trả phí nhận toàn văn, giảm bao nhiêu MB phản hồi, và bước xác minh token ảnh hưởng thế nào đến p95?
>
> Nhóm giữ cùng endpoint và nội dung. A công bố `robots.txt` và phục vụ request đã tới server. B từ chối tên crawler trong danh sách. C kiểm tra quyền đọc. C đối chứng trả cùng kết quả với C bằng quyết định tính trước, để so độ trễ khi có hoặc không gọi verifier cho từng request.

**00:50–02:00 · Slide 3, sau đó cho xem thao tác trên trình duyệt hoặc chèn clip màn hình.**

> Đây là một bài chưa có quyền đọc. GET đầu tiên nhận 402 và báo giá một đơn vị demo. Tôi xác nhận thanh toán giả lập. Trình duyệt nhận 303 và quay lại URL bài viết. GET tiếp theo trả 200 và server gửi toàn văn.
>
> Crawler gọi cùng luồng qua API. Khi đó bước xác nhận trả 200 kèm token, rồi crawler dùng token để lấy bài. Nhóm cũng có ca từ chối báo giá và không gửi POST. Trong benchmark, token đã được cấp trước để đo phần xử lý request ở server. Tiếp theo Tường sẽ cho xem crawler tự quyết định gửi request như thế nào.

Quay thao tác bằng `SITE_MODE=C npm start`, mở `http://127.0.0.1:3210` trong một cửa sổ mới, chọn bài observability và bấm xác nhận. Clip chỉ ghi màn hình, để thành viên lồng tiếng theo đoạn trên.

## Tường · Crawler và cách đo

**02:00–03:10 · Slide 4, mở trace hoặc terminal.**

> Crawler bắt đầu ở trang chủ, đọc `robots.txt` rồi phát hiện các link bài viết. Trace cho thấy crawler tìm thấy một URL khớp `Disallow` và skip URL đó. Nhóm kiểm tra access log để xác nhận request bài này không đến server. Kết quả của ca demo là một trên một URL bị `Disallow` được bỏ qua.
>
> Crawler còn đọc `llms.txt`, lấy link tới tài liệu công khai và nhận 200. Trace ghi rõ nguồn của link. Hai ca này kiểm tra quyết định của crawler. Phép đo chính phát lại một danh sách request đã định trước để kiểm tra server xử lý ra sao khi request thực sự đến.

**03:10–04:45 · Slide 5, chạy lệnh hoặc cho xem kết quả chạy đã lưu.**

> Từ repo, sau khi cài dependency, nhóm chạy `npm run measure`. Một vòng gồm một nghìn request mỗi cấu hình, nên bốn cấu hình và năm vòng tạo hai mươi nghìn request tính điểm. Mỗi cấu hình nhận bốn trăm request người dùng có quyền, một trăm crawler có quyền, và năm trăm crawler chưa trả phí. Ba trăm request chưa trả phí mang tên nằm trong danh sách lọc, còn hai trăm ở ngoài danh sách.
>
> Nhóm chạy HTTP/1.1 trên loopback với cùng cơ chế kết nối và cùng fixture trong mỗi vòng. Warm-up nằm ngoài mẫu đo. Runner đo byte nhận trên socket, gồm dòng trạng thái, header và body. Sau đó ghép log client và server theo request ID, kiểm tra C và C đối chứng trả cùng status và body rồi mới tổng hợp. Nam Anh sẽ trình bày số thực đo.

Lệnh có thể hiện khi quay:

```bash
node scripts/demo-crawler.mjs
npm run measure
```

Nếu dùng log đã lưu, mở [SUMMARY.md](../results/reference/SUMMARY.md) và [metadata vòng 1](../results/reference/runs/round-01/meta.json) trên màn hình. Giữ dòng `5/5 valid rounds` đủ lâu để đọc.

## Nam Anh · Kết quả, độ dao động và khuyến nghị

**04:45–05:55 · Slide 6.**

> Trong năm trăm request crawler chưa trả phí, A chặn không phần trăm số request đã tới endpoint, B chặn sáu mươi phần trăm và C chặn một trăm phần trăm. C giảm 7,760 MB so với A và 1,379 MB so với B trên toàn workload. Đó là median mỗi vòng, với min và max trùng nhau ở độ chính xác đang hiển thị.
>
> Lọc theo tên bot còn chặn cả một trăm request crawler đã có quyền. Gate C phục vụ đủ một trăm request đó. Vì vậy mức giảm MB của B cần được đọc cùng số request hợp lệ mà nó từ chối.

**05:55–06:55 · Slide 7.**

> Nhóm tính p95 trên năm trăm request có quyền, rồi lấy chênh lệch C trừ C đối chứng ngay trong từng vòng. Median chênh lệch của bộ tham chiếu là 1,901 mili giây, min–max từ âm 1,008 đến dương 4,135. Lượt clone sạch cho median 0,717 mili giây, khoảng từ âm 0,720 đến dương 1,664. Tỷ lệ chặn và outbound giữ nguyên ở độ chính xác báo cáo. Vì khoảng chênh lệch p95 đi qua không ở cả hai lần, nhóm chưa xác định được một mức tăng ổn định.

**06:55–07:30 · Slide 8 và kết.**

> Nhóm cân nhắc gate 402 khi cần thực thi quyền đọc ở server và traffic chưa có quyền đủ lớn. Với tài liệu công khai cần index rộng và chi phí tải thấp, có thể dùng chỉ dẫn crawl và theo dõi tải. Các số trên áp dụng cho fixture giả lập, các bài cố định, kết nối loopback và token cấp sẵn. Cảm ơn thầy và các bạn.

Khi ghép xong, lấy mốc thời gian thực của ba người nói, lệnh hoặc log, kết quả và khuyến nghị để điền [phần tự đánh giá](../SELF_ASSESSMENT_REPORT.md). Chọn link xem được khi đã đăng xuất và cập nhật [TALK.md](../TALK.md).
