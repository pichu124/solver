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
- **Lưu lời giải**: tự lưu vào thư viện trong trình duyệt sau khi giải xong; bấm Giải đúng spot
  đã lưu sẽ mở ngay thay vì giải lại. Tải về / mở lời giải dưới dạng file `.zip` để chia sẻ.
- **Thư viện flop giải sẵn**: tab riêng, xem ngay chiến lược flop của tình huống phổ biến mà không
  phải giải (giải bằng TexasSolver tới 0,5% pot, spot mới bằng GTOpen tới 0,4% pot); bảng tổng hợp tần suất theo flop, lọc theo kết cấu
  board, **báo cáo theo kết cấu bàn** (lá cao nhất, số chất, đôi, liên kết).
- **Giải nhanh turn/river từ thư viện**: hết lượt flop, chọn lá turn (tô màu theo equity của từng lá)
  là turn + river được giải ngay trong trình duyệt từ range hai bên tại điểm đó (~1–2 giây).
- Duyệt cây lời giải: thanh đường đi theo từng đường, chiến lược theo từng ô/combo (chiều cao ô theo
  trọng số), tần suất từng hành động, **EV** và **equity** từng combo, EV từng hành động; bảng chọn
  52 lá tô màu theo equity/EV/tần suất cược.
- **Phân tích theo nhóm tay bài** (set, top pair, draw thùng…) kèm chiến lược từng nhóm, bấm để lọc
  lưới; **ma trận chất 4×4** cho từng ô.
- **Range preflop**: tab riêng, chọn tình huống bằng cùng bộ nút như thư viện (stack, loại pot, người mở,
  đối thủ) rồi xem quyết định preflop của hai bên trên lưới 13×13, **tô màu theo hành động** (raise /
  3-bet / 4-bet đỏ, call / check xanh lá, limp cam, fold xanh dương, phần chưa có dữ liệu xám), ghép từ
  các tình huống liên quan cùng độ sâu stack, kèm % và số combo từng hành động; chế độ **Tổng quan** vẽ mọi tình huống của một loại pot thành bảng thu
  nhỏ theo hàng người mở × cột đối thủ, bấm một ô để xem chi tiết; một bấm để mở
  thư viện flop của tình huống đó hoặc điền range vào tab Tự giải. Đây là range giả định đầu vào của
  thư viện, không phải kết quả solver preflop.
- **Chế độ luyện tập**: chơi flop với đối thủ theo đúng chiến lược GTO, mỗi quyết định được chấm theo
  EV mất đi so với hành động tốt nhất cho tay đó; thống kê độ chính xác lưu lại trong trình duyệt.

## Chạy thử

Module Worker cần trang được mở qua `http(s)://`, không mở trực tiếp file `index.html`.

```bash
python3 -m http.server 8080
```

Rồi mở <http://localhost:8080>.

Bản web công khai: <https://pichu124.github.io/solver/>. Mỗi lần push lên nhánh `main`, workflow
`.github/workflows/pages.yml` chạy test, xuất trang bằng `node scripts/web-export.mjs --binary` rồi
triển khai lên GitHub Pages.

Chạy test (Node 18+):

```bash
npm test
```

## Thời gian và bộ nhớ

Trên một CPU laptop phổ thông (đơn luồng):

| Spot | Cây cược | Bộ nhớ | Thời gian |
|---|---|---|---|
| River, ~500 combo mỗi bên | 2 size + all-in, 2 raise | < 1 MB | vài giây tới < 0.5% pot |
| Turn, ~500 combo mỗi bên | 2 size + all-in, 2 raise | ~120–160 MB | ~0.3–0.5 giây/vòng; vài trăm vòng cho kết quả tốt |
| Flop pot 3-bet, ~100 combo mỗi bên | 2 size flop, 1 size turn/river | ~400 MB | ~2 giây/vòng, ~50–60 vòng tới 1,5% pot |
| Flop pot đơn, ~500 combo mỗi bên | 1 size + all-in | ~1.7 GB | rất chậm, nên thu hẹp range |

