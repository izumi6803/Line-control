# DESIGN.md — Line Control

## Audit (trước khi dựng)

Dự án trống, chưa có `package.json`, chưa có `DESIGN.md`, không có component/token sẵn. Không có Tailwind, shadcn hay thư viện UI nào để kế thừa. Bộ mặt và token được chốt từ đầu cho sản phẩm mới.

## Brief

- **Sản phẩm:** công cụ vận hành nội bộ cho nhà máy — điểm danh theo production line, nhìn nhân lực toàn bộ line, mượn/trả người, ghi OT, xuất Excel; kèm cổng công khai để nhân viên xem OT của line và đăng ký làm thêm.
- **Người dùng:** Leader line (dùng hằng ngày, desktop và tablet tại line), Admin nhà máy (cấu hình, xem toàn bộ), và **nhân viên không đăng nhập** trên điện thoại tại cổng `/employee`.
- **Việc chính:** (1) chốt điểm danh line trong ngày; (2) thấy line nào thiếu/đủ/dư và gửi–duyệt yêu cầu mượn người; (3) ghi OT và xuất báo cáo; (4) sau 10:00 xem line có OT hay không, nếu không thì đăng ký OT và Leader line khác nhận.
- **Nền tảng dùng nhiều:** desktop; màn hình 1280–1440 là chính, tablet 768 và điện thoại 375 cần đọc và bấm được.
- **Khác biệt:** số liệu nhân lực liên line chỉ đọc từ phiên đã chốt, gắn với luồng điều chuyển có xác nhận hai phía — không phải bảng điểm danh tĩnh.

## Bố cục & bộ mặt

- Khung sidebar trắng 256px + vùng nội dung xám `#F3F4F1`, header 64px trắng, không kẻ dọc giữa sidebar và nội dung.
- Bộ mặt **Clean — flat**: card trắng, viền tóc 1px, bo 8–10px, không bóng trong trang; bóng chỉ cho dialog.
- Bảng dữ liệu dày vừa: hàng 44–48px, chữ 14px, số `tabular-nums`, header 12px xám.
- Dashboard: dải 5 ô số liệu chia kẻ trong **một** khối, bảng line là widget chính, cột phải 340px cho "Cần chú ý / Chờ duyệt / Chốt gần đây".
- Điểm danh: bộ chọn line + ngày, dải đếm 4 trạng thái, danh sách nhân viên với segmented control 4 lựa chọn, footer dính đáy cho lưu nháp/chốt.
- Điều phối: danh sách yêu cầu dạng dòng, mở dialog chi tiết; form tạo yêu cầu 2 cột trong dialog rộng.
- Đăng ký OT liên line: card kế hoạch OT của line ở trên; danh sách đăng ký **chỉ gồm tên line + tổng số người**; mở modal **Gửi yêu cầu** để xem tên/mã/skill/trạm, tick chọn người, đặt khung giờ; line gốc duyệt/từ chối trong danh sách “Yêu cầu mượn OT”.
- Nhân viên: bảng có cột Skill (bấm mở **dropdown nhỏ neo tại nút**, 7 skill, tự đóng khi chọn/click ra ngoài) và cột Trạm (ô nhập lưu khi blur); dialog hồ sơ cũng sửa được hai trường này.
- Điểm danh: banner OT của line (2g/4g + khung giờ), badge OT trên mọi dòng, giờ vào–ra dưới mã nhân viên.
- Cổng nhân viên `/employee`: một cột hẹp 512px trên nền trang, header/footer surface, **không có link điều hướng** sang login/dashboard/admin; trước 10:00 là card đếm ngược, sau 10:00 là form **chỉ nhập mã nhân viên**, card OT line, OT cá nhân, chấm công hôm nay và lịch sử gần đây. Đăng ký/sửa/huỷ OT nằm trong **modal** duy nhất. Mobile-first vì nhân viên mở bằng điện thoại.
- Báo cáo: một khối lọc kỳ dùng chung + hai card xuất file.

