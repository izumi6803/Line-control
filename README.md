# Line Control — Workforce Management & Line Attendance

> **Production:** https://workforce-management-gules.vercel.app  
> Hướng dẫn deploy/vận hành: [DEPLOY.md](DEPLOY.md). Production dùng tài khoản admin riêng; Leader bị bắt đổi mật khẩu ở lần đăng nhập đầu.

Ứng dụng nội bộ cho nhà máy: điểm danh theo production line, nhìn nhân lực toàn bộ line, điều phối mượn/trả người, quản lý skill–trạm, OT theo line và báo cáo Excel. Kèm **cổng công khai cho nhân viên** (`/employee`, không đăng nhập) để tra cứu OT, giờ chấm công và đăng ký làm thêm.

> Phạm vi MVP. Ứng dụng **không** thay thế máy chấm công/PDA và **không** tính lương. Dữ liệu chấm công trong bản demo là dữ liệu seed, chưa đồng bộ thiết bị ngoài.

---

## 1. Tính năng

| Module | Đã có |
| --- | --- |
| Xác thực & phân quyền | Session JWT httpOnly (8 giờ, issuer/audience/role), bcrypt, RBAC `ADMIN` / `LEADER`, kiểm tra quyền ở server |
| Phân luồng | Middleware chặn toàn bộ trang/API riêng tư trước khi render; trang admin có layout `requireAdmin`; Leader bị đẩy khỏi `/admin`; API trả 401/403 JSON, không redirect |
| Nhân viên | Dữ liệu mẫu 6 line (đã ẩn danh tên/mã); tìm kiếm, lọc line/trạng thái, tạo/sửa, ngừng hoạt động (soft), mã unique |
| Xoá nhân sự 2 bước | Có lịch sử: xoá lần 1 chuyển **Đã nghỉ**, gỡ khỏi điểm danh và danh sách hỗ trợ; xoá lần 2 xoá vĩnh viễn khỏi line. Chưa có lịch sử thì xoá ngay |
| Skill & trạm | Danh mục 7 skill lấy từ `Skills.xlsx`; Leader bấm nút Skill để mở **dropdown nhỏ tại chỗ** và chọn **một skill**; cột **Trạm** là ô nhập tự do, lưu khi rời ô |
| Điểm danh | Phiên theo line + ngày, tự sinh danh sách, tự lưu nháp, chốt/mở lại có audit; hiển thị giờ vào–ra và badge OT của line |
| Định biên linh hoạt | Leader sửa định biên phiên (kể cả đã chốt) và định biên chuẩn của line; nếu số dư giảm, danh sách hỗ trợ tự trả bớt người về line |
| Nhân lực hỗ trợ | Bám điểm danh hiện tại (kể cả nháp): line dư đưa người vào `/support`, có thể phân bổ ngay; Leader phân bổ chuyển/trả lại bất cứ lúc nào trong ca; hết ca tự về line gốc; `/pool` chuyển sang `/support` |
| Workforce Dashboard | Định biên, có mặt, vắng/nghỉ, đi/nhận hỗ trợ, trạng thái Thiếu/Đủ/Dư, line chưa chốt |
| Điều phối | Mượn **trong một ngày** theo số lượng hoặc chọn người; Leader chỉ thấy request gửi đến/gửi đi của line mình, chỉ trong hôm nay; hết ca 14:00 tự trả về line gốc; chặn trùng điều chuyển, lưu lịch sử |
| Thông báo điều phối | Request mới hiện banner nổi bật + toast theo thời gian thực (polling 5 giây) cho Leader line nhận; Web Push nếu đã bật thông báo |
| OT theo line | Leader đặt **Không OT / 2 giờ / 4 giờ** + giờ bắt đầu; mọi nhân viên line thấy cùng lịch; nhân viên có mặt được tự tạo OT |
| Sửa OT | Leader sửa giờ cho trường hợp về sớm; bản ghi tự động chuyển sang `MANUAL` và không bị đồng bộ đè |
| Ca ngày / ca đêm | Admin chuyển toàn hệ thống: ca ngày `06:00–14:00`, ca đêm `22:00–06:00 (+1)`; giờ công bố OT cấu hình được (mặc định `10:00` / `05:00`); OT ca ngày từ `14:00`, ca đêm 2h từ `20:00` / 4h từ `18:00` |
| Admin Console | Dashboard riêng cho Admin: KPI toàn nhà máy, biểu đồ định biên và trạng thái điểm danh **tất cả line**, bảng tình hình từng line, quick actions quản trị |
| Giờ công bố OT | Admin đặt mốc công bố cho ca ngày và ca đêm tại `/admin/shift`; áp dụng ngay cho cổng nhân viên, đăng ký OT và dashboard |
| Cổng nhân viên | **Một trang duy nhất** `/employee`: nhập **chỉ mã nhân viên**, xem OT line, OT cá nhân, giờ vào/ra và lịch sử chấm công; form đăng ký OT nằm trong **modal**, không có link vào dashboard/admin |
| Đăng ký OT liên line | Line không có OT mở đăng ký; main chỉ hiện **tên line + tổng số người**. Line nhận mở modal chọn **từng nhân viên**, xem **skill/trạm**, gửi yêu cầu; Leader line gốc duyệt/từ chối, chỉ khi duyệt mới tạo OT |
| Báo cáo | Điểm danh theo ngày/khoảng, OT chi tiết, OT tổng hợp — `.xlsx` có định dạng |
| Mobile | Bottom navigation 5 mục, bảng nhân viên chuyển thành card, **Nhân lực hỗ trợ dạng card với đủ nút Thu hồi/Chuyển/Trả về**, PWA manifest/theme-color, nút cao 44px; cổng nhân viên mobile-first |
| QR tại line | Trang `/qr` tạo QR trỏ thẳng `/employee`, in được để dán tại line |
| PWA / offline | 2 manifest (Leader/Admin và Employee), icon PNG 192/512, service worker cache static + trang `/offline`; bản nháp điểm danh lưu localStorage khi mất mạng và tự đồng bộ khi online |
| Push notification | Web Push (VAPID) cho Leader: có yêu cầu mượn OT mới, được duyệt/từ chối/huỷ |
| Phân trang | Danh sách nhân viên 20 dòng/trang, giữ bộ lọc/tìm kiếm |
| VI / EN | Switch VI/EN trên header, login và cổng nhân viên; lưu lựa chọn bằng cookie |
| Theme sáng / tối | Switch Sun/Moon trên header, login và cổng nhân viên; lưu bằng cookie `lc_theme`, áp dụng ngay toàn giao diện |
| Quản trị | Production line (định biên, bật/tắt), tài khoản Leader/Admin, cấp lại mật khẩu |

