# Kiểm định range preflop

- `src/main.rs`: giải preflop bằng GTOpen (`gto-preflop GAME.json OUT.json`), cấu hình ở `games/`.
- `results/*.json.gz`: kết quả đã giải (giải nén trước khi dùng). 6 người, 100bb: không rake (gap 0,008bb) và rake 5% tối đa 3bb (4614 vòng, gap 0,0019bb).
- Ván giải đấu, BB trả ante 1bb (stack tính sau khi đặt ante, không rake, theo chip): `games/6max-<stack>-ante1.json` (không có limp) và
  `games/bvb-<stack>-ante1-limp.json` (SB đấu BB, SB được limp; dùng cho pot SB mở). `export-ante.mjs DIR` ghi `js/ranges-ante.js`.
- `compare.mjs SOLVED.json [SOLVED2.json]`: so với range trong `js/scenarios.js`.
- `ev-check.mjs SCENARIO DIR`: tìm tay call lỗ so với fold, dùng EV sau flop của thư viện (không phụ thuộc bộ giải preflop).

## Kết quả ev-check: range cũ → range có rake (`-rk`)

Phần trăm range call có EV thấp hơn fold quá 2 sai số chuẩn, trên 200–300 flop, sau flop không rake.

| Loại pot | Spot | Cũ → có rake |
|---|---|---|
| 3-bet | BB–BTN | 33,8 → 0 |
| 3-bet | BB–CO | 37,3 → 0 |
| 3-bet | BB–HJ | 40,9 → 0 |
| 3-bet | BB–SB | 45,1 → 0 |
| 3-bet | BB–UTG | 41,4 → 3,0 |
| 3-bet | BTN–CO | 36,9 → 0 |
| 3-bet | BTN–HJ | 36,6 → 1,0 |
| 3-bet | BTN–UTG | 34,5 → 2,5 |
| 3-bet | CO–HJ | 39,6 → 0 |
| 3-bet | CO–UTG | 34,5 → 0 |
| 3-bet | HJ–UTG | 34,5 → 0 |
| 3-bet | SB–BTN | 30,0 → 0 |
| 3-bet | SB–CO | 30,5 → 0 |
| 3-bet | SB–HJ | 42,4 → 0 |
| 3-bet | SB–UTG | 38,4 → 0 |
| 4-bet | BTN–BB | 12,3 → 0 |
| 4-bet | BTN–SB | 0 → 3,1 |
| 4-bet | CO–BB | 15,4 → 0 |
| 4-bet | CO–BTN | 27,9 → 3,1 |
| 4-bet | CO–SB | 9,1 → 1,7 |
| 4-bet | HJ–BB | 29,5 → 3,8 |
| 4-bet | HJ–BTN | 23,3 → 1,8 |
| 4-bet | HJ–CO | 16,4 → 0 |
| 4-bet | HJ–SB | 26,6 → 0 |
| 4-bet | SB–BB | 26,5 → 0 |
| 4-bet | UTG–BB | 45,3 → 0 |
| 4-bet | UTG–BTN | 40,0 → 0,3 |
| 4-bet | UTG–CO | 52,6 → 2,5 |
| 4-bet | UTG–HJ | 53,3 → 3,1 |
| 4-bet | UTG–SB | 45,3 → 1,1 |
| SRP | BTN, CO, HJ, SB, UTG–BB | 0 → 0 |