## Màu & typography

- Màu nhấn duy nhất: petrol `#0E4D64` (`--primary`); hover `#0A3D50`; nền nhạt `#E8F0F3`.
- Trạng thái theo một bảng: xám chờ, xanh lá xong/đủ, hổ phách cần chú ý, đỏ thiếu/lỗi. Luôn kèm chữ hoặc dấu chấm, không dùng màu đơn độc.
- Nền `#F3F4F1`, surface `#FFFFFF`, chữ `#171A18`, muted `#68716A`, viền `#E3E6DF` / `#CDD3C9`.
- Một họ chữ: **IBM Plex Sans** (400/500/600/700, subset vietnamese), số dùng `tnum`.

## Hợp đồng component

- `Button`: primary / outline / secondary / ghost / danger; cao 40px (trong form), 32px (sm), 36px icon.
- `Input`, `Select`, `Textarea`: cao 40px, nền surface, viền `--border-strong`, focus viền primary + ring 10%.
- `Badge`: pill nhạt theo trạng thái, có dot; dùng chung một bảng ở `lib/labels.ts`.
- `Dialog`: portal, backdrop 25% đen, panel cuộn trong, đóng bằng Escape/backdrop, footer dính đáy.
- `EmptyState`: icon tròn xám + một câu giải thích + hành động khi người dùng phải bắt đầu.
- Không dùng icon trong ô nhập (mặc định trơn); icon chỉ ở nút ghost và tiêu đề khối.

## Luồng chính

```
Đăng nhập
  └─ Dashboard (chỉ phiên đã chốt)
       ├─ Điểm danh line của tôi → chọn trạng thái → tự lưu nháp → Chốt
       │     └─ Mở lại (ghi audit) → sửa → Chốt lại
       ├─ Điều phối: tạo yêu cầu → Leader line cung cấp duyệt/từ chối
       │     └─ Hoàn tất → nhân viên về line gốc
       ├─ Đăng ký OT: đặt kế hoạch 0 / 2g / 4g + giờ bắt đầu → chốt điểm danh tự tạo OT
       │     └─ Sau 10:00 xem đăng ký line khác (tên line + số người) → gửi yêu cầu chọn người → line gốc duyệt
       │           └─ Hệ thống tạo bản ghi OT tại line nhận; nhân viên thấy giờ & line
       ├─ OT: ghi nhận/sửa → tổng hợp theo kỳ
       └─ Báo cáo: chọn kỳ + line → tải .xlsx

Cổng nhân viên (không login)
  └─ 09:59: đếm ngược, không lộ dữ liệu
     10:00: nhập mã nhân viên → line có OT?
        ├─ Có: hiện số giờ + khung giờ, OT cá nhân + giờ chấm công
        └─ Không: mở modal đăng ký giờ → chờ line khác gửi yêu cầu và line gốc duyệt
```

## Mặc định đã chọn (không hỏi)

