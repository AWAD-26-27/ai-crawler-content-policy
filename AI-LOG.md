# Nhật ký sử dụng AI · Seminar E2

Nhật ký này ghi các lần dùng công cụ đã được xác nhận trong repo và các phiên làm việc ngày 20–25/12/2026. Các thành viên bổ sung phần công việc của mình khi bàn giao.

| Công cụ | Phần việc | Bằng chứng |
| --- | --- | --- |
| OpenAI Codex | Đọc brief, phân biệt crawler demo với replay benchmark và hỗ trợ lập kế hoạch server. | [Kế hoạch seminar](SEMINAR_PLAN.md) · [Kế hoạch server](SERVER_TASK_PLAN.md) |
| OpenAI Codex | Tìm tài liệu có giấy phép để dùng làm payload cố định, nhập văn bản và ghi credit. | [`content/`](content/) · [Giấy phép và NOTICE](content/licenses/) |
| OpenAI Codex | Triển khai, kiểm tra website A/B/C và đối chứng, lưu mẫu HTTP và access log. | [Mã server](server/) · [Kiểm tra bàn giao](scripts/check-server.mjs) · [Log](results/server-handoff/) |
| OpenAI Codex và web search | Đối chiếu RFC 9309, RFC 9110, đề xuất `llms.txt` và tài liệu Cloudflare. Soạn báo cáo bản thảo và chạy kiểm tra server từ clone GitHub. | [Báo cáo](REPORT.md) · [Hồ sơ chạy lại](results/pre-benchmark/server-recheck.md) |
| OpenAI Codex và Playwright | Dựng slide từ bảng kết quả đã lưu, ghi màn hình luồng thanh toán trên website local và soạn lời thoại cho ba thành viên. | [Slide](slides.pdf) · [Kịch bản](presentation/SCRIPT.md) · [Clip demo](presentation/http402-demo.mp4) |
| OpenAI Codex, FFmpeg và Video Understanding | Tách giọng, đối chiếu mốc lời với cảnh demo, cân mức âm cho bản ghép làm việc và kiểm tra MP4 cuối do nhóm cung cấp. | [Video nộp và mốc kiểm tra](TALK.md) |

## Changed / Rejected

- **Changed · Sửa lỗi dọn dẹp trong smoke test.** Bản đầu do trợ lý viết đưa server vào danh sách dọn dẹp trước khi `listen` thành công. Khi quyền mở cổng bị chặn, `close()` trên server chưa chạy ném `ERR_SERVER_NOT_RUNNING` và che mất lỗi `listen EPERM`. Sau khi chuyển thao tác thêm vào danh sách xuống sau sự kiện `listening`, lệnh chạy trực tiếp hiển thị đúng lỗi gốc. Tiếp đó cùng smoke test chạy qua HTTP loopback trong Docker với Node 22 và pass. [Thứ tự khởi động trong smoke test](scripts/check-server.mjs#L31-L36)
- **Rejected · Loại thời gian chạy thử khỏi kết quả benchmark.** Pilot dùng để ước lượng thời gian chạy, giữ log trong RAM và gửi liên tục. Báo cáo sẽ lấy số từ raw log của `npm run measure` sau khi kiểm tra đủ vòng, quy tắc byte và cặp C/C đối chứng. [Cách tính và điều kiện chốt kết quả](REPORT.md#kết-quả)
- **Changed · Sửa phép đối chứng sau khi chạy lại PR #4.** Codex tái lập 500 phản hồi `500` ở C đối chứng trong một vòng do runner đưa `null` vào fixture nhưng server đọc header vắng thành chuỗi rỗng. Runner cũ vẫn gắn cờ hợp lệ. Sau sửa, tổng hợp đối chiếu từng cặp C/C đối chứng theo status và hash body, dùng byte thực đọc trên socket và MB thập phân. Hai lượt đều đạt 5/5 vòng. [Kiểm chứng](results/QA.md)

- **Changed · Chốt bằng chứng video theo bản nộp.** Dùng MP4 1080p của nhóm để đo thời lượng và kiểm tra khung hình tại các mốc chuyển người. Trang YouTube trả trạng thái phát `OK` khi truy cập không đăng nhập. Thay các mốc theo kế hoạch bằng mốc quan sát trong bản cuối. [Video và mốc bằng chứng](TALK.md)
