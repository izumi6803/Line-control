import { z } from "zod";
import { isDateOnly, parseDateOnly, timeToMinutes } from "@/lib/date";

const dateOnly = z
  .string()
  .refine((value) => isDateOnly(value), "Ngày phải có định dạng YYYY-MM-DD.");

const uuid = z.string().uuid("Mã định danh không hợp lệ.");

const loginIdentifier = z
  .string()
  .trim()
  .min(1, "Chưa nhập tên đăng nhập hoặc email.")
  .max(160, "Tên đăng nhập/email quá dài.");

export const loginSchema = z
  .object({
    identifier: loginIdentifier.optional(),
    // Kept for backward-compatible clients and test scripts.
    email: loginIdentifier.optional(),
    password: z.string().min(1, "Chưa nhập mật khẩu."),
  })
  .refine((value) => Boolean(value.identifier || value.email), {
    path: ["identifier"],
    message: "Chưa nhập tên đăng nhập hoặc email.",
  });

export const changePasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "Mật khẩu mới cần ít nhất 8 ký tự.")
    .max(72, "Mật khẩu tối đa 72 ký tự.")
    .refine((value) => value !== "12345678", "Không dùng lại mật khẩu mặc định."),
});

export const employeeCreateSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, "Mã nhân viên cần ít nhất 2 ký tự.")
    .max(30, "Mã nhân viên tối đa 30 ký tự.")
    .regex(/^[A-Za-z0-9._-]+$/, "Mã nhân viên chỉ dùng chữ, số, dấu chấm, gạch."),
  fullName: z.string().trim().min(2, "Chưa nhập họ tên.").max(120, "Họ tên tối đa 120 ký tự."),
  homeLineId: uuid,
  joinDate: dateOnly,
  status: z.enum(["NEW", "ACTIVE", "INACTIVE"]).default("NEW"),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").optional().or(z.literal("")),
  station: z.string().trim().max(80, "Trạm tối đa 80 ký tự.").optional().or(z.literal("")),
  skillId: uuid.nullable().optional(),
});

export const employeeUpdateSchema = employeeCreateSchema.partial();

export const attendanceSaveSchema = z.object({
  records: z
    .array(
      z.object({
        employeeId: uuid,
        status: z.enum(["PRESENT", "ABSENT", "LEAVE", "UNKNOWN"]),
        note: z.string().trim().max(300).optional().or(z.literal("")),
      }),
    )
    .min(1, "Chưa có nhân viên nào để lưu."),
});