- Lối thiết kế: dựng thẳng theo brief + wireframe trong đầu (không dừng ở cổng wireframe), vì đề yêu cầu "design hệ thống, luồng, prisma, database xong rồi mới code" và cần bản chạy được.
- Bộ mặt Clean/flat, sắc Neutral; không dark mode.
- Màn xác thực: một cột giữa màn, có logo, placeholder, autoFocus, nút hiện/ẩn mật khẩu; **không** Google SSO và **không** "Quên mật khẩu" vì chưa có backend gửi mail — thay bằng ghi chú Admin cấp lại mật khẩu và hộp tài khoản demo.
- Bảng nhiều cột: giữ cuộn ngang có kiểm soát ở màn hẹp; các màn thao tác chính dùng dòng linh hoạt thay bảng.
- `shadcn/ui`: dùng primitive tự dựng cùng API/phong cách (cva + tailwind-merge), không cài Radix để giữ bundle nhỏ; có thể thay bằng shadcn chính thức mà không đổi bố cục.
- **Cổng nhân viên không login**: một trang duy nhất, chỉ nhập mã nhân viên, chỉ trả đúng hồ sơ khớp; không hiện danh sách, không link vào khu vực Leader/Admin; form đăng ký là modal. Đây là mức demo, ghi rõ trong README.
- **Phân luồng phòng thủ nhiều lớp**: middleware xác thực JWT trước khi render, API trả 401/403 JSON, `/admin` có layout `requireAdmin`, service vẫn kiểm tra quyền; cookie SameSite=Lax, security headers, no-store, rate limit login/cổng công khai.
- **10:00 là cổng server**, không phải cron/push: `getOtReleaseState()` chặn API trước 10:00 GMT+7; trang đếm ngược và tự chuyển khi tới giờ.
- **Kế hoạch OT theo line**: Leader chọn 0 / 2 giờ / 4 giờ + giờ bắt đầu; một line dùng chung lịch. Sửa sau 10:00 áp dụng ngay; đặt > 0 huỷ đăng ký đang chờ của line và đồng bộ OT tự động.
- **OT tự động**: chỉ tạo khi phiên `COMPLETED`, cho nhân viên `PRESENT`, nguồn `LINE_PLAN`; đổi kế hoạch cập nhật, mở lại/vắng thì xoá. Leader sửa tay chuyển `MANUAL` để không bị ghi đè.
- **QR/PWA/Push**: `/qr` in QR trỏ `/employee`; service worker cache static + `/offline`; nháp điểm danh lưu localStorage và flush khi online; Web Push VAPID cho yêu cầu/duyệt OT; danh sách nhân viên 20 dòng/trang.
- **Ca ngày / ca đêm**: Admin `/admin/shift` đổi toàn hệ thống. Ca ngày `06–14`, công bố OT `10:00`, OT `14:00`; ca đêm `22–06 (+1)`, công bố `05:00`, OT 2h từ `20:00`, 4h từ `18:00`. Admin cấu hình được giờ công bố OT; đổi ca cập nhật kế hoạch OT hôm nay + đồng bộ OT tự động.
- **Mượn OT liên line**: main chỉ hiện line + tổng số người; line nhận mở modal chọn **từng người**, xem skill/trạm, gửi yêu cầu tới line gốc; line gốc duyệt mới tạo OT tại line nhận. Không còn nhận trực tiếp.
- **Điều chuyển nhân sự**: Leader chỉ thấy request gửi đến/gửi đi của line mình và chỉ trong ngày; tạo request tương lai bị chặn. Request mới hiện banner/toast realtime (poll 5s) + Web Push cho line nhận. 14:00 (hết ca ngày) tự trả item về line gốc bằng reconcile khi đọc dashboard/attendance/transfers.

## Kiểm thử visual

Đã chạy Chrome headless ở 1440 và 375 cho 22 màn/trạng thái: login, dashboard, điểm danh (OT line + giờ vào–ra), nhân viên (Skill/Trạm), dropdown chọn skill tại chỗ, điều phối, đăng ký OT (tổng hợp theo line), OT, báo cáo, dialog nhân viên/chi tiết điều phối/kế hoạch OT/gửi yêu cầu, quản trị, cổng nhân viên (form, kết quả có chấm công, modal đăng ký desktop/mobile); thêm ảnh mobile 25-employees-375 cho bottom nav + card. Không có cuộn ngang cấp trang, không có lỗi console. Ảnh nằm trong `artifacts/`.

## Điểm cần làm tiếp

- Dark mode, luồng quên mật khẩu; rate limit phân tán (Redis/WAF) khi chạy nhiều instance.
- OTP/PIN/SSO cho nhân viên thay vì chỉ mã nhân viên; hiện chỉ là mức demo.
- Push notification/email lúc 10:00; hiện chỉ là cổng truy cập, không gửi thông báo.
- Ảnh hưởng của điều chuyển duyệt muộn tới phiên đã chốt: hiện yêu cầu Leader mở lại phiên, chưa tự động đồng bộ.
