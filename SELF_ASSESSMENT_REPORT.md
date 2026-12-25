# Seminar E2 · Báo cáo tự chấm

Nhóm CSC13114 · CQ2023/3

- 23120101 — Nguyễn Minh Tú
- 23120105 — Huỳnh Mạnh Tường
- 23120111 — Phạm Quốc Nam Anh

**Tổng điểm nhóm tự chấm 92/100.** Video được tự chấm 14/15 dựa trên bản cuối và các mốc bằng chứng trong TALK.md. [Repository](https://github.com/AWAD-26-27/ai-crawler-content-policy)

## Tự chấm theo rubric

| Tiêu chí | Tối đa | Nhóm tự chấm | Bằng chứng |
| --- | ---: | ---: | --- |
| 1. Câu hỏi và baseline | 15 | 14 | Câu hỏi định lượng tỷ lệ chặn, MB HTTP và p95. Phần thiết lập giữ cùng endpoint, bài viết, fixture và chỉ dẫn crawl. C đối chứng giữ cùng status và body. [Câu hỏi](REPORT.md#câu-hỏi) · [Thiết lập](REPORT.md#thiết-lập) |
| 2. Khả năng chạy lại phép đo | 30 | 28 | `npm run measure` tạo raw log và bảng tổng hợp. Cả bộ tham chiếu và lượt clone sạch có 5/5 vòng hợp lệ. Đối chiếu độc lập 20.000 request tham chiếu theo khóa log, status, body, byte và p95. Lượt chạy lại dùng cùng máy vật lý. [Lệnh tái lập](README.md#tái-lập-benchmark-từ-clone-sạch) · [Raw log tham chiếu](results/reference/runs/) · [Raw log chạy lại](results/reproduction/runs/) · [QA](results/QA.md) |
| 3. Kết quả và khuyến nghị | 20 | 18 | Báo tỷ lệ chặn, byte tiết kiệm và p95 theo cặp có median và min–max. Giải thích trường hợp B từ chối crawler có quyền, khi cân nhắc gate và khi ưu tiên index nội dung công khai. Cả hai khoảng chênh lệch p95 đều đi qua 0. [Kết quả](REPORT.md#kết-quả) · [Khuyến nghị và giới hạn](REPORT.md#khuyến-nghị-và-giới-hạn) · [Bảng tổng hợp](results/reference/SUMMARY.md) |
| 4. Video trình bày | 15 | 14 | Bản cuối dài 6:14, có giọng cả ba thành viên và mở được khi đăng xuất. Video trình bày câu hỏi/baseline, demo HTTP 402, crawler/access log, `npm run measure` với 5/5 vòng hợp lệ, kết quả có đơn vị và min–max, rồi kết luận. [Video và mốc bằng chứng](TALK.md) · [Slides](slides.pdf) |
| 5. Nguồn và dữ kiện | 10 | 9 | Báo cáo dẫn RFC 9309, đề xuất `llms.txt`, RFC 9110 và tài liệu Cloudflare kèm ngày truy cập. Metadata lưu phiên bản Node, OS, máy và thông số thực chạy. [Thiết lập và nguồn](REPORT.md#thiết-lập) · [Metadata vòng 1](results/reference/runs/round-01/meta.json) |
| 6. Nhật ký AI | 10 | 9 | Nhật ký ghi công cụ, phần việc và các mục Changed/Rejected. Có lỗi smoke test che mất lỗi gốc, thời gian pilot được loại khỏi số liệu báo cáo và lỗi C đối chứng được tái lập, sửa, kiểm tra lại. [AI-LOG.md](AI-LOG.md#changed--rejected) · [QA](results/QA.md) |
| **Tổng** | **100** | **92** | **14 + 28 + 18 + 14 + 9 + 9 = 92** |

## Phần chưa đạt

- Hai bộ benchmark tái lập trên cùng một máy vật lý. Phép đo dùng loopback và token cấp sẵn nên chưa có dữ liệu từ máy khác, mạng Internet hoặc giao dịch thật.

## Điều nhóm sẽ làm khác

Kiểm tra C và C đối chứng theo từng request ngay từ pilot, kể cả warm-up và request thiếu token. Chạy thêm trên một máy khác để xem kết quả nào giữ được và độ dao động p95 thay đổi ra sao.

## Sử dụng AI

Codex hỗ trợ đọc rubric, rà soát runner, kiểm chứng số liệu và soạn báo cáo, slide, kịch bản. Playwright ghi clip demo local. Chi tiết về phần giữ, sửa và loại bỏ nằm trong [AI-LOG.md](AI-LOG.md).

## Trạng thái nộp

Hồ sơ đóng gói thành `23120101-23120105-23120111_92.zip`, gồm repository và lịch sử `.git`. Video nộp bằng link YouTube trong [TALK.md](TALK.md).