Muốn giải flop: thu hẹp range (ví dụ pot 3-bet), giảm size cược và số lần raise. Ứng dụng báo trước
dung lượng RAM cần và từ chối cây cần trên 2 GB.

## Lưu và mở lời giải

- **Thư viện** (IndexedDB của trình duyệt): bật "Tự lưu sau khi giải xong" (mặc định bật). Mỗi spot
  được nhận diện bằng range, board, pot, stack và cây cược; giải lại đúng spot đó sẽ mở bản đã lưu
  ngay lập tức. Bấm "↻ Giải lại từ đầu" để bỏ qua bản lưu.
- **File `.zip`**: "Tải file .zip" xuất lời giải hiện tại, "Mở file…" mở lại (kèm cả thiết lập spot)
  và thêm vào thư viện. File là zip chuẩn chứa `solution.gtos`:
  `"GTOS"` + phiên bản + header JSON (cấu hình, số vòng, exploitability, EV) + chiến lược trung bình
  của mọi nút, mỗi (hành động, tay bài) 1 byte.
- Lời giải đã mở chỉ để xem (không lưu regret); muốn giải tiếp thì bấm giải lại.
- Dung lượng: spot river vài chục KB; spot turn khoảng 5–8 MB (so với ~120 MB RAM khi giải).

## Thư viện flop giải sẵn

Tab **"Thư viện"** (mở mặc định) mở các flop đã được giải trước cho một tình huống cố định, xem tức thì.

- Bố cục hai cột trên màn hình rộng: bên trái chọn spot và danh sách flop, bên phải là chiến lược; hai
  cột cuộn riêng. Trên điện thoại hai phần xếp chồng, bấm một flop sẽ cuộn tới kết quả.
- **Tra cứu nhanh** (ô trên cùng): chọn stack, loại pot, **vị trí của bạn** và **đối thủ**, nhập board
  3–5 lá (gõ `Ah Kd 9c 5s 2h` hoặc bấm "Chọn lá…" để chọn trên bảng 52 lá) rồi bấm "Tìm lời giải". App
  tìm spot đúng hai vị trí đó, mở flop tương đương trong thư viện và hiện mọi lá, combo theo đúng chất
  bạn nhập (dòng hành động ghi "(bạn)" ở lượt của bạn). Có turn/river thì khi lượt flop kết thúc bằng
  check/call, app tự chia đúng lá turn rồi river đó và giải tiếp trong trình duyệt. Flop chưa có trong
  thư viện thì app báo rõ.
- **Chọn spot** bằng nút: stack (100bb/40bb) → loại pot (SRP, 3-bet, 4-bet, Limp) → người mở → người
  call. Spot có bản nhiều size flop có thêm nút "Chuẩn / Nhiều size". Đổi spot vẫn giữ flop đang xem.
- **Tìm flop**: gõ lá (`AK9`, `T98`) để lọc, hoặc gõ đủ 3 lá (`Ah Kd 9c`) rồi Enter để mở flop đại diện
  tương đương (cùng chiến lược), hiện theo chất bạn gõ. Nút 🎲 mở flop ngẫu nhiên, ↑/↓ sang flop kế.
- **Phím tắt**: ↑/↓ đổi flop, 1–9 chọn hành động, ← hoặc Backspace quay lại một bước.
- **Link chia sẻ**: địa chỉ trang lưu spot, flop và đường đi (`#s=srp-btn-bb-100&f=AsKs9h&p=0`, thêm
  `&b=AhKd9c5s&me=BTN` khi tra cứu nhanh); mở lại link là về đúng chỗ. Spot xem gần nhất được nhớ cho lần sau.
- Tab "Báo cáo tổng hợp" ở cột phải: tần suất trung bình và biểu đồ theo kết cấu bàn của cả spot.

