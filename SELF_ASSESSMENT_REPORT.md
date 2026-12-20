# Seminar E2 · Báo cáo tự chấm

Nhóm CSC13114 · CQ2023/3

- 23120101 — Nguyễn Minh Tú
- 23120105 — Huỳnh Mạnh Tường
- 23120111 — Phạm Quốc Nam Anh

**Điểm nhóm tự chấm tạm thời** 78/85 cho 5 tiêu chí đã có bằng chứng. Tổng trên 100 sẽ chốt sau khi xem bản ghi thực tế. [Repository](https://github.com/AWAD-26-27/ai-crawler-content-policy)

## Tự chấm theo rubric

| Tiêu chí | Tối đa | Nhóm tự chấm | Bằng chứng |
| --- | ---: | ---: | --- |
| 1. Câu hỏi và baseline | 15 | 14 | Câu hỏi định lượng tỷ lệ chặn, MB HTTP và p95. Phần thiết lập giữ cùng endpoint, bài viết, fixture và chỉ dẫn crawl. C đối chứng giữ cùng status và body. [Câu hỏi](REPORT.md#câu-hỏi) · [Thiết lập](REPORT.md#thiết-lập) |
| 2. Khả năng chạy lại phép đo | 30 | 28 | `npm run measure` tạo raw log và bảng tổng hợp. Cả bộ tham chiếu và lượt clone sạch có 5/5 vòng hợp lệ. Đối chiếu độc lập 20.000 request tham chiếu theo khóa log, status, body, byte và p95. Lượt chạy lại dùng cùng máy vật lý. [Lệnh tái lập](README.md#tái-lập-benchmark-từ-clone-sạch) · [Raw log tham chiếu](results/reference/runs/) · [Raw log chạy lại](results/reproduction/runs/) · [QA](results/QA.md) |
| 3. Kết quả và khuyến nghị | 20 | 18 | Báo tỷ lệ chặn, byte tiết kiệm và p95 theo cặp có median và min–max. Giải thích trường hợp B từ chối crawler có quyền, khi cân nhắc gate và khi ưu tiên index nội dung công khai. Cả hai khoảng chênh lệch p95 đều đi qua 0. [Kết quả](REPORT.md#kết-quả) · [Khuyến nghị và giới hạn](REPORT.md#khuyến-nghị-và-giới-hạn) · [Bảng tổng hợp](results/reference/SUMMARY.md) |
| 4. Video trình bày | 15 | Chờ chấm | Slide và kịch bản đã có. Điền điểm sau khi kiểm tra link mở được lúc đăng xuất, thời lượng thực tế và mốc của cả ba người, câu hỏi, lệnh hoặc log, kết quả có độ dao động và khuyến nghị. [TALK.md](TALK.md) · [Slides](slides.pdf) · [Kịch bản](presentation/SCRIPT.md) |
| 5. Nguồn và dữ kiện | 10 | 9 | Báo cáo dẫn RFC 9309, đề xuất `llms.txt`, RFC 9110 và tài liệu Cloudflare kèm ngày truy cập. Metadata lưu phiên bản Node, OS, máy và thông số thực chạy. [Thiết lập và nguồn](REPORT.md#thiết-lập) · [Metadata vòng 1](results/reference/runs/round-01/meta.json) |
| 6. Nhật ký AI | 10 | 9 | Nhật ký ghi công cụ, phần việc và các mục Changed/Rejected. Có lỗi smoke test che mất lỗi gốc, thời gian pilot được loại khỏi số liệu báo cáo và lỗi C đối chứng được tái lập, sửa, kiểm tra lại. [AI-LOG.md](AI-LOG.md#changed--rejected) · [QA](results/QA.md) |
| **Tổng** | **100** | **78 + điểm video** | **14 + 28 + 18 + 9 + 9 = 78** cho 5 tiêu chí đã chấm. |

## Phần chưa đạt

- Cần bản video đầy đủ của ba người để xác minh thời lượng, quyền xem và mốc bằng chứng trước khi chấm tiêu chí 4.
- Hai bộ benchmark tái lập trên cùng một máy vật lý. Phép đo dùng loopback và token cấp sẵn nên chưa có dữ liệu từ máy khác, mạng Internet hoặc giao dịch thật.

## Điều nhóm sẽ làm khác

Kiểm tra C và C đối chứng theo từng request ngay từ pilot, kể cả warm-up và request thiếu token. Chạy thêm trên một máy khác để xem kết quả nào giữ được và độ dao động p95 thay đổi ra sao.

## Sử dụng AI

Codex hỗ trợ đọc rubric, rà soát runner, kiểm chứng số liệu và soạn báo cáo, slide, kịch bản. Playwright ghi clip demo local. Chi tiết về phần giữ, sửa và loại bỏ nằm trong [AI-LOG.md](AI-LOG.md).

## Trạng thái nộp

Sau khi chấm tiêu chí 4, điền tổng trên 100 và dùng số đó trong tên ZIP `23120101-23120105-23120111_<tổng>.zip`. Tên ZIP dùng đúng tổng trong bảng tự chấm.
