export type Language = "vi" | "en";

/**
 * UI dictionary for the DOM language switcher. Keys are the exact Vietnamese
 * strings rendered by server/client components. Unknown text stays Vietnamese.
 */
export const EN_TRANSLATIONS: Record<string, string> = {
  // Shell / navigation
  "Tổng quan": "Overview",
  "Tổng quan nhân lực": "Workforce overview",
  "Điểm danh": "Attendance",
  "Điều phối": "Manpower",
  "Điều phối nhân sự": "Manpower coordination",
  "Đăng ký OT": "OT registration",
  "Đăng ký & điều phối OT": "OT registration & coordination",
  "Tăng ca": "Overtime",
  "Tăng ca (OT)": "Overtime (OT)",
  "Nhân viên": "Employees",
  "Báo cáo": "Reports",
  "Mã QR": "QR code",
  "Chuyền sản xuất": "Production lines",
  "Ca làm việc": "Shift settings",
  "Tài khoản": "Accounts",
  "Quản trị": "Administration",
  "Vận hành": "Operations",
  "Danh mục": "Directory",
  "Quản trị viên": "Administrator",
  "Đăng xuất": "Log out",
  "Mở menu": "Open menu",
  "Điều hướng nhanh": "Quick navigation",
  "Hôm nay": "Today",
  "Ngày trước": "Previous day",
  "Ngày sau": "Next day",
  "Về hôm nay": "Back to today",
  "Trước": "Previous",
  "Sau": "Next",
  "Đóng": "Close",
  "Huỷ": "Cancel",
  "Hủy": "Cancel",
  "Lưu": "Save",
  "Lưu thay đổi": "Save changes",
  "Xoá": "Delete",
  "Xóa": "Delete",
  "Sửa": "Edit",
  "Thêm": "Add",
  "Tìm kiếm": "Search",
  "Tất cả": "All",
  "Trạng thái": "Status",
  "Ghi chú": "Note",
  "Ngày": "Date",
  "Line": "Line",
  "Leader": "Leader",
  "Nhân sự": "Headcount",
  "Định biên": "Headcount",
  "Toàn nhà máy": "Whole factory",
  "Có mặt": "Present",
  "Vắng": "Absent",
  "Nghỉ": "Leave",
  "Nghỉ phép": "Leave",
  "Chưa xác nhận": "Unconfirmed",
  "Đang làm": "Active",
  "Đã nghỉ": "Inactive",
  "Mới": "New",
  "Đã chốt": "Finalized",
  "Bản nháp": "Draft",
  "Chưa điểm danh": "Not started",
  "Thiếu người": "Under headcount",
  "Đủ định biên": "At headcount",
  "Dư tiềm năng": "Potential surplus",
  "Chưa chốt": "Not finalized",

  // Login / password
  "Đăng nhập vận hành": "Operations sign in",
  "Dùng tài khoản Leader hoặc quản trị viên do nhà máy cấp. Phiên đăng nhập kéo dài 8 giờ.":
    "Use a Leader or administrator account issued by the factory. Sessions last 8 hours.",
  "Email hoặc tên đăng nhập": "Email or username",
  "Mật khẩu": "Password",
  "Nhập mật khẩu": "Enter password",
  "Đăng nhập": "Sign in",
  "Đang đăng nhập…": "Signing in…",
  "Bạn là nhân viên?": "Are you an employee?",
  "Kiểm tra OT hôm nay và đăng ký làm thêm — không cần đăng nhập.":
    "Check today's OT and register for extra hours — no sign-in needed.",
  "Đổi mật khẩu lần đầu": "Change your initial password",
  "Tài khoản dùng mật khẩu mặc định. Đổi mật khẩu để bảo vệ dữ liệu line.":
    "This account still uses the default password. Change it to protect line data.",
  "Đăng nhập:": "Signed in as:",
  "Mật khẩu mới": "New password",
  "Nhập lại mật khẩu": "Confirm password",
  "Nhập lại mật khẩu mới": "Re-enter new password",
  "Ít nhất 8 ký tự": "At least 8 characters",
  "Đổi mật khẩu và tiếp tục": "Change password and continue",
  "Đang cập nhật…": "Updating…",
  "Không dùng lại mật khẩu mặc định.": "Do not reuse the default password.",
  "Mật khẩu xác nhận chưa khớp.": "Passwords do not match.",

  // Admin console
  "Admin console": "Admin console",
  "Toàn cảnh nhân sự nhà máy": "Factory workforce overview",
  "Tổng nhân sự": "Total workforce",
  "Vắng / nghỉ": "Absent / leave",
  "% đã điểm danh": "% attendance",
  "vắng": "absent",
  "nghỉ": "leave",
  "người đang nhận": "receiving support",
  "Định biên theo line": "Headcount by line",
  "Nhân sự hiện tại so với định biên từng line.":
    "Current workforce versus headcount for each line.",
  "Thực tế": "Actual",
  "Trạng thái điểm danh": "Attendance status",
  "Tổng hợp các phiên đã chốt trong ngày.":
    "Summary of finalized sessions for the day.",
  "có mặt": "present",
  "Quản lý tài khoản": "Manage accounts",
  "Admin, Leader, mật khẩu": "Admin, Leader, passwords",
  "Ca & giờ công bố OT": "Shift & OT release time",
  "Ngày / đêm, mốc công bố": "Day / night, release time",
  "Thông tin line": "Line information",
  "Mã, tên, định biên": "Code, name, headcount",
  "Báo cáo & Excel": "Reports & Excel",
  "Điểm danh, tổng hợp OT": "Attendance, OT summary",
  "Tình hình từng line": "Line status",
  "Số liệu từ phiên điểm danh đã chốt.":
    "Figures from finalized attendance sessions.",
  "Mở điểm danh": "Open attendance",
  "Phiên": "Session",
  "Phiên vừa chốt": "Recently finalized",
  "Cập nhật gần nhất từ các line.": "Latest updates from the lines.",
  "Chưa có phiên nào được chốt.": "No session has been finalized yet.",
  "yêu cầu chờ xử lý": "pending requests",

  // Shift settings
  "Ca đang áp dụng": "Current shift",
  "Chỉ Admin được chuyển đổi toàn hệ thống.":
    "Only Admin can switch the whole system.",
  "Ca ngày": "Day shift",
  "Ca đêm": "Night shift",
  "Đang áp dụng": "Active",
  "Chuyển sang ca đêm": "Switch to night shift",
  "Chuyển sang ca ngày": "Switch to day shift",
  "Ca sản xuất ban ngày, OT sau khi hết ca.":
    "Day production shift; OT runs after the shift.",
  "Ca đêm qua ngày; OT chạy trước khi vào ca lúc 22:00.":
    "Night shift crosses midnight; OT runs before the 22:00 start.",
  "Giờ công bố OT": "OT release time",
  "Trước giờ này, cổng nhân viên chỉ hiện đếm ngược; đúng giờ mới hiện OT và mở đăng ký.":
    "Before this time, the employee portal shows only a countdown; OT and registration open at the release time.",
  "Lưu giờ công bố": "Save release time",
  "Khi đổi ca, giờ bắt đầu OT của các kế hoạch hôm nay được cập nhật theo ca mới và OT tự động được đồng bộ. Giờ chấm công đã ghi trước đó không bị sửa.":
    "Switching the shift updates today's OT plan start times and syncs automatic OT. Previously recorded attendance times are not changed.",

  // Attendance / common
  "Production line": "Production line",
  "Danh sách nhân viên": "Employee list",
  "Tìm mã hoặc tên nhân viên": "Search code or employee name",
  "Lưu nháp": "Save draft",
  "Chốt điểm danh": "Finalize attendance",
  "Mở lại để sửa": "Reopen to edit",
  "Lịch sử thay đổi": "Change history",
  "Có thay đổi chưa lưu.": "Unsaved changes.",
  "Đang lưu bản nháp…": "Saving draft…",
  "Đã lưu nháp": "Draft saved",
  "Còn": "Remaining",
  "nhân viên chưa xác nhận.": "employees unconfirmed.",
  "Đang lưu": "Saving",
  "Đã lưu ngoại tuyến": "Saved offline",
  "Sẽ tự đồng bộ khi có mạng.": "Will sync when online.",
  "Bản nháp đã lưu.": "Draft saved.",
  "Trang": "Page",
  "Hiển thị": "Showing",
  "nhân viên": "employees",
  "Thêm nhân viên": "Add employee",
  "Tìm mã hoặc tên": "Search code or name",
  "Tất cả line": "All lines",
  "Ngày vào làm": "Join date",
  "Trạm": "Station",
  "Chọn skill": "Choose skill",
  "Nhập trạm...": "Enter station...",
  "Chưa có nhân viên phù hợp": "No matching employees",
  "Thử đổi bộ lọc hoặc từ khoá tìm kiếm.":
    "Try changing the filter or search term.",
  "Xoá bộ lọc": "Clear filters",
  "Sửa hồ sơ nhân viên": "Edit employee",
  "Thêm nhân viên đầu tiên": "Add the first employee",

  // Employee portal
  "Cổng thông tin OT · Nhân viên": "OT portal · Employees",
  "Cổng nhân viên": "Employee portal",
  "Kiểm tra OT hôm nay": "Check today's OT",
  "Mã nhân viên": "Employee code",
  "Xem OT hôm nay": "View today's OT",
  "Chấm công": "Attendance",
  "Giờ vào hôm nay": "Check-in today",
  "Giờ ra hôm nay": "Check-out today",
  "Lịch sử chấm công gần đây": "Recent attendance",
  "Chưa tới giờ công bố": "Not released yet",
  "Bạn đã có OT hôm nay": "You have OT today",
  "Gửi đăng ký": "Submit registration",
  "Huỷ đăng ký": "Cancel registration",
  "Đổi": "Change",
  "Đang kiểm tra…": "Checking…",
  "Không cần đăng nhập.": "No sign-in required.",
  "Xác nhận nhân viên": "Employee verification",
  "Nhập mã nhân viên để xem OT của line mình và giờ chấm công. Không cần mật khẩu.":
    "Enter your employee code to see your line's OT and attendance. No password needed.",
  "Hệ thống chỉ trả thông tin của đúng nhân viên khớp mã, không hiển thị danh sách nhân viên.":
    "The system only returns the employee matching the code; it never lists employees.",
  "Cổng thông tin OT nội bộ · GMT+7": "Internal OT portal · GMT+7",
  "Đã có OT": "OT confirmed",
  "Không cần đăng ký thêm.": "No extra registration needed.",
  ". Không cần đăng ký thêm.": ". No extra registration needed.",
  "Line Control · Cổng thông tin OT nội bộ · GMT+7":
    "Line Control · Internal OT portal · GMT+7",
  "Chạy bù lô": "Make-up run",
  "Trước giờ giao.": "before delivery.",
  "· công bố lúc": "· released at",
  "· công bố OT lúc": "· OT released at",
  "line đang thiếu người.": "lines under headcount.",
  ". Trang tự cập nhật khi tới giờ.": ". The page refreshes at release time.",

  // QR
  "Quét QR để kiểm tra OT": "Scan to check OT",
  "Mở thẳng cổng nhân viên · không cần đăng nhập · chỉ nhập mã nhân viên.":
    "Opens the employee portal directly · no sign-in · just enter the employee code.",
  "In mã QR": "Print QR",
  "Dán tại bảng tin line hoặc khu vực vào ca.":
    "Post at the line board or shift entrance.",
  "Mã QR cổng nhân viên": "Employee portal QR",
};