- 22.100 flop gộp theo đối xứng chất còn **1.755 flop đại diện** (`js/flops.js`). Flop được giải theo
  thứ tự ưu tiên: các nhóm kết cấu (số chất, có đôi, lá cao, liên kết) xen kẽ theo tỷ lệ xuất hiện, nên
  N flop đầu tiên luôn là một tập con cân đối. Số liệu trung bình được tính theo trọng số của nhóm.
- Mỗi flop lưu **mọi quyết định trên flop** (chiến lược, EV, equity từng combo, EV từng hành động),
  khoảng 20 KB/flop. Turn/river không lưu: chọn lá turn để giải tiếp ngay trong trình duyệt từ range
  của thư viện (chiến lược flop vẫn là của thư viện).
- Tình huống (`js/scenarios.js`), giải bằng TexasSolver tới exploitability 0,5% pot; spot mới
  (từ 12/2026) giải bằng GTOpen tới 0,4% pot (trường `solver` trong index của từng tình huống):
  - Đủ 1755 flop cho 47 tình huống 100bb, xếp theo vị trí mở (cùng thứ tự trong ứng dụng):
    - **UTG mở**: SRP UTG–HJ (GTOpen), SRP UTG–CO (GTOpen), SRP UTG–BTN, SRP UTG–SB (GTOpen), SRP UTG–BB, 3-bet HJ vs UTG, 3-bet CO vs UTG, 3-bet BTN vs UTG, 3-bet SB vs UTG, 3-bet BB vs UTG, 4-bet UTG vs HJ (GTOpen), 4-bet UTG vs CO (GTOpen), 4-bet UTG vs BTN, 4-bet UTG vs SB (GTOpen), 4-bet UTG vs BB (GTOpen).
    - **HJ mở**: SRP HJ–CO (GTOpen), SRP HJ–BTN, SRP HJ–SB (GTOpen), SRP HJ–BB, 3-bet CO vs HJ, 3-bet BTN vs HJ, 3-bet SB vs HJ, 3-bet BB vs HJ, 4-bet HJ vs CO, 4-bet HJ vs BTN, 4-bet HJ vs SB (GTOpen), 4-bet HJ vs BB (GTOpen).
    - **CO mở**: SRP CO–BTN, SRP CO–SB (GTOpen), SRP CO–BB, 3-bet BTN vs CO, 3-bet SB vs CO, 3-bet BB vs CO, 4-bet CO vs BTN, 4-bet CO vs SB, 4-bet CO vs BB.
    - **BTN mở**: SRP BTN–SB (GTOpen), SRP BTN–BB, 3-bet SB vs BTN, 3-bet BB vs BTN, 4-bet BTN vs SB, 4-bet BTN vs BB.
    - **SB mở**: SRP SB–BB, 3-bet BB vs SB, 4-bet SB vs BB.
    - **BB raise sau khi SB limp**: SB limp, BB raise 4bb, SB call.
    - **Pot limp**: SB limp, BB check.
  - Stack 40bb (không ante, cho giải đấu), đủ 1755 flop: SRP CO–BB, SRP BTN–BB, SRP SB–BB, SRP UTG–BB, 3-bet SB vs BTN, 3-bet BB vs BTN.
  - Giải đấu có ante 1bb (BB trả), chip EV, không rake, không ICM (GTOpen, id có đuôi `a`): stack 20bb có SRP BTN–BB, SRP CO–BB,
    SRP UTG–BB; stack 40bb có SRP CO–BB, SRP UTG–BB, SRP SB–BB, 3-bet SB vs BTN, 3-bet BB vs BTN, đều đủ 1755 flop; các spot 40bb và 60bb khác đang giải dần. Range lấy từ lời giải preflop 6 người (`js/ranges-ante.js`,
    cách giải ở `tools/preflop/`). Cây cược có thêm all-in ở mọi street và raise all-in ở turn, river. Kiểm EV trên 200 flop:
    1–2% range call 20bb lỗ rõ so với fold (quá 2 sai số chuẩn), tối đa khoảng 0,3bb; 5 spot 40bb: 0%.
  - Stack 25bb (mở min-raise 2bb): SRP BTN–BB, đủ 1755 flop.
  - Stack 200bb (overbet turn/river): 3-bet BB vs BTN, 3-bet SB vs BTN, SRP CO–BB, SRP BTN–BB
    và SRP SB–BB, đủ 1755 flop.
  - Bản nhiều size flop: 3-bet BB vs BTN (25/50/75% + all-in, đủ 1755 flop);
    SRP BTN–BB và SRP CO–BB (25/50/75/125% pot, đủ 1755 flop); 3-bet SB vs BTN (25/50/75% + all-in, đủ 1755 flop, GTOpen);
    SRP SB–BB (25/50/75/125% pot, đủ 1755 flop, GTOpen); SRP CO–BTN (25/50/75/125% pot, đủ 1755 flop, GTOpen);
    SRP HJ–BB và SRP UTG–BB (25/50/75/125% pot, đủ 1755 flop, GTOpen); 3-bet BB vs CO (25/50/75% + all-in, đủ 1755 flop, GTOpen).
  - Bản 2 lần raise mỗi street (bet, raise, re-raise; mỗi lần raise 50% pot, pot 3-bet có thêm all-in), giải bằng GTOpen
    (cả 5 spot đủ 1755 flop): SRP BTN–BB, SRP CO–BB, SRP SB–BB, 3-bet BB vs BTN, 3-bet SB vs BTN (id thêm `-r2`). Ô chọn spot có
    hàng "Phiên bản": Chuẩn / Nhiều size flop / 2 lần raise.
  - Pot squeeze và cold 4-bet 100bb (GTOpen, 3 người trước flop, 2 người sau flop): squeeze BB vs CO, SB vs CO
    (CO mở, BTN call, squeeze 13bb), BB vs BTN (BTN mở, SB call), BTN vs HJ (HJ mở, CO call, squeeze 11bb);
    cold 4-bet SB vs BTN (CO mở, BTN 3-bet 8bb, SB 4-bet 22bb), BTN vs CO (HJ mở, CO 3-bet 8bb, BTN 4-bet 20bb).
    Cả 6 spot đủ 1755 flop.
  - Bản "Range có rake" 100bb (GTOpen, id thêm `-rk`, đủ 1755 flop): 35 spot gồm 15 pot 3-bet, 15 pot 4-bet và 5 SRP
    có BB call. Range lấy từ lời giải preflop 6 người, rake 5% tối đa 3bb (`js/ranges-rk.js`, cách giải ở `tools/preflop/`);
    phần sau flop giải không rake. Kiểm EV trên 200 flop: phần range call lỗ rõ so với fold (quá 2 sai số chuẩn) ở pot 3-bet
    giảm từ 30–45% xuống 0–3%, pot 4-bet từ 0–53% xuống 0–4%; SRP cả range cũ và mới đều 0%.
  - Kiểm định GTOpen trên 7 flop (so với lời giải tham chiếu GTOpen 0,1%): ở 0,5% pot, chiến lược theo tay
    lệch trung bình 3,7–7,9% và EV lệch 0,05–0,2 BB (flop 3-bet KsTh4d: 2,0 BB), ngang hoặc gần hơn
    thư viện TexasSolver (5,0–8,2%; 0,13–0,29 BB, KsTh4d 3,0 BB). GTOpen xuất chiến lược trung bình đúng nghĩa nên đôi khi trộn nhiều
    hơn TexasSolver ở cùng mức exploitability.
