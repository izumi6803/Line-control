import {
  AttendanceSessionStatus,
  AttendanceStatus,
  EmployeeStatus,
  OtRecordSource,
  OtRegistrationStatus,
  PrismaClient,
  TransferItemStatus,
  TransferStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import { addDays, dateOnlyString, todayDateOnly } from "../src/lib/date";
import { SYSTEM_SETTING_ID } from "../src/lib/shift";

const prisma = new PrismaClient();

type SeedData = {
  source: string;
  lines: {
    code: string;
    name: string;
    leaderName: string;
    requiredHeadcount: number;
    employees: { code: string; name: string }[];
  }[];
  skills: string[];
};

const realDataPath =
  process.env.SEED_DATA_PATH ?? path.resolve(process.cwd(), "prisma/data/seed-data.json");
const exampleDataPath = path.resolve(process.cwd(), "prisma/data/seed-data.example.json");
const seedDataPath = fs.existsSync(realDataPath) ? realDataPath : exampleDataPath;
if (!fs.existsSync(seedDataPath)) {
  throw new Error(
    "Không tìm thấy dữ liệu seed. Đặt SEED_DATA_PATH hoặc thêm prisma/data/seed-data.json.",
  );
}
const seedData = JSON.parse(fs.readFileSync(seedDataPath, "utf8")) as SeedData;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20261212);
const today = todayDateOnly();

function workdaysBefore(date: Date, count: number, includeToday: boolean): Date[] {
  const out: Date[] = [];
  let cursor = includeToday ? date : addDays(date, -1);
  while (out.length < count) {
    if (cursor.getUTCDay() !== 0) out.push(cursor);
    cursor = addDays(cursor, -1);
  }
  return out.reverse();
}

function pickAttendanceStatus(draft: boolean, forcePresent = false): AttendanceStatus {
  if (forcePresent) return AttendanceStatus.PRESENT;
  const roll = random();
  if (draft) {
    if (roll < 0.55) return AttendanceStatus.PRESENT;
    if (roll < 0.65) return AttendanceStatus.ABSENT;
    if (roll < 0.75) return AttendanceStatus.LEAVE;
    return AttendanceStatus.UNKNOWN;
  }
  if (roll < 0.9) return AttendanceStatus.PRESENT;
  if (roll < 0.95) return AttendanceStatus.ABSENT;
  if (roll < 0.98) return AttendanceStatus.LEAVE;
  return AttendanceStatus.PRESENT;
}

