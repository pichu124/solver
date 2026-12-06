# TexasSolver cho thư viện flop

`scripts/build-library-ts.mjs` dùng [TexasSolver](https://github.com/bupticybee/TexasSolver)
(bản console) để giải từng flop, rồi chuyển kết quả sang định dạng thư viện của ứng dụng
(`js/tsimport.js`).

- `setup.sh`: tải TexasSolver (commit cố định), áp `flopdump.patch`, biên dịch `console_solver`.
- `flopdump.patch`: thêm lệnh `dump_flop FILE` — xuất chiến lược trung bình, reach và giá trị
  (EV) của cả hai người chơi ở mọi nút flop, gọn hơn rất nhiều so với `dump_result` (vài trăm KB
  thay vì hàng trăm MB).

TexasSolver và bản vá `flopdump.patch` theo giấy phép **AGPL-3.0** (giấy phép của TexasSolver).
Mã nguồn TexasSolver không nằm trong repo này và không được nhúng vào ứng dụng web; chỉ dữ liệu
lời giải do nó tạo ra được đưa vào thư viện.