- Toàn bộ thư viện nằm ở dataset Hugging Face
  [`pichu124/solver-library`](https://huggingface.co/datasets/pichu124/solver-library) (mỗi flop một file
  `<id>/flops/CODE.zbin` dạng nén, khôi phục đúng từng byte file `.bin` của solver; `<id>/index.json`;
  manifest `index.json`). Ứng dụng đọc thẳng từ đó; repo GitHub và site Pages chỉ chứa mã.
  Mở ứng dụng với `?lib=library/` để dùng một thư viện tự giải đặt cạnh ứng dụng.
- `scripts/hf-library.mjs` (xuất / thêm flop / kiểm tra từng byte) và `scripts/hf_library.py` (tải lên,
  tải về) làm việc với dataset; workflow *Library on Hugging Face* chạy chúng trên GitHub Actions
  (cần secret `HF_TOKEN`, token ghi của Hugging Face).

### Giải thư viện bằng TexasSolver (khuyên dùng)

```bash
bash tools/texassolver/setup.sh   # tải TexasSolver, vá thêm lệnh xuất dữ liệu, build
node scripts/build-library-ts.mjs --scenario srp-btn-bb-100 --procs 2 --threads 2 --accuracy 0.5
node scripts/merge-library.mjs --scenario srp-btn-bb-100
```

