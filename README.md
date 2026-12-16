# PhimGộp (`coca2k7.vercel.app`)

Web app xem phim cá nhân đa nguồn (KKPhim, Phim4K, NguonC, OPhim tùy chỉnh), phát trực tiếp HLS sạch quảng cáo, tự nhớ tập & mốc phút trong trình duyệt (`localStorage`), tải tập `.mp4`, phụ đề rời `.srt/.vtt`, tự phát trailer nền kiểu Netflix và giao diện Giáng sinh có nút bật/tắt.

## Chạy ở máy local

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`. Kiểm tra test & build production:

```bash
npm test
npm run build
npm run start -- -p 3000
```


## Tài khoản đồng bộ & phân quyền Admin (v2.2)

- **Chạy local**: Tài khoản user và lịch sử xem tự lưu tại `.data/phimgop-db.json` (gitignored). Tài khoản đăng ký công khai **luôn chỉ có quyền `user` thường** (không thể đăng ký thành Admin).
- **Tài khoản Admin duy nhất**: Được cấu hình qua biến môi trường (trong `.env.local` ở máy cá nhân hoặc **Settings -> Environment Variables** trên Vercel):
  - `ADMIN_USERNAME`: tên đăng nhập Admin duy nhất (vd: `admin`)
  - `ADMIN_PASSWORD`: mật khẩu Admin (hoặc dùng `ADMIN_PASSWORD_HASH`)
  - `ADMIN_DISPLAY_NAME`: tên hiển thị (vd: `Admin`)
  - `AUTH_SECRET`: chuỗi bí mật ngẫu nhiên (>= 16 ký tự) dùng ký session cookie `HttpOnly`
- **Trên Vercel (`coca2k27.vercel.app`)**:
  1. Vào project trên Vercel -> **Storage** -> **Create Database** -> chọn **Upstash Redis** (gói miễn phí) và bấm **Connect** (Vercel tự gắn `KV_REST_API_URL` / `KV_REST_API_TOKEN` hoặc `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
  2. Thêm 4 biến môi trường ở trên vào **Settings -> Environment Variables** rồi **Redeploy**.
- **Phân quyền**: Chỉ **Admin** mới thấy tên nguồn, trạng thái nguồn và bảng **Quản lý nguồn phim**. Người dùng thường / khách chỉ thấy **Server 1, Server 2...** khi đổi server phát.
