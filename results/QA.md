# Đối chiếu benchmark E2

Đã chạy `npm ci`, `npm run check:server` và `npm run measure` từ clone sạch của commit `662076b`. Máy kiểm chứng dùng Node `v26.12.0` trên Linux, cùng máy vật lý với lần đo tham chiếu. Đây là hai lần chạy độc lập trên cùng môi trường.

| Kiểm tra | Kết quả |
| --- | --- |
| Vòng hợp lệ và số request | 5/5 vòng mỗi lần chạy, 4.000 request mỗi vòng, không timeout hay lỗi harness. |
| Raw log tham chiếu | Python đối chiếu 20.000 khóa duy nhất server/runner, status, số lượng theo nhóm và tổng byte. |
| C/C đối chứng | Đã đối chiếu status, content ID và SHA-256 của body cho 1.000 cặp mỗi vòng. |
| Đếm byte socket | Hai phản hồi đã biết dài 95 B (`200`) và 109 B (`402`) được đọc trên một socket. Cả hai kết quả khớp số byte thực gửi. |
| Thống kê | Tính lại p95 nearest-rank trên 500 request có quyền mỗi cấu hình, rồi lấy median và min–max của chênh lệch theo cặp. |
| Tái lập | Tỷ lệ chặn và outbound theo chế độ khớp ở ba chữ số thập phân. Median chênh lệch p95 là 1,901 ms ở bộ tham chiếu và 0,717 ms khi chạy lại. |
| Demo | 1/1 URL `Disallow` được skip và vắng trong access log. Tài liệu qua `llms.txt` trả `200`. Luồng chấp nhận báo giá trả `402 → 200 → 200`, ca từ chối dừng trước POST. |

Khi kiểm tra PR #4 ở commit `6785262`, lượt thử trả `500` cho 500 request chưa trả phí trong C đối chứng, dù runner gắn cờ hợp lệ. Bản sửa chuẩn hóa token vắng và đăng ký fixture warm-up, kiểm tra ghép log, so sánh toàn bộ body và chuyển cách quy đổi MB về 1.000.000 byte. Kết quả (500 lỗi HTTP `500`) của phiên bản đó nằm ngoài hai snapshot hợp lệ.

[Bộ tham chiếu](reference/SUMMARY.md) · [Bộ chạy lại](reproduction/SUMMARY.md) · [Kiểm tra server ban đầu](pre-benchmark/server-recheck.md) · [PR của Tường](https://github.com/AWAD-26-27/ai-crawler-content-policy/pull/4)
