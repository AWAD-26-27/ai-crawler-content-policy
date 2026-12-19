# Kế hoạch triển khai và bàn giao server E2

Phần này cung cấp website local để demo và tích hợp crawler/runner. Cùng ba bài viết trong `content/` được dùng ở mọi chế độ. Kết quả benchmark được tạo ở bước tích hợp runner.

| Bước | Công việc | Điều kiện bàn giao |
| --- | --- | --- |
| 1 | Khởi tạo ứng dụng Node.js với HTTP/1.1 trên `127.0.0.1`. Dựng trang chủ, trang bài viết, stylesheet và tài liệu crawl. | `npm start` khởi động được. Trang chủ có link tới cả ba bài. API trả Markdown cho runner và trang HTML cho trình duyệt. |
| 2 | Công bố hai tệp chỉ dẫn. `robots.txt` có một bài được chỉ thị bỏ qua. `llms.txt` có link tới một tài liệu Markdown công khai riêng. | Hai tệp trả cùng nội dung ở A/B/C. Bài bị `Disallow` vẫn truy cập được ở A nếu request đã tới endpoint. Link trong `llms.txt` trả `200`. |
| 3 | Thực thi A/B/C tại cùng route bài viết. A phục vụ request đã tới server. B lọc `SeminarCrawler` theo User-Agent. C kiểm tra quyền đọc. | Đối chiếu bốn nhóm request với bảng trạng thái trong thiết kế. Phản hồi `403`/`402` không chứa toàn văn. |
| 4 | Dựng luồng HTTP 402. Báo giá có thời hạn và gắn với bài viết. Xác nhận giả lập trả token đọc đúng bài. Thêm nút xác nhận để quay demo trực tiếp trên trình duyệt. | API có trace `GET 402 → POST 200 → GET 200`. Trình duyệt có trace `GET 402 → POST 303 → GET 200`. Token sai bài, bị sửa hoặc hết hạn vẫn nhận `402`. |
| 5 | Chốt hợp đồng cho runner. Cho phép khởi động server trên port động, cấp token fixture trước và dùng quyết định tính trước trong chế độ C đối chứng. Ghi access log JSON Lines. | C và đối chứng trả cùng status và nội dung trên fixture kiểm tra. Ghép được access log theo `run_id`, `mode`, `request_id`. Mốc thời gian và byte HTTP sẽ đo ở runner. |
| 6 | Viết hướng dẫn chạy và lệnh kiểm tra bàn giao. Lưu mẫu phản hồi và access log do kiểm tra tạo ra. | Một lệnh kiểm tra bài viết, tệp chỉ dẫn, ma trận A/B/C, thanh toán, token và log. Tài liệu chỉ rõ lệnh chạy, route, header, dữ liệu mẫu và API dành cho runner. |

Nguồn tham chiếu nội bộ: [Kế hoạch seminar](SEMINAR_PLAN.md) và [thiết kế kỹ thuật](TECHNICAL_DESIGN.md).