- `tools/texassolver/flopdump.patch` thêm vào TexasSolver (AGPL) lệnh `dump_flop` (xuất chiến lược,
  EV, equity mọi nút flop) và `set_raise_limit`; `js/tsimport.js` đổi dữ liệu đó sang định dạng thư
  viện và kiểm tra cây cược (từng hành động, từng mức cược) khớp với cây của ứng dụng.
- Cùng các tuỳ chọn `--count`, `--from`, `--shard`, `--time-limit`, `--no-index` như bên dưới;
  `--procs` × `--threads` = số tiến trình × số luồng mỗi tiến trình.
- Tham khảo (4 nhân): pot 3-bet / 4-bet ~1 phút/flop; pot đơn ~8 phút/flop, ~3 GB RAM mỗi tiến trình.

### Giải thư viện trên GitHub Actions

Workflow `.github/workflows/solve-library.yml` (chạy tay: Actions → *Solve library* → *Run workflow*)
giải một tình huống đã khai báo trong `js/scenarios.js`, không cần máy riêng:

- Build solver một lần (có cache; `solver` = `texassolver` hoặc `gtopen`), chia 1755 flop cho `shards`
  job song song (mỗi job `procs` tiến trình × `threads` luồng trên máy 4 nhân), mỗi job dừng nhận flop
  mới sau `time_limit` phút.
- Mỗi job giải xong thêm ngay các flop mới vào dataset Hugging Face (`scripts/hf_library.py add`: một
  commit gồm file flop, `index.json` của tình huống và manifest; tự thử lại nếu job khác commit trước).
  Ứng dụng thấy flop mới ngay, không cần deploy lại.
- Chạy lại cùng tình huống chỉ giải những flop chưa có trong dataset.

```bash
gh workflow run solve-library.yml -f scenario=4bet-co-btn-100 -f solver=gtopen
```

### Tạo hoặc mở rộng thư viện bằng solver JS

```bash
node scripts/build-library.mjs --scenario 3bet-bb-btn-100 --count 300 --workers 8
```

- `--count N`: giải N flop đầu tiên theo thứ tự ưu tiên; flop đã có được bỏ qua, nên chạy lại với số
  lớn hơn để mở rộng (dừng giữa chừng không mất gì). `--count 1755` = toàn bộ.
- `--workers W`: số luồng (mỗi luồng ~400–500 MB RAM với tình huống 3-bet).
- `--target`, `--max-iter`: độ chính xác (% pot) và số vòng tối đa mỗi flop.

Chia việc cho nhiều máy (mỗi máy một nhánh git riêng), rồi gộp lại:

```bash
node scripts/build-library.mjs --from 120 --shard 2/6 --time-limit 45 --no-index
node scripts/merge-library.mjs
```

- `--shard k/N`: chỉ giải các flop thứ k, k+N, k+2N… tính từ vị trí `--from`.
- `--time-limit M`: ngừng nhận flop mới sau M phút (để commit theo đợt); chạy lại sẽ làm tiếp.
- `--no-index`: không ghi `index.json`; mỗi flop vẫn có file kèm `flops/CODE.json`, và
  `merge-library.mjs` gom tất cả vào `index.json`.