const DYNAMIC: { pattern: RegExp; replacement: (...groups: string[]) => string }[] = [
  { pattern: /^(\d+) line$/, replacement: (n) => `${n} line${n === "1" ? "" : "s"}` },
  { pattern: /^(\d+) line đang thiếu người\.$/, replacement: (n) => `${n} line${n === "1" ? "" : "s"} under headcount.` },
  { pattern: /^(\d+) yêu cầu chờ xử lý$/, replacement: (n) => `${n} pending request${n === "1" ? "" : "s"}` },
  { pattern: /^(\d+) vắng · (\d+) nghỉ$/, replacement: (a, b) => `${a} absent · ${b} leave` },
  { pattern: /^(\d+)% đã điểm danh$/, replacement: (n) => `${n}% attendance` },
  { pattern: /^(\d+) người đang nhận$/, replacement: (n) => `${n} receiving support` },
  { pattern: /^Định biên (\d+)$/, replacement: (n) => `Headcount ${n}` },
  { pattern: /^Định biên (\d+) người$/, replacement: (n) => `Headcount ${n}` },
  { pattern: /^Hiển thị (\d+)[–-](\d+) \/ (\d+) nhân viên$/, replacement: (a, b, c) => `Showing ${a}–${b} / ${c} employees` },
  { pattern: /^Trang (\d+)\/(\d+)$/, replacement: (a, b) => `Page ${a}/${b}` },
  { pattern: /^Còn (\d+) nhân viên chưa xác nhận\.$/, replacement: (n) => `${n} employees unconfirmed.` },
  { pattern: /^Hôm nay · (.+)$/, replacement: (date) => `Today · ${date}` },
  { pattern: /^Hôm nay (.+)$/, replacement: (date) => `Today ${date}` },
  {
    pattern: /^(.+) · công bố lúc (.+)\. Trang tự cập nhật khi tới giờ\.$/,
    replacement: (shift, time) => `${shift} · released at ${time}. The page refreshes at release time.`,
  },
  {
    pattern: /^(.+) · công bố OT lúc (.+) · (\d+) line đang thiếu người\.$/,
    replacement: (shift, time, count) =>
      `${shift} · OT released at ${time} · ${count} line${count === "1" ? "" : "s"} under headcount.`,
  },
  { pattern: /^Line (.+) có OT hôm nay$/, replacement: (line) => `Line ${line} has OT today` },
  { pattern: /^Line (.+)\. Không cần đăng ký thêm\.$/, replacement: (line) => `Line ${line}. No extra registration needed.` },
  {
    pattern: /^Thông tin OT sẽ có lúc (.+) \(GMT\+7\)\. Bạn không cần đăng nhập\.$/,
    replacement: (time) => `OT information will be available at ${time} (GMT+7). No sign-in required.`,
  },
  {
    pattern: /^Nếu line của bạn không có OT, mục đăng ký OT sẽ mở sau (.+)\.$/,
    replacement: (time) => `If your line has no OT, OT registration opens after ${time}.`,
  },
  { pattern: /^(\d+) giờ$/, replacement: (hours) => `${hours} hours` },
  { pattern: /^(\d+) giờ (\d+) phút$/, replacement: (hours, minutes) => `${hours} hours ${minutes} minutes` },
];

export function translatePhrase(input: string): string | null {
  const direct = EN_TRANSLATIONS[input];
  if (direct) return direct;

  for (const item of DYNAMIC) {
    const match = input.match(item.pattern);
    if (match) return item.replacement(...match.slice(1));
  }

  return null;
}
