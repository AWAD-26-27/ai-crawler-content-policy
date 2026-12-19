# Hướng dẫn crawl website seminar E2

Website local này đăng bài về coding agent, harness và hạ tầng chạy agent.

Crawler có thể bắt đầu từ trang chủ để khám phá các bài viết và đọc `/robots.txt` trước khi tải URL đích. Tài liệu này được liệt kê riêng trong `/llms.txt` và có thể đọc công khai.

Ở chế độ thử nghiệm HTTP 402, website trả báo giá cho bài viết khi request thiếu quyền đọc. Crawler có thể xác nhận báo giá trong môi trường giả lập rồi gửi lại request với token. Đơn vị `demo-credit` chỉ dùng trong demo.
