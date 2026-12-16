# PhimGộp Segment Proxy — Cloudflare Worker (0 MB Vercel)

Worker miễn phí giúp gánh toàn bộ phân đoạn video (`.ts` / key / Phim4K header PNG giả) cho những nguồn chặn CORS, giúp **Vercel `Fast Origin Transfer` = 0 MB** ngay cả khi xem Phim4K 1080p BluRay HLS.

## Cách 1: Copy-paste trên trình duyệt (30 giây, không cần cài CLI)
1. Vào [dash.cloudflare.com](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Create Worker**.
2. Đặt tên bất kỳ (ví dụ `phimgop-segment-proxy`) → bấm **Deploy**.
3. Bấm **Edit code**, xóa toàn bộ code mẫu, dán nội dung file [`src/index.js`](./src/index.js) vào → bấm **Deploy** lại.
4. Copy URL dạng `https://phimgop-segment-proxy.<ten-cua-ban>.workers.dev`.

## Cách 2: Deploy bằng Wrangler CLI
```bash
cd cloudflare-worker
npx wrangler deploy
```

## Kích hoạt trong PhimGộp
1. Đăng nhập tài khoản **Admin** trên PhimGộp.
2. Mở **Quản lý & Cài đặt Admin** → tab **Cài đặt trang chủ**.
3. Dán URL Worker vừa deploy vào ô **Cloudflare Worker Proxy** → bấm **Lưu Worker**.
4. *(Tùy chọn)* Cũng có thể đặt biến môi trường `NEXT_PUBLIC_SEGMENT_PROXY_URL` trên Vercel Dashboard nếu muốn cấu hình cố định qua env.
