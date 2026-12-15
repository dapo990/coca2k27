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

## Đưa lên `https://coca2k7.vercel.app` (Git + Vercel)

### Cách 1: Qua GitHub + Vercel Dashboard (khuyên dùng)

1. Tạo một repository mới trên GitHub (ví dụ `coca2k7`).
2. Đẩy mã nguồn từ thư mục dự án lên GitHub:
   ```bash
   git add .
   git commit -m "feat: phimgop v1.6 christmas edition"
   git branch -M main
   git remote add origin https://github.com/<TEN-GITHUB-CUA-BAN>/coca2k7.git
   git push -u origin main
   ```
3. Vào [vercel.com/new](https://vercel.com/new), chọn **Import Git Repository** -> chọn repo `coca2k7`.
4. Đặt **Project Name** là `coca2k7` (Framework tự nhận là **Next.js**), rồi bấm **Deploy**.
   Sau khi deploy xong, web sẽ chạy tại `https://coca2k7.vercel.app`.

### Cách 2: Deploy trực tiếp bằng Vercel CLI (không cần qua GitHub)

```bash
npx vercel login
npx vercel link --yes -p coca2k7
npx vercel --prod
```