`node scripts/web-export.mjs` chép ứng dụng (và thư viện trong `library/`, nếu có) vào `dist/`. Mỗi flop được lưu ở dạng nén
(sắp lại các trường rồi deflate, còn khoảng 40% kích thước `.bin`):
- `--binary`: mỗi flop một file `flops/CODE.zbin` — cho host phục vụ mọi loại file (GitHub Pages).
- mặc định: gom flop thành file văn bản `flops/zpack-NNN.txt` (mỗi dòng `CODE base64`, theo thứ tự giải,
  khoảng 1,5 MB/file) — cho host chỉ phục vụ văn bản.

Ứng dụng đọc được mọi dạng (`.bin`, `.zbin`, `.b64.txt`, pack).
- Thời gian tham khảo: ~2 phút/flop/luồng trên CPU 2,3 GHz. Toàn bộ 1.755 flop với 8 luồng mất khoảng
  7–8 giờ.
- Thêm tình huống mới: khai báo trong `js/scenarios.js` rồi chạy script với `--scenario` tương ứng.
  Range rộng (pot đơn BTN vs BB) tốn hơn khoảng 20–30 lần, nên cần máy mạnh hoặc cây cược đơn giản.

## Pot 3 người (thử nghiệm)

Trang `multiway.html` (nút **Pot 3 người** trên thanh tab) xem thư viện flop của pot 3 người: BTN mở 2.5bb,
SB call, BB call, 100bb (`mw-btn-sb-bb-100` trong `js/scenarios3.js`). Sau flop SB đi trước, rồi BB, BTN
đi sau cùng. Đủ 1755 flop, mỗi flop giải tới exploitability ≤ 0,5% pot
(400 flop đầu: 0,34–0,50%, trung vị 0,43%). Spot thứ hai CO mở, BTN call,
BB call (`mw-co-btn-bb-100`; sau flop BB, CO, BTN) đủ 1755 flop, chọn ở ô tình huống
đầu trang. HJ mở, BTN call, BB call (`mw-hj-btn-bb-100`) và UTG mở, BTN call, BB call
(`mw-utg-btn-bb-100`) cũng đủ 1755 flop, cùng cây cược với CO–BTN–BB (khoảng 7 phút/flop).

- **Xem**: đường đi trong cây với cả ba người, nút hành động kèm tần suất, lưới 13×13 của người hành động
  hoặc của SB / BB / BTN (tô theo chiến lược hoặc EV), bảng theo nhóm tay bài, rê chuột để xem từng combo.
  Thư viện chỉ lưu chiến lược flop; hết flop trang hiện range ba người khi vào turn.
- **Solver** (`js/solver3.js`): Discounted CFR cho 3 người. Giá trị ở nút kết thúc của một tay cộng trên
  các *cặp* tay của hai đối thủ; trùng lá giữa ba tay được tính bằng tổng theo từng lá (bao hàm–loại trừ,
  bỏ một số hạng bậc hai rất nhỏ, sai số ~0,04%), nên mỗi nút kết thúc tốn cỡ n thay vì n³.
- **Chia mẫu turn/river**: cây đầy đủ của 3 người cần ~26 GB. Mỗi nút chia bài chỉ chia 12 lá turn rồi
  8 lá river cho mỗi turn (96 runout thay vì 2.352), trải đều theo hạng và chất, nhân hệ số N/K để trung
  bình không lệch. Cây còn ~185 nghìn nút hành động, ~1,1 GB.
- **Đa luồng** (`js/solver3par.js`, Node): các nhánh của những lá turn khác nhau không chung nút quyết định
  nào, nên mỗi luồng giải một phần các lá turn trên bảng regret dùng chung (SharedArrayBuffer); luồng chính
  ghép giá trị và cập nhật phần flop. 4 luồng nhanh hơn ~3 lần; một flop tới 0,5% pot mất ~9 phút.
- **File** (`js/mwformat.js`): chỉ các nút flop; bỏ các tay không còn tới nút; tần suất bước 1%, EV bước
  0,05bb; nén deflate. ~32 KB/flop.