async function main() {
  console.log("Đang xoá dữ liệu cũ…");
  await prisma.auditLog.deleteMany();
  await prisma.systemSetting.deleteMany();
  await prisma.otBorrowItem.deleteMany();
  await prisma.otBorrowRequest.deleteMany();
  await prisma.otRegistration.deleteMany();
  await prisma.otRecord.deleteMany();
  await prisma.dailyOtPlan.deleteMany();
  await prisma.transferItem.deleteMany();
  await prisma.transferRequest.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.manpowerPoolEntry.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.user.deleteMany();
  await prisma.productionLine.deleteMany();
  await prisma.skill.deleteMany();

  const passwordLeader = await bcrypt.hash(
    process.env.SEED_LEADER_PASSWORD ?? "12345678",
    10,
  );
  const passwordAdmin = await bcrypt.hash(
    process.env.SEED_ADMIN_PASSWORD ?? "ChangeMeAdmin!123",
    10,
  );
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
  const adminUsername = process.env.SEED_ADMIN_USERNAME ?? "admin";

  console.log("Tạo line và tài khoản Leader…");
  const lineByCode = new Map<string, { id: string; code: string; name: string; requiredHeadcount: number }>();
  const leaderByLine = new Map<string, { id: string; fullName: string }>();

  for (const definition of seedData.lines) {
    const line = await prisma.productionLine.create({
      data: {
        code: definition.code,
        name: definition.name,
        requiredHeadcount: definition.requiredHeadcount,
      },
    });
    lineByCode.set(definition.code, line);

    const leader = await prisma.user.create({
      data: {
        email: `leader.${definition.code.toLowerCase()}@linecontrol.vn`,
        username: `leader.${definition.code.toLowerCase()}`,
        fullName: `Leader ${definition.leaderName}`,
        passwordHash: passwordLeader,
        role: "LEADER",
        lineId: line.id,
        mustChangePassword: true,
      },
    });
    leaderByLine.set(definition.code, leader);
  }

  await prisma.user.create({
    data: {
      email: adminEmail,
      username: adminUsername,
      fullName: "Admin",
      passwordHash: passwordAdmin,
      role: "ADMIN",
      mustChangePassword: false,
    },
  });

  await prisma.systemSetting.create({
    data: { id: SYSTEM_SETTING_ID, shiftMode: "DAY" },
  });

  console.log("Tạo skill…");
  const skills = [];
  for (const [index, name] of seedData.skills.entries()) {
    skills.push(
      await prisma.skill.create({
        data: { name, sortOrder: index },
      }),
    );
  }

  console.log("Tạo 252 nhân viên…");
  const employeeRows = [];
  let employeeIndex = 0;
  for (const definition of seedData.lines) {
    const line = lineByCode.get(definition.code)!;
    for (const employee of definition.employees) {
      employeeRows.push({
        employeeCode: employee.code,
        fullName: employee.name,
        homeLineId: line.id,
        joinDate: addDays(today, -(180 + (employeeIndex % 900))),
        status: EmployeeStatus.ACTIVE,
        station: employeeIndex % 5 === 0 ? `Trạm ${(employeeIndex % 6) + 1}` : null,
        skillId: employeeIndex % 3 === 0 ? skills[employeeIndex % skills.length].id : null,
      });
      employeeIndex += 1;
    }
  }
  await prisma.employee.createMany({ data: employeeRows });

  const employees = await prisma.employee.findMany({
    include: { homeLine: { select: { code: true } } },
  });
  const employeesByLine = new Map<string, typeof employees>();
  for (const employee of employees) {
    const code = employee.homeLine.code;
    const list = employeesByLine.get(code) ?? [];
    list.push(employee);
    employeesByLine.set(code, list);
  }
  const employeeByCode = new Map(employees.map((employee) => [employee.employeeCode, employee]));

  // Make the demo OT registrants show a real skill in the borrow-request UI.
  for (const [employeeCode, skillName] of [
    ["DEMO-05001", "Hàn"],
    ["DEMO-02001", "Đóng gói"],
    ["DEMO-06001", "Lắp ráp"],
  ] as const) {
    const skill = skills.find((row) => row.name === skillName);
    if (skill) {
      await prisma.employee.update({
        where: { employeeCode },
        data: { skillId: skill.id },
      });
    }
  }

  console.log("Tạo yêu cầu điều phối…");
  const troLeader = leaderByLine.get("TRO")!;
  const thoLeader = leaderByLine.get("THO")!;
  const trinhLeader = leaderByLine.get("TRINH")!;
  const ngauLeader = leaderByLine.get("NGAU")!;
  const khoaLeader = leaderByLine.get("KHOA")!;
  const hieuLeader = leaderByLine.get("HIEU")!;

  const thoEmployees = employeesByLine.get("THO") ?? [];
  const borrowed = thoEmployees.slice(-2);
  const borrowedIds = new Set(borrowed.map((employee) => employee.id));

  const approvedStart = today;
  const approvedEnd = today;

  const approvedTransfer = await prisma.transferRequest.create({
    data: {
      requestingLineId: lineByCode.get("TRO")!.id,
      providingLineId: lineByCode.get("THO")!.id,
      requestedById: troLeader.id,
      decidedById: thoLeader.id,
      status: TransferStatus.APPROVED,
      reason: "Line Trổ thiếu 2 người cho công đoạn lắp ráp, cần hỗ trợ trong 3 ngày.",
      startDate: approvedStart,
      endDate: approvedEnd,
      requestedCount: 2,
      decidedAt: new Date(approvedStart.getTime() + 26 * 60 * 60 * 1000),
      items: {
        create: borrowed.map((employee) => ({
          employeeId: employee.id,
          status: TransferItemStatus.ACTIVE,
          assignedAt: new Date(approvedStart.getTime() + 26 * 60 * 60 * 1000),
        })),
      },
    },
  });

  await prisma.transferRequest.create({
    data: {
      requestingLineId: lineByCode.get("KHOA")!.id,
      providingLineId: lineByCode.get("HIEU")!.id,
      requestedById: khoaLeader.id,
      status: TransferStatus.PENDING,
      reason: "Cần thêm 1 người kiểm tra ngoại quan vào ngày mai.",
      startDate: addDays(today, 1),
      endDate: addDays(today, 1),
      requestedCount: 1,
    },
  });

  await prisma.transferRequest.create({
    data: {
      requestingLineId: lineByCode.get("NGAU")!.id,
      providingLineId: lineByCode.get("TRO")!.id,
      requestedById: ngauLeader.id,
      decidedById: troLeader.id,
      status: TransferStatus.REJECTED,
      reason: "Cần người bốc xếp cho lô hàng gấp.",
      startDate: addDays(today, -3),
      endDate: addDays(today, -3),
      requestedCount: 2,
      note: "Line Trổ đang chạy đủ định biên, không thể tách người.",
      decidedAt: addDays(today, -4),
    },
  });

  const historicalStart = addDays(today, -15);
  const historicalEnd = historicalStart;
  const hieuEmployees = employeesByLine.get("HIEU") ?? [];
  await prisma.transferRequest.create({
    data: {
      requestingLineId: lineByCode.get("TRINH")!.id,
      providingLineId: lineByCode.get("HIEU")!.id,
      requestedById: trinhLeader.id,
      decidedById: hieuLeader.id,
      status: TransferStatus.COMPLETED,
      reason: "Hỗ trợ hoàn thiện bề mặt cho lô hàng xuất khẩu.",
      startDate: historicalStart,
      endDate: historicalEnd,
      requestedCount: 2,
      decidedAt: addDays(today, -16),
      completedAt: addDays(today, -11),
      items: {
        create: hieuEmployees.slice(0, 2).map((employee) => ({
          employeeId: employee.id,
          status: TransferItemStatus.RETURNED,
          assignedAt: addDays(today, -16),
          returnedAt: addDays(today, -11),
        })),
      },
    },
  });

  const loans = [
    {
      fromLineId: lineByCode.get("THO")!.id,
      toLineId: lineByCode.get("TRO")!.id,
      start: approvedStart,
      end: approvedEnd,
      employeeIds: borrowed.map((employee) => employee.id),
    },
  ];

  function loanFor(employeeId: string, date: Date) {
    return loans.find(
      (loan) =>
        loan.start.getTime() <= date.getTime() &&
        loan.end.getTime() >= date.getTime() &&
        loan.employeeIds.includes(employeeId),
    );
  }

  console.log("Tạo kế hoạch OT hôm nay…");
  const planDefs: Record<string, { minutes: number; start: number; note: string | null }> = {
    TRO: { minutes: 120, start: 840, note: "Chạy bù lô TRO-2212 trước giờ giao." },
    THO: { minutes: 0, start: 840, note: null },
    TRINH: { minutes: 240, start: 840, note: "Hoàn thiện lô xuất khẩu, OT 4 giờ." },
    NGAU: { minutes: 0, start: 840, note: null },
    KHOA: { minutes: 0, start: 840, note: null },
    HIEU: { minutes: 0, start: 840, note: null },
  };

  const plans = new Map<string, { plannedMinutes: number; startMinute: number }>();
  for (const [code, definition] of Object.entries(planDefs)) {
    await prisma.dailyOtPlan.create({
      data: {
        lineId: lineByCode.get(code)!.id,
        workDate: today,
        plannedMinutes: definition.minutes,
        startMinute: definition.start,
        note: definition.note,
        updatedById: leaderByLine.get(code)!.id,
      },
    });
    plans.set(code, { plannedMinutes: definition.minutes, startMinute: definition.start });
  }

  console.log("Tạo phiên điểm danh 7 ngày gần nhất…");
  const pastDates = workdaysBefore(today, 6, false);
  const allDates = [...pastDates, today];
  const noSessionToday = new Set(["KHOA", "HIEU"]);

  for (const date of allDates) {
    const isToday = date.getTime() === today.getTime();

    for (const definition of seedData.lines) {
      const line = lineByCode.get(definition.code)!;
      if (isToday && noSessionToday.has(definition.code)) continue;

      const isDraft = isToday && definition.code === "NGAU";
      const leader = leaderByLine.get(definition.code)!;

      const homeEmployees = (employeesByLine.get(definition.code) ?? []).filter(
        (employee) => !loanFor(employee.id, date),
      );
      const borrowedIn = employees.filter((employee) => loanFor(employee.id, date)?.toLineId === line.id);

      const roster = [...homeEmployees, ...borrowedIn];
      if (roster.length === 0) continue;

      const completedAt = isDraft ? null : new Date(date.getTime() + 90 * 60 * 1000);
      const session = await prisma.attendanceSession.create({
        data: {
          lineId: line.id,
          workDate: date,
          status: isDraft ? AttendanceSessionStatus.DRAFT : AttendanceSessionStatus.COMPLETED,
          completedAt,
          completedById: isDraft ? null : leader.id,
        },
      });

      const records = roster.map((employee, index) => {
        const forcePresent =
          isToday &&
          (definition.code === "TRO" || definition.code === "TRINH") &&
          index === 0;
        const status = pickAttendanceStatus(isDraft, forcePresent);
        const checkInMinute =
          status === AttendanceStatus.PRESENT ? 7 * 60 + 45 + Math.floor(random() * 20) : null;
        const checkOutMinute =
          status === AttendanceStatus.PRESENT ? 17 * 60 - 5 + Math.floor(random() * 12) : null;
        return {
          sessionId: session.id,
          employeeId: employee.id,
          status,
          checkInMinute,
          checkOutMinute,
          note: status === AttendanceStatus.LEAVE ? "Nghỉ phép đã báo trước" : null,
          updatedById: leader.id,
        };
      });

      await prisma.attendanceRecord.createMany({ data: records });

      if (!isDraft) {
        await prisma.auditLog.create({
          data: {
            actorId: leader.id,
            action: "ATTENDANCE_COMPLETED",
            entityType: "ATTENDANCE_SESSION",
            entityId: session.id,
            lineId: line.id,
            sessionId: session.id,
            metadata: {
              lineCode: definition.code,
              workDate: dateOnlyString(date),
              headcount: roster.length,
            },
          },
        });
      }
    }
  }

  console.log("Tự động tạo OT theo lịch line cho nhân viên có mặt…");
  for (const code of ["TRO", "TRINH"]) {
    const line = lineByCode.get(code)!;
    const plan = plans.get(code)!;
    const session = await prisma.attendanceSession.findUnique({
      where: { lineId_workDate: { lineId: line.id, workDate: today } },
      include: { records: { where: { status: AttendanceStatus.PRESENT } } },
    });
    if (!session) continue;

    await prisma.otRecord.createMany({
      data: session.records.map((record) => ({
        employeeId: record.employeeId,
        otDate: today,
        actualLineId: line.id,
        startMinute: plan.startMinute,
        endMinute: plan.startMinute + plan.plannedMinutes,
        totalMinutes: plan.plannedMinutes,
        note: "OT tự động theo lịch line.",
        source: OtRecordSource.LINE_PLAN,
        createdById: leaderByLine.get(code)!.id,
      })),
    });
  }

  console.log("Tạo dữ liệu OT lịch sử…");
  const otDates = pastDates.slice(-5);
  const otNotes = [
    "Hoàn tất lô hàng gấp trước giờ giao.",
    "Dọn dẹp và bàn giao ca.",
    "Kiểm tra lại lô lỗi trước khi đóng gói.",
    "Chạy bù công đoạn sơn.",
    "Hỗ trợ kiểm kê cuối ngày.",
  ];

  for (const [dateIndex, date] of otDates.entries()) {
    const picked = new Set<string>();
    for (let slot = 0; slot < 5; slot += 1) {
      let candidate = employees[(dateIndex * 17 + slot * 29) % employees.length];
      let attempts = 0;
      while (picked.has(candidate.id) && attempts < 10) {
        candidate = employees[(dateIndex * 17 + slot * 29 + attempts + 1) % employees.length];
        attempts += 1;
      }
      picked.add(candidate.id);
      const loan = loanFor(candidate.id, date);
      const actualLineId = loan?.toLineId ?? candidate.homeLineId;
      const actualLineCode = loans.find((item) => item.toLineId === actualLineId) ? "TRO" : candidate.homeLine.code;
      const createdBy = leaderByLine.get(actualLineCode) ?? troLeader;
      const startMinute = random() < 0.5 ? 840 : 900;
      const totalMinutes = random() < 0.5 ? 120 : 90;
      await prisma.otRecord.create({
        data: {
          employeeId: candidate.id,
          otDate: date,
          actualLineId,
          startMinute,
          endMinute: startMinute + totalMinutes,
          totalMinutes,
          note: otNotes[Math.floor(random() * otNotes.length)],
          source: OtRecordSource.MANUAL,
          createdById: createdBy.id,
        },
      });
    }
  }

  console.log("Tạo đăng ký OT mẫu…");
  const thoEmployeesNotBorrowed = thoEmployees.filter((employee) => !borrowedIds.has(employee.id));
  const thoEmployee = thoEmployeesNotBorrowed[0];
  const khoaEmployee = (employeesByLine.get("KHOA") ?? [])[0];
  const hieuEmployee = hieuEmployees[0];

  await prisma.otRegistration.createMany({
    data: [
      {
        employeeId: thoEmployee.id,
        workDate: today,
        homeLineId: lineByCode.get("THO")!.id,
        requestedMinutes: 120,
        note: "Muốn làm thêm 2 giờ sau ca để hoàn tất lô.",
        status: OtRegistrationStatus.PENDING,
      },
      {
        employeeId: khoaEmployee.id,
        workDate: today,
        homeLineId: lineByCode.get("KHOA")!.id,
        requestedMinutes: 90,
        note: "Có thể ở lại thêm 1,5 giờ.",
        status: OtRegistrationStatus.PENDING,
      },
    ],
  });

  const assignedOt = await prisma.otRecord.create({
    data: {
      employeeId: hieuEmployee.id,
      otDate: today,
      actualLineId: lineByCode.get("THO")!.id,
      startMinute: 840,
      endMinute: 900,
      totalMinutes: 60,
      note: "OT theo đăng ký, line Thọ nhận hỗ trợ.",
      source: OtRecordSource.REGISTRATION,
      createdById: thoLeader.id,
    },
  });

  const assignedRegistration = await prisma.otRegistration.create({
    data: {
      employeeId: hieuEmployee.id,
      workDate: today,
      homeLineId: lineByCode.get("HIEU")!.id,
      requestedMinutes: 60,
      status: OtRegistrationStatus.ASSIGNED,
      assignedLineId: lineByCode.get("THO")!.id,
      assignedById: thoLeader.id,
      assignedAt: new Date(),
      otRecordId: assignedOt.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: thoLeader.id,
      action: "OT_REGISTRATION_ASSIGNED",
      entityType: "OT_REGISTRATION",
      entityId: assignedRegistration.id,
      lineId: lineByCode.get("THO")!.id,
      metadata: { employeeCode: hieuEmployee.employeeCode, minutes: 60 },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: troLeader.id,
      action: "TRANSFER_APPROVED",
      entityType: "TRANSFER_REQUEST",
      entityId: approvedTransfer.id,
      lineId: lineByCode.get("THO")!.id,
      metadata: { employees: borrowed.map((employee) => employee.employeeCode) },
    },
  });

  const counts = {
    lines: seedData.lines.length,
    employees: employees.length,
    skills: skills.length,
    sessions: await prisma.attendanceSession.count(),
    records: await prisma.attendanceRecord.count(),
    transfers: await prisma.transferRequest.count(),
    otPlans: await prisma.dailyOtPlan.count(),
    otRegistrations: await prisma.otRegistration.count(),
    otRecords: await prisma.otRecord.count(),
  };

  console.log("Seed hoàn tất:", counts);
  console.log(`Đăng nhập admin: ${adminEmail} / ${adminUsername}`);
  console.log(
    `Leader mặc định: leader.<line-code> / ${process.env.SEED_LEADER_PASSWORD ?? "12345678"} (bắt buộc đổi lần đầu)`,
  );
  console.log("Ngày demo:", dateOnlyString(today));
  console.log(
    "Mẫu:",
    employeeByCode.get(seedData.lines[0]?.employees[0]?.code ?? "")?.fullName,
    "|",
    thoEmployee.fullName,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
