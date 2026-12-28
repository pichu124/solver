# Kiểm định range preflop

- `src/main.rs`: giải preflop bằng GTOpen (`gto-preflop GAME.json OUT.json`), cấu hình ở `games/`.
- `results/*.json.gz`: kết quả đã giải (giải nén trước khi dùng). 6 người, 100bb: không rake (gap 0,008bb) và rake 5% tối đa 3bb (4614 vòng, gap 0,0019bb).
- `compare.mjs SOLVED.json [SOLVED2.json]`: so với range trong `js/scenarios.js`.
- `ev-check.mjs SCENARIO DIR`: tìm tay call lỗ so với fold, dùng EV sau flop của thư viện (không phụ thuộc bộ giải preflop).