export const sessionActionSchema = z.object({
  action: z.enum(["complete", "reopen"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const sessionHeadcountSchema = z.object({
  requiredHeadcount: z
    .number({ message: "Định biên phải là số." })
    .int("Định biên phải là số nguyên.")
    .min(1, "Định biên tối thiểu 1 người.")
    .max(5000, "Định biên tối đa 5000 người."),
});

export const poolPushSchema = z.object({
  date: dateOnly,
  employeeIds: z
    .array(uuid)
    .min(1, "Chọn ít nhất một nhân viên để đưa vào danh sách hỗ trợ.")
    .max(200, "Tối đa 200 nhân viên mỗi lần."),
});

export const poolAssignSchema = z.object({
  date: dateOnly,
  entryId: uuid,
  targetLineId: uuid,
});

export const poolReturnSchema = z.object({
  date: dateOnly,
  entryId: uuid,
});

export const poolCoordinatorSchema = z.object({
  userId: uuid,
});

export const transferCreateSchema = z
  .object({
    requestingLineId: uuid.optional(),
    providingLineId: uuid,
    mode: z.enum(["COUNT", "SPECIFIC"]),
    requestedCount: z.coerce.number().int().min(1).max(100).optional(),
    employeeIds: z.array(uuid).default([]),
    startDate: dateOnly,
    endDate: dateOnly,
    reason: z.string().trim().min(5, "Lý do cần ít nhất 5 ký tự.").max(500),
    note: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .superRefine((input, ctx) => {
    if (parseDateOnly(input.endDate) < parseDateOnly(input.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.",
      });
    }
    if (input.mode === "COUNT" && !input.requestedCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["requestedCount"],
        message: "Nhập số lượng nhân viên cần mượn.",
      });
    }
    if (input.mode === "SPECIFIC" && input.employeeIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["employeeIds"],
        message: "Chọn ít nhất một nhân viên cụ thể.",
      });
    }
  });

export const transferDecisionSchema = z.object({
  action: z.enum(["approve", "reject", "cancel", "complete"]),
  employeeIds: z.array(uuid).optional(),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const overtimeSaveSchema = z
  .object({
    id: uuid.optional(),
    employeeId: uuid,
    otDate: dateOnly,
    actualLineId: uuid,
    startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ bắt đầu chưa đúng định dạng HH:mm."),
    endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ kết thúc chưa đúng định dạng HH:mm."),
    note: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .superRefine((input, ctx) => {
    const start = timeToMinutes(input.startTime);
    const end = timeToMinutes(input.endTime);
    if (start === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startTime"], message: "Giờ bắt đầu không hợp lệ." });
    }
    if (end === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endTime"], message: "Giờ kết thúc không hợp lệ." });
    }
    if (start !== null && end !== null && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  });

export const otPlanSchema = z.object({
  lineId: uuid,
  plannedMinutes: z.coerce
    .number()
    .int("Số phút OT phải là số nguyên.")
    .min(0, "Số phút OT không được âm.")
    .max(720, "OT tối đa 12 giờ mỗi ngày."),
  startMinute: z.coerce
    .number()
    .int("Giờ bắt đầu OT không hợp lệ.")
    .min(0, "Giờ bắt đầu OT không hợp lệ.")
    .max(1439, "Giờ bắt đầu OT không hợp lệ."),
  note: z.string().trim().max(300, "Ghi chú tối đa 300 ký tự.").optional().or(z.literal("")),
});

export const otRegisterSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Chưa nhập mã nhân viên.")
    .max(30),
  hours: z.coerce
    .number()
    .min(0.5, "OT tối thiểu 30 phút.")
    .max(8, "OT tối đa 8 giờ.")
    .refine((value) => Number.isInteger(value * 2), "Số giờ OT theo bước 0,5."),
  note: z.string().trim().max(300, "Ghi chú tối đa 300 ký tự.").optional().or(z.literal("")),
});

export const otIdentitySchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Chưa nhập mã nhân viên.")
    .max(30),
});

export const otAssignSchema = z
  .object({
    actualLineId: uuid,
    startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ bắt đầu chưa đúng định dạng HH:mm."),
    endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ kết thúc chưa đúng định dạng HH:mm."),
    note: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .superRefine((input, ctx) => {
    const start = timeToMinutes(input.startTime);
    const end = timeToMinutes(input.endTime);
    if (start === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startTime"], message: "Giờ bắt đầu không hợp lệ." });
    }
    if (end === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endTime"], message: "Giờ kết thúc không hợp lệ." });
    }
    if (start !== null && end !== null && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  });

export const otBorrowCreateSchema = z
  .object({
    homeLineId: uuid,
    requestingLineId: uuid.optional(),
    registrationIds: z.array(uuid).min(1, "Chọn ít nhất một nhân viên.").max(50),
    startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ bắt đầu chưa đúng định dạng HH:mm."),
    endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ kết thúc chưa đúng định dạng HH:mm."),
    note: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .superRefine((input, ctx) => {
    const start = timeToMinutes(input.startTime);
    const end = timeToMinutes(input.endTime);
    if (start === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startTime"], message: "Giờ bắt đầu không hợp lệ." });
    }
    if (end === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endTime"], message: "Giờ kết thúc không hợp lệ." });
    }
    if (start !== null && end !== null && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  });

export const otBorrowDecisionSchema = z.object({
  action: z.enum(["approve", "reject", "cancel"]),
  note: z.string().trim().max(300).optional().or(z.literal("")),
});

export const otAssignGroupSchema = z
  .object({
    homeLineId: uuid,
    actualLineId: uuid,
    count: z.coerce.number().int().min(1, "Số người nhận phải từ 1.").max(200),
    startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ bắt đầu chưa đúng định dạng HH:mm."),
    endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Giờ kết thúc chưa đúng định dạng HH:mm."),
    note: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .superRefine((input, ctx) => {
    const start = timeToMinutes(input.startTime);
    const end = timeToMinutes(input.endTime);
    if (start === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startTime"], message: "Giờ bắt đầu không hợp lệ." });
    }
    if (end === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endTime"], message: "Giờ kết thúc không hợp lệ." });
    }
    if (start !== null && end !== null && end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    }
  });

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(5).max(500),
  }),
});

export const shiftModeSchema = z
  .object({
    mode: z.enum(["DAY", "NIGHT"]).optional(),
    dayReleaseMinute: z.number().int().min(0).max(1439).optional(),
    nightReleaseMinute: z.number().int().min(0).max(1439).optional(),
  })
  .refine(
    (value) =>
      Boolean(value.mode) ||
      (value.dayReleaseMinute !== undefined && value.nightReleaseMinute !== undefined),
    { message: "Cần chọn ca hoặc nhập đủ giờ công bố OT ngày/đêm." },
  );

export const lineSchema = z.object({
  id: uuid.optional(),
  code: z
    .string()
    .trim()
    .min(2, "Mã line cần ít nhất 2 ký tự.")
    .max(20, "Mã line tối đa 20 ký tự.")
    .regex(/^[A-Za-z0-9-]+$/, "Mã line chỉ dùng chữ, số và gạch nối."),
  name: z.string().trim().min(3, "Chưa nhập tên line.").max(120, "Tên line tối đa 120 ký tự."),
  requiredHeadcount: z.coerce.number().int().min(0, "Định biên không được âm.").max(500),
  isActive: z.boolean().default(true),
});

export const userCreateSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Email chưa đúng định dạng."),
    fullName: z.string().trim().min(2, "Chưa nhập họ tên.").max(120),
    password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(100),
    role: z.enum(["ADMIN", "LEADER"]),
    lineId: uuid.nullable().optional(),
  })
  .superRefine((input, ctx) => {
    if (input.role === "LEADER" && !input.lineId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["lineId"],
        message: "Leader phải được gán một production line.",
      });
    }
  });

export const userUpdateSchema = z.object({
  id: uuid,
  fullName: z.string().trim().min(2, "Chưa nhập họ tên.").max(120),
  lineId: uuid.nullable().optional(),
  isActive: z.boolean(),
  password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(100).optional().or(z.literal("")),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type EmployeeCreateInput = z.infer<typeof employeeCreateSchema>;
export type TransferCreateInput = z.infer<typeof transferCreateSchema>;
export type OvertimeSaveInput = z.infer<typeof overtimeSaveSchema>;
export type LineInput = z.infer<typeof lineSchema>;
export type UserCreateInput = z.infer<typeof userCreateSchema>;
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;
