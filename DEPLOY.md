# Production deployment

**URL:** https://workforce-management-gules.vercel.app

## Thành phần

| Thành phần | Dịch vụ |
|---|---|
| Web / API | Vercel — project `workforce-management` (`shins-projects-fb2bae44`) |
| Database | Neon PostgreSQL Free — resource `neon-singapore`, region `ap-southeast-1` (Singapore) |
| Domain | Alias Vercel `workforce-management-gules.vercel.app` |
| Push | Web Push VAPID, HTTPS bắt buộc |

Database đã được `prisma db push`, tạo partial unique index và seed dữ liệu demo. Dữ liệu **không** tự reset khi deploy.

## Deploy bản mới

```bash
cd E:\Milwaukee\workforce-management
npx tsc --noEmit
vercel --prod --yes --scope shins-projects-fb2bae44
```

Project đã link sẵn. `vercel.json` ép framework Next.js và đặt Functions ở region **Singapore (`sin1`)**. Database production dùng Neon resource `neon-singapore` ở **Singapore (`ap-southeast-1`)**; dữ liệu đã migrate từ resource cũ `neon-fulvous-window` (`us-east-1`). Resource cũ đã disconnect khỏi Vercel nhưng vẫn giữ lại để backup/rollback.

Nếu đổi schema Prisma, phải push schema lên Neon **trước** khi deploy:

```powershell
$local=@{}; Get-Content .env.local | ForEach-Object { if ($_ -match '^([^=#]+)=(.*)$') { $local[$matches[1]]=$matches[2].Trim('"') } }
$env:DATABASE_URL=$local['DATABASE_URL_UNPOOLED']
npx prisma db push
npm run db:indexes
```

Luôn dùng URL **unpooled** cho `db push`/seed; runtime Vercel dùng URL pooled `DATABASE_URL`.

## Biến môi trường production

Đã đặt trên Vercel Production:

- `DATABASE_URL` — Neon pooled, do integration tạo
- `DATABASE_URL_UNPOOLED` — Neon direct
- `AUTH_SECRET` — secret
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

Không commit `.env`, `.env.local` hoặc file credentials. `.vercelignore` đã chặn các file này.

## Tài khoản production

- Admin: email/username riêng; mật khẩu lưu trong file credentials nội bộ (không commit).
- Leader: username `leader.<line-code>`, email tương ứng `@linecontrol.vn`, mật khẩu mặc định theo seed; bắt buộc đổi lần đầu.
- Tất cả Leader bị bắt đổi mật khẩu ở lần đăng nhập đầu; Admin không bị bắt.
- File đầy đủ: `DEPLOY_CREDENTIALS.local.txt` (đã ignore, không deploy).

Không gửi file credentials qua kênh công khai; nên đổi mật khẩu admin sau khi bàn giao.

## Custom domain

1. Vercel Dashboard → project `workforce-management` → **Domains**.
2. Thêm domain, ví dụ `attendance.congty.vn`.
3. Tạo bản ghi DNS theo hướng dẫn Vercel; chờ HTTPS tự cấp.
4. Vào `/qr` in lại QR; QR tự dùng domain mới.

## Vận hành / giới hạn

- Admin Console ở `/dashboard` (chỉ role Admin): biểu đồ toàn bộ line, quick actions tài khoản/ca/line/báo cáo.
- Giờ công bố OT ca ngày/đêm sửa tại `/admin/shift`; mặc định `10:00` / `05:00`, lưu trong `system_settings`.
- **Vercel Hobby** chỉ dành cho mục đích cá nhân/phi thương mại. Dùng cho nhà máy thương mại nên nâng **Vercel Pro**.
- **Neon Free** có giới hạn dung lượng/connection và có thể ngủ khi ít truy cập; production thật nên dùng plan trả phí + backup.
- Vercel Deploy Protection đã tắt để người ngoài vào được. Preview deployment cũng có thể truy cập nếu biết URL; không đưa dữ liệu thật vào preview.
- Rate limit đăng nhập hiện lưu in-memory theo instance serverless; production nên dùng rate limit phân tán (Upstash/Cloudflare).
- Cổng nhân viên chỉ cần mã nhân viên. Với dữ liệu thật, nên bổ sung PIN/OTP trước khi mở rộng.
- Nhân lực hỗ trợ khóa theo ngày hiện tại; ngày khác chỉ xem lịch sử. Sau khi deploy bản có xoá 2 bước, chạy `node --env-file=.env.local scripts/sync-inactive-attendance.mjs` (hoặc với `DATABASE_URL_UNPOOLED`) để gỡ record điểm danh/pool của nhân viên **Đã nghỉ** cũ.
- DB production và Functions đều ở Singapore (`ap-southeast-1` / `sin1`), nên độ trễ từ Việt Nam thấp. Nếu tạo Neon project mới, chọn region Singapore (`ap-southeast-1`); backup/migrate dữ liệu trước khi đổi `DATABASE_URL`.
- Web Push chỉ hoạt động trên HTTPS và sau khi người dùng bấm **Bật thông báo đẩy**.

## Kiểm tra nhanh

```bash
node scripts/live-check.mjs
```

Cần biến `LIVE_ADMIN_PASSWORD` (đọc từ file credentials). Test sẽ kiểm tra login, DB dashboard, cookie Secure/HttpOnly, QR, service worker và cổng nhân viên.
