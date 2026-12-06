# GTO Solver – poker postflop solver chạy trên trình duyệt

Phần mềm tính chiến lược cân bằng (GTO) cho **Texas Hold'em không giới hạn, heads-up, postflop**.
Viết bằng JavaScript thuần, không cần cài đặt, không cần server tính toán: mọi phép tính chạy
trong một Web Worker ngay trên máy bạn.

## Tính năng

- Giải spot **river, turn** (và flop với cây cược đơn giản) giữa OOP và IP.
- Thuật toán **Discounted CFR** (Brown & Sandholm 2019), dạng vector theo từng tay bài, tính đúng
  hiệu ứng chặn bài (card removal) ở showdown và fold.
- Đo **exploitability** (độ khai thác được, % pot) bằng best response; tự dừng khi đạt mục tiêu.
- Nhập range theo ký hiệu chuẩn: `QQ+, AKs, A5s-A2s, KTo+, AhKh, 76s:0.5` hoặc tô trên lưới 13×13.
- Tuỳ chỉnh size cược từng đường cho từng người: `% pot`, raise dạng `% pot` hoặc `2.5x`, `a` = all-in,
  ngưỡng tự all-in, số lần raise tối đa.
- Duyệt cây lời giải: chiến lược theo từng ô/combo, tần suất từng hành động, **EV** và **equity**
  từng combo, EV từng hành động, chọn lá turn/river.

## Chạy thử

Module Worker cần trang được mở qua `http(s)://`, không mở trực tiếp file `index.html`.

```bash
python3 -m http.server 8080
```

Rồi mở <http://localhost:8080>. Cũng có thể đưa thư mục này lên GitHub Pages.

Chạy test (Node 18+):

```bash
npm test
```

## Thời gian và bộ nhớ

Trên một CPU laptop phổ thông (đơn luồng):

| Spot | Cây cược | Bộ nhớ | Thời gian |
|---|---|---|---|
| River, ~500 combo mỗi bên | 2 size + all-in, 2 raise | < 1 MB | vài giây tới < 0.5% pot |
| Turn, ~500 combo mỗi bên | 2 size + all-in, 2 raise | ~120–160 MB | ~0.5–1 giây/vòng; vài trăm vòng cho kết quả tốt |
| Flop, ~500 combo mỗi bên | 1 size + all-in | ~1.7 GB | quá chậm, nên thu hẹp range |

Muốn giải flop: thu hẹp range (ví dụ pot 3-bet), giảm size cược và số lần raise. Ứng dụng báo trước
dung lượng RAM cần và từ chối cây cần trên 2 GB.

## Quy ước

- Player 0 = **OOP** (hành động trước mỗi đường), player 1 = **IP**.
- Pot ban đầu là tiền chết; EV hiển thị là phần pot hiện tại kỳ vọng thu về (EV OOP + EV IP = pot).
- Size `%` của raise: raise thêm X% của pot sau khi call. `2.5x`: raise tới 2.5 lần mức cược đối thủ.
- Range mẫu chỉ mang tính minh hoạ, không phải bảng preflop chính xác.

## Cấu trúc mã

| File | Nội dung |
|---|---|
| `js/cards.js` | Lá bài, combo, bộ đánh giá bài 5–7 lá |
| `js/range.js` | Đọc/ghi range, range mẫu |
| `js/tree.js` | Dựng cây cược |
| `js/solver.js` | DCFR, best response, EV, equity, truy vấn nút |
| `js/worker.js` | Web Worker chạy solver |
| `js/app.js`, `index.html`, `css/style.css` | Giao diện |
| `test/` | Test bộ đánh giá bài, range, và hội tụ về cân bằng lý thuyết |

## Hướng phát triển

- Đối xứng chất (suit isomorphism) để giảm cây ở board đồng chất / hai chất.
- Nén bộ nhớ (16-bit) và WebAssembly SIMD / đa luồng để giải flop nhanh hơn.
- Lưu/khôi phục lời giải, so sánh nhiều size cược.

## Dự án tương tự trên GitHub

- [bupticybee/TexasSolver](https://github.com/bupticybee/TexasSolver) (C++)
- [b-inary/postflop-solver](https://github.com/b-inary/postflop-solver), [wasm-postflop](https://github.com/b-inary/wasm-postflop), [desktop-postflop](https://github.com/b-inary/desktop-postflop) (Rust, đã ngừng phát triển)
- [ericgjackson/slumbot2019](https://github.com/ericgjackson/slumbot2019) (C++)

## Giấy phép

MIT