---

## 2. Stack

- Next.js 15 (App Router) + TypeScript strict
- Tailwind CSS 3.4 + primitive components tự dựng theo phong cách shadcn/ui (`cva` + `tailwind-merge`)
- Prisma ORM 6 + PostgreSQL 18
- Zod; form chính dùng controlled state + validate ở server
- ExcelJS 4
- Lucide React, Sonner
- Auth: `jose` (HS256 JWT trong cookie httpOnly) + `bcryptjs`

---

## 3. Chạy local

### Yêu cầu

- Node.js 22+
- PostgreSQL 14+ (demo dùng PostgreSQL 18)

### Cài đặt

```bash
cd workforce-management
npm install
```

Tạo database:

```bash
psql -U postgres -c "CREATE DATABASE workforce;"
```

Cấu hình `.env`:

```env
DATABASE_URL="postgresql://postgres@127.0.0.1:5432/workforce?schema=public"
AUTH_SECRET="thay-bằng-chuỗi-ngẫu-nhiên-tối-thiểu-32-ký-tự"
VAPID_SUBJECT="mailto:admin@example.com"
NEXT_PUBLIC_VAPID_PUBLIC_KEY="..."
VAPID_PRIVATE_KEY="..."
```

Tạo VAPID key cho Web Push:

```bash
npx web-push generate-vapid-keys
```

Push chỉ hoạt động trên **HTTPS** hoặc `localhost`, sau khi người dùng bấm “Bật thông báo đẩy”. Private key chỉ đặt ở server, không đưa vào client.

> Bản demo trong workspace chạy PostgreSQL cluster riêng ở **port 5433**, user `postgres`, không mật khẩu. `.env` đang trỏ tới cổng đó.

Khởi tạo schema, index bổ sung và dữ liệu mẫu:

