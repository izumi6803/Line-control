export type Role = "ADMIN" | "LEADER";

export type EmployeeStatus = "NEW" | "ACTIVE" | "INACTIVE";

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LEAVE" | "UNKNOWN";

export type AttendanceSessionStatus = "DRAFT" | "COMPLETED";

export type TransferStatus = "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED" | "CANCELLED";

export type TransferItemStatus = "REQUESTED" | "ACTIVE" | "RETURNED" | "CANCELLED";

export type OtRegistrationStatus = "PENDING" | "ASSIGNED" | "CANCELLED";

export type ManpowerStatus = "SHORTAGE" | "SUFFICIENT" | "POTENTIAL_SURPLUS" | "NO_DATA";

type Meta = { label: string; badge: string; dot: string };

export const attendanceMeta: Record<AttendanceStatus, Meta> = {
  PRESENT: {
    label: "Có mặt",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  ABSENT: {
    label: "Vắng",
    badge: "border-danger/15 bg-danger-soft text-danger",
    dot: "bg-danger",
  },
  LEAVE: {
    label: "Nghỉ phép",
    badge: "border-primary/15 bg-primary-soft text-primary",
    dot: "bg-primary",
  },
  UNKNOWN: {
    label: "Chưa xác nhận",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};

export const employeeStatusMeta: Record<EmployeeStatus, Meta> = {
  NEW: {
    label: "Mới",
    badge: "border-primary/15 bg-primary-soft text-primary",
    dot: "bg-primary",
  },
  ACTIVE: {
    label: "Đang làm",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  INACTIVE: {
    label: "Đã nghỉ",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};

export const sessionStatusMeta: Record<AttendanceSessionStatus, Meta> = {
  DRAFT: {
    label: "Bản nháp",
    badge: "border-warning/20 bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  COMPLETED: {
    label: "Đã chốt",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
};

export const transferStatusMeta: Record<TransferStatus, Meta> = {
  PENDING: {
    label: "Chờ duyệt",
    badge: "border-warning/20 bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  APPROVED: {
    label: "Đã duyệt",
    badge: "border-primary/15 bg-primary-soft text-primary",
    dot: "bg-primary",
  },
  REJECTED: {
    label: "Từ chối",
    badge: "border-danger/15 bg-danger-soft text-danger",
    dot: "bg-danger",
  },
  COMPLETED: {
    label: "Hoàn tất",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  CANCELLED: {
    label: "Đã huỷ",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};

export const manpowerMeta: Record<ManpowerStatus, Meta> = {
  SHORTAGE: {
    label: "Thiếu người",
    badge: "border-danger/15 bg-danger-soft text-danger",
    dot: "bg-danger",
  },
  SUFFICIENT: {
    label: "Đủ người",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  POTENTIAL_SURPLUS: {
    label: "Có thể dư",
    badge: "border-warning/20 bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  NO_DATA: {
    label: "Chưa chốt",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};

export const otRegistrationMeta: Record<OtRegistrationStatus, Meta> = {
  PENDING: {
    label: "Chờ line khác nhận",
    badge: "border-warning/20 bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  ASSIGNED: {
    label: "Đã được nhận OT",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  CANCELLED: {
    label: "Đã huỷ",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};

export const transferItemStatusMeta: Record<TransferItemStatus, Meta> = {
  REQUESTED: {
    label: "Đang xin",
    badge: "border-warning/20 bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  ACTIVE: {
    label: "Đang hỗ trợ",
    badge: "border-primary/15 bg-primary-soft text-primary",
    dot: "bg-primary",
  },
  RETURNED: {
    label: "Đã về line",
    badge: "border-success/15 bg-success-soft text-success",
    dot: "bg-success",
  },
  CANCELLED: {
    label: "Đã huỷ",
    badge: "border-border bg-secondary text-muted",
    dot: "bg-muted",
  },
};
