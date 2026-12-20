# Video quay màn hình E2 · 07:30

Bốn file MP4 cùng khung hình 1280 × 720. Đây là bản hình để lồng giọng theo [kịch bản](../SCRIPT.md). Clip HTTP 402 quay từ website local. Hai phần terminal ghi lần chạy thực tế của crawler và benchmark. Số trên slide lấy từ [bộ kết quả tham chiếu](../../results/reference/SUMMARY.md).

[Video ghép 07:30](E2-quay-man-hinh-07m30s.mp4)

| Thành viên | Clip riêng | Mốc trong video ghép | Lời đọc ước lượng |
| --- | --- | --- | --- |
| Nguyễn Minh Tú · 23120101 | [Câu hỏi và HTTP 402](01-minh-tu-http402.mp4) | 00:00–02:00 | 1:24–1:37 |
| Huỳnh Mạnh Tường · 23120105 | [Crawler và benchmark](02-tuong-crawler-benchmark.mp4) | 02:00–04:45 | 1:40–1:55 |
| Phạm Quốc Nam Anh · 23120111 | [Kết quả và khuyến nghị](03-nam-anh-ket-qua.mp4) | 04:45–07:30 | 1:43–1:58 |

Ước lượng thời gian đọc liền dựa trên khoảng 135–155 đơn vị cách trắng mỗi phút. Tổng lời đọc khoảng **4:47–5:30**. Bản hình giữ các mốc 7:30 của kịch bản, dành khoảng còn lại để chuyển slide, thao tác demo, đọc số chậm và chỉ vào log. Có thể bắt đầu thu ở 00:00 của mỗi clip riêng hoặc dùng mốc bắt đầu tương ứng trong video ghép.

## Mốc hình trong video ghép

| Mốc | Hình trên màn hình |
| --- | --- |
| 00:00–00:24 | Slide 1 · Câu hỏi đo tỷ lệ chặn, MB outbound và p95. |
| 00:24–00:50 | Slide 2 · A, B, C và C đối chứng. |
| 00:50–01:02 | Slide 3 · Báo giá và luồng cấp quyền. |
| 01:02–01:18 | Website local · Mở bài, nhận 402, xác nhận, nhận 303 và đọc bài qua 200. |
| 01:18–01:48 | Log API · Luồng cấp token và ca dừng trước POST khi từ chối giá. |
| 01:48–02:00 | Slide 3 · Chuyển sang phần crawler. |
| 02:00–02:19 | Slide 4 · `robots.txt`, `llms.txt` và cách đối chiếu. |
| 02:19–03:00 | Lần chạy crawler và hình dừng trace · Skip 1/1 URL, tài liệu công khai trả 200. |
| 03:00–03:10 | Slide 4 · Chuyển từ demo sang workload benchmark. |
| 03:10–03:37 | Slide 5 · Thành phần 1.000 request và thiết lập chung. |
| 03:37–04:19 | `npm run measure` đang chạy và hình dừng log khi đạt 5/5 vòng. |
| 04:19–04:45 | Slide 5 · Kiểm tra byte và ghép request giữa hai log. |
| 04:45–05:23 | Slide 6 · Tỷ lệ chặn và MB outbound. |
| 05:23–05:55 | Bảng số request nhận toàn văn theo từng nhóm, gồm crawler có quyền. |
| 05:55–06:29 | Slide 7 · Median và min–max p95 của hai lượt. |
| 06:29–06:55 | Bảng chênh lệch p95 từng vòng của bộ tham chiếu. |
| 06:55–07:30 | Slide 8 · Khuyến nghị và giới hạn. |