```bash
npm run db:setup
```

`db:setup` chạy `prisma db push`, tạo **partial unique index** đảm bảo một nhân viên không có hai điều chuyển `ACTIVE` cùng lúc (`prisma/apply-indexes.ts`), rồi seed. Prisma schema không diễn đạt được partial index, nên sau mỗi lần reset phải chạy lại `npm run db:indexes` — `npm run db:reset` đã bao gồm bước này.

Chạy dev:

```bash
npm run dev
```

Mở http://localhost:3000.

### Tài khoản demo

Seed tạo tài khoản từ biến môi trường:
- Admin: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` (mặc định `admin@example.com` / `admin` / `ChangeMeAdmin!123`).
- Leader: `leader.<line-code>` / `SEED_LEADER_PASSWORD` (mặc định `12345678`), bắt buộc đổi ở lần đăng nhập đầu.

Leader đăng nhập lần đầu sẽ bị chuyển tới `/change-password`; chưa đổi mật khẩu thì không vào dashboard được.

**Cổng nhân viên:** http://localhost:3000/employee — không cần tài khoản, chỉ nhập mã nhân viên (mã lấy từ dữ liệu seed của bạn).

**Đổi toàn bộ mật khẩu và `AUTH_SECRET` trước khi chia sẻ bản demo.**

### Scripts

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Next dev server |
| `npm run build` / `npm start` | Production build / chạy |
| `npm run db:push` | Đồng bộ schema |
| `npm run db:indexes` | Tạo lại partial unique index |
| `npm run db:seed` | Seed lại dữ liệu mẫu (xoá dữ liệu cũ) |
| `npm run db:setup` | Push schema + index + seed lần đầu |
| `npm run db:reset` | Xoá schema + index + seed lại |
| `npm run db:studio` | Prisma Studio |
| `npm run check:gate` | Unit test mốc 10:00 GMT+7 (không cần server) |
| `npx tsx scripts/shift-gate-check.ts` | Test mốc 10:00 ca ngày / 05:00 ca đêm (không cần server) |
| `node scripts/shift-check.mjs` | Test Admin đổi ca → giờ OT 20:00/18:00 + public 05:00 (server phải chạy) |
| `npm run check:api` | 28 kiểm tra nghiệp vụ + Excel (server phải chạy) |
| `npm run check:ot` | 14 kiểm tra skill/trạm, OT theo line, sửa về sớm, gửi yêu cầu + line gốc duyệt (server phải chạy) |
| `npm run check:security` | 12 kiểm tra phân luồng, 401/403, cookie giả, header, rate limit (server phải chạy) |
| `node scripts/attendance-check.mjs` | Kiểm tra UI điểm danh nháp + autosave (server phải chạy) |
| `npm run check:visual` | Chụp 22 màn/trạng thái ở 1440 và 375, gồm modal đăng ký OT (server phải chạy) |
| `node scripts/make-sample-reports.mjs` | Tạo lại 2 file Excel mẫu trong `artifacts/` (server phải chạy) |
| `node scripts/pwa-qr-check.mjs` | QR, manifest, service worker, push 401, phân trang |
| `node scripts/offline-attendance-check.mjs` | Lưu nháp offline và tự đồng bộ khi online |
| `node scripts/qa-support-fixes.mjs` | QA đầu-cuối `/support`, định biên, xoá 2 bước, đồng bộ điểm danh, khóa theo ngày (chạy với DB local) |
| `node scripts/qa-pool-flex.mjs` | QA pool linh hoạt: điểm danh nháp, phân bổ/chuyển/trả, tự đồng bộ khi đổi định biên/điểm danh, mở lại phiên (server phải chạy) |
| `npx tsx scripts/qa-pool-shift.ts` | QA mốc hết ca: ca ngày 14:00, ca đêm 06:00 hôm sau, tự trả entry |
| `node scripts/qa-pool-mobile.mjs` | QA mobile 390px: nút thao tác hiển thị, không tràn ngang (server phải chạy) |
| `npx tsx scripts/qa-dashboard-pool.ts` | QA dashboard: nhân lực hỗ trợ được chuyển tạm sang line đích, cập nhật Có mặt/Đi–nhận hỗ trợ |
| `LIVE_ADMIN_PASSWORD=... node scripts/live-support-check.mjs` | Kiểm tra production `/support`, khóa theo ngày, redirect `/pool` (chỉ đọc) |
| `node scripts/sync-inactive-attendance.mjs` | Gỡ record điểm danh/pool của nhân viên **Đã nghỉ** cũ |

Các script `check:api`, `check:ot`, `attendance-check` **làm thay đổi dữ liệu**. Chạy `npm run db:seed` trước khi chụp visual hoặc demo lại.

Các script QA/vận hành nội bộ trong `scripts/` không được đưa lên repo công khai.

---

## 4. Dữ liệu demo

Repo công khai dùng `prisma/data/seed-data.example.json` (6 line, 252 nhân viên, 7 skill đã ẩn danh tên và mã nhân viên). Seed tự chọn `prisma/data/seed-data.json` nếu file này tồn tại trong môi trường nội bộ; nếu không sẽ dùng file ví dụ. Có thể đặt `SEED_DATA_PATH` để chỉ file dữ liệu riêng.

Seed tạo 1 Admin + Leader cho từng line, phiên điểm danh 7 ngày gần nhất, OT, đăng ký OT, điều phối và nhân lực hỗ trợ mẫu. Thông tin tài khoản lấy từ biến môi trường `SEED_ADMIN_*` / `SEED_LEADER_PASSWORD` (xem `.env.example`).

**Dữ liệu nhân sự thật không được đưa lên repo/hosting công khai khi chưa được phê duyệt.**

---

## 5. Quy tắc nghiệp vụ quan trọng

### OT theo line, không theo từng người

- Leader chọn **Không OT / 2 giờ / 4 giờ** và giờ bắt đầu (mặc định 14:00, ngay sau ca ngày). Một line dùng chung lịch OT trong ngày.
- Mọi nhân viên thuộc line đều thấy line “có OT”, kể cả khi chưa chốt điểm danh.
- Khi phiên điểm danh **đã chốt** và line có OT > 0, hệ thống tự tạo bản ghi OT cho từng nhân viên **có mặt**, nguồn `LINE_PLAN`.
- Đổi thời lượng/giờ bắt đầu sẽ cập nhật các bản ghi tự động; nhân viên vắng hoặc phiên mở lại sẽ bị xoá OT tự động tương ứng.
- Bản ghi đã được Leader sửa tay chuyển sang `MANUAL`; lần đồng bộ sau **không ghi đè**, để giữ trường hợp về sớm.
- Nhân viên đã có OT `MANUAL`/`REGISTRATION` không bị tạo trùng bởi lịch line.

### Ca ngày / ca đêm

- Admin vào `/admin/shift` chuyển toàn hệ thống giữa **Ca ngày** và **Ca đêm**; chỉ Admin có quyền.
- Ca ngày: `06:00–14:00`; OT 2/4 giờ bắt đầu `14:00`, ngay sau khi kết thúc ca.
- Ca đêm: `22:00–06:00 sáng hôm sau`; OT 2 giờ vào từ `20:00`, OT 4 giờ vào từ `18:00`, kết thúc lúc `22:00`.
- Admin cấu hình **giờ công bố OT** riêng cho ca ngày/đêm (mặc định `10:00` / `05:00`). Trước mốc này cổng nhân viên chỉ hiện đếm ngược; đúng mốc mới hiện OT và mở đăng ký.
- Đổi ca cập nhật giờ bắt đầu các kế hoạch OT hôm nay và đồng bộ OT tự động; giờ chấm công đã ghi không bị sửa.
- Ca đêm trước giờ công bố vẫn tính là ngày shift hôm trước; đến mốc công bố mới chuyển sang ngày mới.

### Dùng như PWA

Có **2 manifest riêng**:

- **Leader/Admin:** mở `/login` hoặc `/dashboard` rồi cài; PWA bắt đầu ở `/dashboard`.
- **Nhân viên:** mở `/employee` rồi cài; PWA bắt đầu đúng `/employee`, không mở nhầm dashboard.

Cách cài:

- **Android Chrome:** menu ⋮ → **Install app / Add to Home screen**.
- **iPhone Safari:** nút Share → **Add to Home Screen**. Web Push chỉ hoạt động trên iOS 16.4+ khi đã cài vào màn hình chính.
- **Desktop Chrome/Edge:** biểu tượng cài đặt trên thanh địa chỉ.

PWA có:

- Cửa sổ standalone, icon LC, lưu theme sáng/tối và VI/EN.
- Trang `/offline` khi mất mạng.
- Nháp điểm danh lưu localStorage và tự đồng bộ khi online (khi mở lại trang).
- Web Push / banner realtime cho yêu cầu OT và điều phối.

Giới hạn:

- Không phải app offline hoàn toàn: dashboard/attendance cần mạng để tải dữ liệu; PWA không cache dữ liệu cá nhân đã đăng nhập.
- Không có background sync khi app đã đóng; nháp nằm trên thiết bị đến lần mở lại có mạng.
- PWA không thay thế đăng nhập; phiên 8 giờ hết hạn vẫn phải đăng nhập lại.
- Xoá dữ liệu ứng dụng sẽ xoá nháp/localStorage; dữ liệu trên server không bị ảnh hưởng.

### Cổng nhân viên

- Mở sau **giờ công bố OT** do Admin cấu hình (mặc định `10:00` ca ngày, `05:00` ca đêm); trước đó server chặn API công khai, trang chỉ hiện đếm ngược.
- Chỉ nhập **mã nhân viên**. Hệ thống trả đúng hồ sơ khớp mã, không trả danh sách.
- Hiển thị: lịch OT line (số giờ + khung giờ), OT cá nhân, trạng thái/giờ vào–ra hôm nay, lịch sử chấm công gần đây.
- Line có OT: không mở đăng ký. Line không OT: nhân viên đăng ký số giờ **qua modal**, có thể sửa/huỷ khi còn `PENDING`.
- Trang không có link vào login/dashboard/admin; chỉ có một trang duy nhất và modal đăng ký.
- Đây là xác thực **mức demo**; mã nhân viên có thể bị dò. Xem mục giới hạn.

### Đăng ký OT liên line (hiển thị tổng hợp)

- Màn `/ot-coordination` chỉ hiện `Tên line + tổng số người đăng ký`; không đổ danh sách dài.
- Leader line nhận bấm **Gửi yêu cầu**, mở modal xem **tên, mã, skill, trạm** của từng người đăng ký, tick chọn một hoặc nhiều người, đặt giờ OT và gửi.
- Yêu cầu chuyển tới **Leader line gốc**. Chỉ khi line gốc **Duyệt**, hệ thống mới tạo bản ghi OT tại line nhận và chuyển đăng ký sang `ASSIGNED`; line gốc có thể từ chối.
- Line nhận có thể huỷ yêu cầu khi còn chờ. Đặt kế hoạch OT nội bộ > 0 cho line sẽ tự huỷ đăng ký và yêu cầu mượn liên quan.
- Mỗi nhân viên chỉ nằm trong một yêu cầu chờ tại một thời điểm; người đã được yêu cầu sẽ không hiện trong danh sách chọn của line khác.

### Nhân lực hỗ trợ

- Số liệu lấy từ phiên điểm danh hiện tại (nháp hoặc đã chốt) và tự cập nhật khi điểm danh lưu/chốt/mở lại hoặc đổi định biên.
- Leader line dư chọn người đang Có mặt đưa vào **Nhân lực hỗ trợ** tại `/support` (kể cả khi phiên còn nháp). Có thể phân bổ ngay khi đã có người trong danh sách, không cần chờ các line dư khác đưa đủ.
- Leader được Admin chọn phân bổ dựa trên số thiếu của line đích và skill; có thể **chuyển lại line khác** hoặc **trả về line gốc** bất cứ lúc nào trong ngày. Leader line gốc cũng có thể thu hồi nhân lực của line mình.
- Khi được phân bổ, nhân viên được tính **chuyển tạm** sang line đích trong ca: dashboard line nguồn giảm Có mặt/Đi hỗ trợ, line đích tăng Có mặt/Nhận hỗ trợ; `homeLineId` không đổi để hết ca tự về line gốc.
- Reopen điểm danh hoặc đổi định biên không bị khóa; hệ thống tự gỡ khỏi danh sách hỗ trợ những người không còn Có mặt hoặc vượt số dư hiện tại (có audit).
- Chỉ điều phối **trong ca làm việc hiện tại**; ngày đã qua/chưa tới hoặc đã hết ca chỉ xem lịch sử, nút đưa lên/phân bổ/chuyển/trả bị khóa ở server và UI.
- **Hết ca tự trả về line gốc**: ca ngày kết thúc lúc **14:00** cùng ngày; ca đêm (workDate hôm trước) kết thúc lúc **06:00 hôm sau**. Reconciliation chạy lười khi mở `/support`/dashboard hoặc gọi API; entry hỗ trợ được gỡ, dashboard tính lại nhân lực tại line gốc và có audit `POOL_AUTO_RETURNED`.
- `/pool` chuyển hướng sang `/support` để link cũ không bị 404.

### Định biên

- Leader/Admin bấm **Sửa định biên** tại `/attendance` để sửa định biên phiên (kể cả phiên đã chốt) và định biên chuẩn của line cho các phiên mới; phiên cũ giữ snapshot.
- Sửa định biên không bị chặn khi line đang có người trong danh sách hỗ trợ; hệ thống tự trả bớt người về line nếu số dư giảm.
- Khi nhân viên chuyển sang **Đã nghỉ**, record điểm danh và entry hỗ trợ được gỡ; nhân viên Đã nghỉ không còn hiện trong danh sách điểm danh.

### Chấm công & dữ liệu đã công bố

- Dashboard chỉ đọc phiên `COMPLETED`; phiên nháp không bị coi là thiếu người.
- Sửa phiên đã chốt phải **mở lại** (có audit) rồi chốt lại.
- Điều chuyển duyệt sau khi chốt không tự sửa phiên cũ; Leader mở lại nếu cần.
- Nhân viên đi hỗ trợ được chấm ở line nhận, không chấm trùng line gốc.

---

## 6. Kiến trúc

```text
prisma/
  schema.prisma          # 16 bảng + enum + quan hệ
  seed.ts                # dữ liệu demo từ seed-data.json
  data/seed-data.example.json # dữ liệu mẫu ẩn danh (seed-data.json thật bị ignore)
  indexes.sql            # partial unique index cho transfer_items
  apply-indexes.ts       # áp index idempotent