- **Giới hạn**: với 3 người không có đảm bảo cân bằng Nash; exploitability là mức trung bình một người có
  thể khai thác thêm bằng best response.
- **Giải thêm flop**: `node scripts/build-library3.mjs --count 400 [--shard k/N]` rồi
  `node scripts/merge-library3.mjs`; trên GitHub Actions dùng workflow *Solve multiway library*.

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
| `js/worker.js` | Web Worker chạy solver, xuất/nhập lời giải |
| `js/storage.js` | Định dạng file lời giải, zip, nhận diện spot |
| `js/library.js` | Thư viện lời giải trong IndexedDB |
| `js/flops.js` | 1.755 flop đại diện, kết cấu, thứ tự ưu tiên |
| `js/scenarios.js` | Tình huống của thư viện giải sẵn |
| `js/libformat.js`, `js/libbuild.js` | Định dạng file thư viện, trích xuất từ solver |
| `js/tsimport.js`, `tools/texassolver/` | Cấu hình, vá và nhập kết quả TexasSolver |
| `js/handclass.js` | Phân loại tay bài theo board (set, top pair, draw…) |
| `js/equity.js`, `js/eqworker.js` | Equity range vs range theo từng lá tiếp theo |
| `js/trainer.js` | Chế độ luyện tập |
| `js/preflop.js`, `js/spotpicker.js` | Tab range preflop; bộ chọn tình huống dùng chung với thư viện |
| `js/preflopnodes.js` | Dựng lại quyết định preflop (raise / call / fold) của từng người từ range các tình huống |
| `scripts/build-library.mjs`, `scripts/build-library-ts.mjs` | Tạo thư viện bằng solver JS / TexasSolver |
| `scripts/merge-library.mjs`, `scripts/web-export.mjs` | Gộp các phần thư viện, xuất bản web tĩnh |
| `scripts/hf-library.mjs`, `scripts/hf_library.py`, `js/libpath.js` | Thư viện trên Hugging Face |
| `tools/gtopen/` | `gto-dump`: giải một flop bằng GTOpen, xuất dữ liệu cho `js/tsimport.js` |
| `js/tree3.js`, `js/solver3.js`, `js/solver3par.js` | Cây cược, solver và bản đa luồng cho pot 3 người |
| `js/scenarios3.js`, `js/mwformat.js`, `js/mwbuild.js` | Tình huống, định dạng file, trích xuất thư viện pot 3 người |
| `scripts/build-library3.mjs`, `scripts/merge-library3.mjs` | Giải và gộp thư viện pot 3 người |
| `js/mw.js`, `multiway.html` | Giao diện xem pot 3 người |
| `js/app.js`, `index.html`, `css/style.css` | Giao diện |
| `test/` | Test bộ đánh giá bài, range, hội tụ về cân bằng lý thuyết, lưu/mở lời giải, thư viện |

## Hướng phát triển

- Đối xứng chất (suit isomorphism) để giảm cây ở board đồng chất / hai chất.
- Nén bộ nhớ (16-bit) và WebAssembly SIMD / đa luồng để giải flop nhanh hơn.
- Thêm tình huống cho thư viện giải sẵn (các vị trí khác, nhiều size cược hơn, stack khác 100bb).

## Dự án tương tự trên GitHub

- [bupticybee/TexasSolver](https://github.com/bupticybee/TexasSolver) (C++)
- [MatthewPDingle/GTOpen](https://github.com/MatthewPDingle/GTOpen) (Rust, Apache 2.0)
- [b-inary/postflop-solver](https://github.com/b-inary/postflop-solver), [wasm-postflop](https://github.com/b-inary/wasm-postflop), [desktop-postflop](https://github.com/b-inary/desktop-postflop) (Rust, đã ngừng phát triển)
- [ericgjackson/slumbot2019](https://github.com/ericgjackson/slumbot2019) (C++)

## Giấy phép

MIT
