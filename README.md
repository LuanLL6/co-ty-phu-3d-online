# Cờ Tỷ Phú Việt Nam 3D Online

Game **Cờ Tỷ Phú Việt Nam 3D (WebGL2 PBR · Three.js)** hỗ trợ chơi online realtime qua WebSocket với **2 chế độ**:
- **🎲 Kinh Điển (40 ô · 2–4 người):** Đầy đủ luật mua đất, đấu giá trực tiếp, xây nhà/khách sạn 3D, thế chấp, giao dịch, Cơ Hội / Khí Vận.
- **🧠 Đấu Trí 1v1 (20 ô · 6×6 viền ngoài):** 4 cơ chế tâm lý & phản xạ — Bài số `1–6` lật đồng thời, Nhà Thật / Nhà Bẫy (chống soi packet), Thuế Bắt Bài Mù 5s, và Skill Check 2 giây.

## Deploy 24/7 miễn phí (1-Click)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/LuanLL6/co-ty-phu-3d-online)

Hoặc deploy bằng Docker / Railway từ file `Dockerfile` và `render.yaml` có sẵn (cổng mặc định `process.env.PORT || 3456`, healthcheck `/api/health`).

## Chạy nhanh trên máy cá nhân

```powershell
npm install
npm test
npm start
```

Mở `http://localhost:3456`. Để mở link công khai chơi ngay với bạn bè qua Cloudflare Tunnel:

```powershell
.\start-online.ps1
```