src/
  middleware.ts          # chặn trang/API riêng tư, role admin, header bảo mật
  app/
    (auth)/login         # đăng nhập
    (dashboard)/         # shell + các màn nghiệp vụ (gồm Đăng ký OT), admin layout
    employee/            # cổng công khai duy nhất, không login
    api/                 # auth, employees, attendance, transfers, overtime,
                         # ot-plans, ot-registrations, public/ot, lines, users, reports
  components/            # ui primitives + theo module + public
  lib/                   # prisma, auth, session, permissions, rate-limit, date,
                         # ot-window, validations, excel, labels
  services/              # employee, attendance, transfer, overtime, ot-registration,
                         # ot-sync, dashboard, report, audit, line, user
  types/                 # DTO dùng chung client/server
```

Nguyên tắc:

- **Service layer** giữ nghiệp vụ và kiểm tra quyền; route handler chỉ parse/validate rồi gọi service.
- **Authorization ở server** cho mọi mutation và truy vấn theo line.
- **Transaction** cho chốt điểm danh, duyệt điều chuyển (Serializable + partial unique index), duyệt yêu cầu mượn OT và đồng bộ OT.
- **Audit** cho chốt/mở lại phiên, duyệt điều chuyển, đổi kế hoạch OT, đăng ký/huỷ/nhận OT, đồng bộ OT theo line.
- Nhân viên không bị xoá cứng; `INACTIVE` giữ lịch sử.
- Line gốc `Employee.homeLineId` tách khỏi line làm việc thực tế (xác định qua `TransferItem` đang hiệu lực).

### Mô hình dữ liệu

`users`, `production_lines`, `skills`, `employees`, `attendance_sessions`, `attendance_records`, `transfer_requests`, `transfer_items`, `ot_records`, `daily_ot_plans`, `ot_registrations`, `ot_borrow_requests`, `ot_borrow_items`, `system_settings`, `push_subscriptions`, `audit_logs`.

Quan hệ chính:

- `production_lines 1—n employees` (line gốc), `1—n attendance_sessions` (unique `lineId + workDate`).
- `skills 1—n employees` (một skill/nhân viên; `skillId` nullable).
- `employees.station` là text tự do cho trạm hiện tại.
- `attendance_sessions 1—n attendance_records` (unique `sessionId + employeeId`); record có `checkInMinute`, `checkOutMinute` (phút từ 00:00).
- `transfer_requests 1—n transfer_items`; unique `(requestId, employeeId)`; partial unique index trên `employeeId` khi item `ACTIVE`.
- `users 1—0..1 production_lines` qua `User.lineId @unique` (mỗi line tối đa một Leader).
- `production_lines 1—n daily_ot_plans` (unique `lineId + workDate`), có `plannedMinutes` + `startMinute`.
- `employees 1—n ot_registrations` (unique `employeeId + workDate`).
- `ot_registrations 0..1—1 ot_records` qua `otRecordId @unique`.
- `ot_records.source`: `MANUAL` / `LINE_PLAN` / `REGISTRATION`.
- `audit_logs` ghi actor, action, entity, metadata JSON; có `sessionId` để xem lịch sử phiên.

---

## 7. Kiểm thử

Chạy server production hoặc dev trước các lệnh cần HTTP.

> `check:ot` và `check:visual` phải chạy **sau 10:00 GMT+7** vì cổng OT công khai khoá trước 10:00; chạy trước giờ này visual sẽ không có màn nhận OT.

```bash
npm run check:gate     # 3 mốc 09:59 / 10:00 / timezone
npx tsx scripts/shift-gate-check.ts # 04:59 / 05:00 ca đêm
node scripts/shift-check.mjs        # Admin đổi ca + public 05:00
npm run check:api      # 28 kiểm tra nghiệp vụ + Excel
npm run check:ot       # 14 kiểm tra skill/trạm, OT line, gửi yêu cầu + duyệt
npm run check:security # 12 kiểm tra phân luồng, 401/403, header, rate limit
node scripts/attendance-check.mjs
npm run check:visual   # 22 ảnh 1440/375, gồm modal đăng ký
node scripts/make-sample-reports.mjs
```

Kết quả đã chạy trên bộ dữ liệu này:

- `check:gate`: OK (Asia/Saigon).
- `shift-gate-check`: 04:59 khoá / 05:00 mở ca đêm; OT 20:00/18:00.
- `shift-check`: Admin đổi ca, OT cập nhật 20:00, public hiện 05:00; Leader bị 403.
- `check:api`: 28/28.
- `check:ot`: 14 kịch bản (chạy sau 10:00).
- `check:security`: 12/12.
- `attendance-check`: autosave OK, nút chốt khoá khi còn `UNKNOWN`, không lỗi trang.
- `check:visual`: 22/22, không tràn ngang cấp trang, không lỗi console.
- `pwa-qr-check`: QR, manifest, SW, push 401, phân trang 20 dòng/trang.
- `offline-attendance-check`: queue localStorage và flush khi online.
- Excel mẫu: `artifacts/diem-danh-mau.xlsx` (1.436 dòng), `artifacts/ot-tong-hop-mau.xlsx` (101 dòng).

### Kịch bản thử nhanh trên UI

1. Đăng nhập `leader.tro` → `/attendance`: line có OT 2 giờ, mọi dòng có badge `OT 2g`, giờ vào/ra hiển thị; chốt/mở lại phiên và xem OT được tạo/xoá tương ứng.
2. `/employees`: bấm nút Skill để mở dropdown 7 skill ngay dưới nút; chọn xong tự đóng và lưu; cột Trạm lưu khi rời ô; sửa skill/trạm trong dialog hồ sơ.
3. `/ot-coordination`: chỉ thấy `Line Khoa — 1 nhân viên`, `Line Thọ — 1 nhân viên`; bấm **Gửi yêu cầu**, chọn người + skill + khung giờ; Leader line gốc duyệt/từ chối.
4. `/employee` nhập `DEMO-01001` → OT line 2 giờ, OT cá nhân 14:00–16:00, chấm công hôm nay và lịch sử gần đây.
5. Nhập `DEMO-04001` → line không OT, bấm **Đăng ký OT** để mở **modal**, nhập số giờ và gửi.
6. Nhập `DEMO-02001` → đăng ký đang chờ, mở modal để sửa; `DEMO-05001` → chờ; `DEMO-06001` → đã được Line Thọ nhận.
7. Mở `/dashboard`, `/admin/users` khi chưa đăng nhập → bị đưa về `/login`; gọi `/api/employees` → 401 JSON.
8. `leader.tho` sửa kế hoạch line Thọ từ 0 → 2 giờ: đăng ký chờ của Thọ bị huỷ, OT tự động xuất hiện cho người có mặt.
9. Sửa một OT tự động về sớm (14:00–14:30), sau đó đổi kế hoạch line sang 4 giờ: bản ghi đã sửa vẫn 30 phút, các bản ghi khác cập nhật 4 giờ.

---

## 8. Quyết định & giới hạn đã biết

- **Một phiên / line / ngày** theo MVP (ca cố định theo line).
- **Không có quên mật khẩu/Google SSO**: Admin cấp lại mật khẩu; không dựng luồng email giả.
- **Không dark mode**.
- **OT không phải phê duyệt lương**; không có workflow duyệt OT riêng.
- **Điều chuyển theo ngày**: item `ACTIVE` khi duyệt; hoàn tất/huỷ chuyển `RETURNED`, ghi `returnedAt`.
- **Điều chuyển duyệt sau khi phiên đã chốt** không tự sửa phiên; phải mở lại.
- **Bảng nhiều cột dùng cuộn ngang ở màn hẹp** (nhân viên, quản trị); dashboard/điểm danh/OT dùng dòng linh hoạt.
- **Excel** dùng ExcelJS; dòng tổng dùng công thức `SUM` chuẩn.
- **10:00 là cổng truy cập dữ liệu**, không phải cron/push: server chặn API công khai trước 10:00 GMT+7, trang tự đếm ngược và refresh. Muốn push/email cần job + kênh ngoài.
- **Cổng công khai chỉ nhập mã**: đây là xác thực demo, không OTP/PIN; mã có thể bị dò. Đã có rate limit in-memory, nhưng trước khi dùng dữ liệu thật vẫn phải thêm OTP/PIN/SSO.
- **Danh sách đăng ký liên line chỉ tổng hợp ở màn chính**: tên/skill chỉ hiện trong modal gửi yêu cầu; line gốc duyệt trước khi tạo OT.
- **Không có lịch sử “ai xem OT”**; chỉ audit cho mutation.
- **Rate limit là in-memory theo process**: phù hợp demo một instance; production nhiều instance phải dùng Redis/Upstash hoặc giới hạn ở reverse proxy/WAF. `x-forwarded-for` chỉ đáng tin khi proxy phía trước ghi đè header.

---

## 9. Bảo mật khi chia sẻ demo

- Bắt buộc HTTPS, đổi `AUTH_SECRET` và mật khẩu mặc định của Leader sau khi bàn giao.
- Không đưa dữ liệu nhân sự thật lên hosting cá nhân khi chưa được công ty phê duyệt.
- Cookie `Secure` bật theo protocol của request (HTTPS hoặc `x-forwarded-proto: https`), nên chạy local HTTP vẫn đăng nhập được; đặt sau reverse proxy HTTPS khi triển khai.
- **Middleware** xác thực JWT (issuer/audience/role) trước khi render trang; API riêng tư trả 401 JSON, role sai trả 403; trang `/admin` có thêm layout `requireAdmin`. Nhân viên không có session chỉ vào được `/employee` và `/api/public/*`.
- **Security headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, CSP tối thiểu (`frame-ancestors`, `base-uri`, `object-src`, `form-action`); mọi response riêng tư và API đều `Cache-Control: private, no-store`.
- **Rate limit**: login 20/phút/IP + 10/5 phút/email; tra cứu 60/phút/IP + 20/phút/mã; đăng ký/huỷ 20/10 phút/IP + 10/10 phút/mã. Vượt trả 429 kèm `Retry-After`.
- **CSRF**: cookie SameSite=Lax + chặn request mutation có `Sec-Fetch-Site: cross-site`; API yêu cầu JSON.
- **Cổng công khai** chỉ là một trang, không có link vào `/login`, `/dashboard` hay `/admin`; form đăng ký là modal. Đây vẫn là xác thực bằng mã, phải thêm OTP/SSO trước dữ liệu thật.
