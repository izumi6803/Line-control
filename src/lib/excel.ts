import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { attendanceMeta, sessionStatusMeta } from "@/lib/labels";
import { displayDate, displayDateTime, formatDuration, minutesToTime, parseDateOnly } from "@/lib/date";
import type { AttendanceReportRow, OtReportRow, OtSummaryRow } from "@/types";

const HEADER_FILL = "FF0E4D64";
const TITLE_COLOR = "FF0E4D64";
const BORDER_COLOR = "FFDDE2DA";
const ZEBRA_FILL = "FFF8F9F6";

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: BORDER_COLOR } },
  left: { style: "thin", color: { argb: BORDER_COLOR } },
  bottom: { style: "thin", color: { argb: BORDER_COLOR } },
  right: { style: "thin", color: { argb: BORDER_COLOR } },
};

function widthOf(value: string): number {
  return Math.max(10, Math.min(34, value.length + 4));
}

function addTitleBlock(
  ws: ExcelJS.Worksheet,
  title: string,
  subtitle: string,
  columnCount: number,
): number {
  ws.mergeCells(1, 1, 1, columnCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 15, color: { argb: TITLE_COLOR } };
  titleCell.alignment = { vertical: "middle" };
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, columnCount);
  const subtitleCell = ws.getCell(2, 1);
  subtitleCell.value = subtitle;
  subtitleCell.font = { size: 10, color: { argb: "FF68716A" } };
  subtitleCell.alignment = { vertical: "middle" };
  ws.getRow(2).height = 18;

  return 4;
}

function addHeaderRow(ws: ExcelJS.Worksheet, rowNumber: number, headers: string[]) {
  const row = ws.getRow(rowNumber);
  row.values = headers;
  row.height = 28;
  row.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    cell.border = thinBorder;
  });
}

function styleDataRow(ws: ExcelJS.Worksheet, rowNumber: number, columnCount: number, zebra: boolean) {
  const row = ws.getRow(rowNumber);
  row.height = 20;
  for (let column = 1; column <= columnCount; column += 1) {
    const cell = row.getCell(column);
    cell.border = thinBorder;
    cell.font = { size: 10, color: { argb: "FF171A18" } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    if (zebra) {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_FILL } };
    }
  }
}

function addFooter(ws: ExcelJS.Worksheet, rowNumber: number, columnCount: number) {
  ws.mergeCells(rowNumber, 1, rowNumber, columnCount);
  const cell = ws.getCell(rowNumber, 1);
  cell.value = `Xuất lúc ${displayDateTime(new Date())} · Line Control · Dữ liệu nội bộ, chỉ dùng cho vận hành.`;
  cell.font = { size: 9, italic: true, color: { argb: "FF8A928B" } };
  cell.alignment = { vertical: "middle" };
}

export async function buildAttendanceWorkbook(options: {
  rows: AttendanceReportRow[];
  from: string;
  to: string;
  lineLabel: string;
  includeDrafts: boolean;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Line Control";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("Diem danh", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  const headers = [
    "Ngày",
    "Mã NV",
    "Họ tên",
    "Line gốc",
    "Line làm việc",
    "Trạng thái",
    "Phiên",
    "Leader",
    "Thời điểm chốt",
    "Ghi chú",
  ];
  const titleRow = addTitleBlock(
    ws,
    "BÁO CÁO ĐIỂM DANH",
    `Từ ${displayDate(parseDateOnly(options.from))} đến ${displayDate(parseDateOnly(options.to))} · ${options.lineLabel}${
      options.includeDrafts ? " · Bao gồm bản nháp" : " · Chỉ phiên đã chốt"
    }`,
    headers.length,
  );
  addHeaderRow(ws, titleRow, headers);

  ws.columns = [
    { width: 11 },
    { width: 13 },
    { width: 26 },
    { width: 11 },
    { width: 24 },
    { width: 13 },
    { width: 12 },
    { width: 22 },
    { width: 18 },
    { width: 28 },
  ];

  options.rows.forEach((row, index) => {
    const rowNumber = titleRow + 1 + index;
    const excelRow = ws.addRow([
      displayDate(row.workDate),
      row.employeeCode,
      row.fullName,
      row.homeLineCode,
      row.lineName,
      attendanceMeta[row.status].label,
      sessionStatusMeta[row.sessionStatus].label,
      row.leaderName,
      row.submittedAt ? displayDateTime(row.submittedAt) : "—",
      row.note ?? "",
    ]);
    styleDataRow(ws, excelRow.number, headers.length, index % 2 === 1);

    const statusCell = excelRow.getCell(6);
    const statusFill: Record<string, string> = {
      PRESENT: "FFE9F4EE",
      ABSENT: "FFFBEDEC",
      LEAVE: "FFE8F0F3",
      UNKNOWN: "FFE9ECE6",
    };
    statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: statusFill[row.status] } };
    statusCell.font = {
      size: 10,
      bold: true,
      color: {
        argb: row.status === "ABSENT" ? "FFA32B24" : row.status === "PRESENT" ? "FF1E6B45" : "FF0E4D64",
      },
    };
  });

  if (options.rows.length === 0) {
    const emptyRow = ws.addRow(["Không có dữ liệu trong khoảng đã chọn."]);
    ws.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.getCell(1).font = { italic: true, color: { argb: "FF68716A" } };
    emptyRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 28;
  }

  addFooter(ws, ws.rowCount + 2, headers.length);
  ws.autoFilter = {
    from: { row: titleRow, column: 1 },
    to: { row: titleRow + options.rows.length, column: headers.length },
  };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function buildOtWorkbook(options: {
  rows: OtReportRow[];
  from: string;
  to: string;
  lineLabel: string;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Line Control";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("OT theo ngay", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  const headers = [
    "Ngày",
    "Mã NV",
    "Họ tên",
    "Line làm việc",
    "Bắt đầu",
    "Kết thúc",
    "Số phút",
    "Thời lượng",
    "Ghi chú",
    "Người ghi nhận",
  ];
  const titleRow = addTitleBlock(
    ws,
    "BÁO CÁO TĂNG CA (OT)",
    `Từ ${displayDate(parseDateOnly(options.from))} đến ${displayDate(parseDateOnly(options.to))} · ${options.lineLabel}`,
    headers.length,
  );
  addHeaderRow(ws, titleRow, headers);

  ws.columns = [
    { width: 11 },
    { width: 13 },
    { width: 26 },
    { width: 24 },
    { width: 10 },
    { width: 10 },
    { width: 10 },
    { width: 12 },
    { width: 30 },
    { width: 20 },
  ];

  options.rows.forEach((row, index) => {
    const excelRow = ws.addRow([
      displayDate(row.otDate),
      row.employeeCode,
      row.fullName,
      row.lineName,
      minutesToTime(row.startMinute),
      minutesToTime(row.endMinute),
      row.totalMinutes,
      formatDuration(row.totalMinutes),
      row.note ?? "",
      row.createdByName,
    ]);
    styleDataRow(ws, excelRow.number, headers.length, index % 2 === 1);
    excelRow.getCell(7).alignment = { vertical: "middle", horizontal: "right" };
    excelRow.getCell(7).numFmt = "0";
  });

  const firstDataRow = titleRow + 1;
  const lastDataRow = titleRow + options.rows.length;
  if (options.rows.length === 0) {
    const emptyRow = ws.addRow(["Không có dữ liệu OT trong khoảng đã chọn."]);
    ws.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.getCell(1).font = { italic: true, color: { argb: "FF68716A" } };
    emptyRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 28;
  } else {
    const totalRow = ws.addRow([
      "",
      "",
      "",
      "Tổng cộng",
      "",
      "",
      { formula: `SUM(G${firstDataRow}:G${lastDataRow})` },
      "",
      "",
      "",
    ]);
    styleDataRow(ws, totalRow.number, headers.length, false);
    totalRow.height = 22;
    for (let column = 1; column <= headers.length; column += 1) {
      totalRow.getCell(column).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE8F0F3" },
      };
      totalRow.getCell(column).font = { bold: true, size: 10, color: { argb: "FF0A3D50" } };
    }
    totalRow.getCell(7).alignment = { vertical: "middle", horizontal: "right" };
    totalRow.getCell(7).numFmt = "0";
  }

  addFooter(ws, ws.rowCount + 2, headers.length);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function buildOtSummaryWorkbook(options: {
  rows: OtSummaryRow[];
  from: string;
  to: string;
  lineLabel: string;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Line Control";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("Tong hop OT", {
    views: [{ state: "frozen", ySplit: 5 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  const headers = ["Mã NV", "Họ tên", "Line làm việc", "Số ngày", "Số bản ghi", "Tổng phút", "Tổng giờ"];
  const titleRow = addTitleBlock(
    ws,
    "TỔNG HỢP TĂNG CA (OT)",
    `Từ ${displayDate(parseDateOnly(options.from))} đến ${displayDate(parseDateOnly(options.to))} · ${options.lineLabel}`,
    headers.length,
  );
  addHeaderRow(ws, titleRow, headers);

  ws.columns = [
    { width: 13 },
    { width: 28 },
    { width: 26 },
    { width: 10 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
  ];

  options.rows.forEach((row, index) => {
    const excelRow = ws.addRow([
      row.employeeCode,
      row.fullName,
      row.lineName,
      row.days,
      row.records,
      row.totalMinutes,
      Number((row.totalMinutes / 60).toFixed(2)),
    ]);
    styleDataRow(ws, excelRow.number, headers.length, index % 2 === 1);
    excelRow.getCell(4).alignment = { vertical: "middle", horizontal: "right" };
    excelRow.getCell(5).alignment = { vertical: "middle", horizontal: "right" };
    excelRow.getCell(6).alignment = { vertical: "middle", horizontal: "right" };
    excelRow.getCell(7).alignment = { vertical: "middle", horizontal: "right" };
    excelRow.getCell(7).numFmt = "0.0";
  });

  if (options.rows.length === 0) {
    const emptyRow = ws.addRow(["Không có dữ liệu OT trong khoảng đã chọn."]);
    ws.mergeCells(emptyRow.number, 1, emptyRow.number, headers.length);
    emptyRow.getCell(1).font = { italic: true, color: { argb: "FF68716A" } };
    emptyRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    emptyRow.height = 28;
  } else {
    const lastDataRow = titleRow + options.rows.length;
    const totalRow = ws.addRow([
      "",
      "Tổng cộng",
      "",
      "",
      { formula: `SUM(E${titleRow + 1}:E${lastDataRow})` },
      { formula: `SUM(F${titleRow + 1}:F${lastDataRow})` },
      { formula: `SUM(G${titleRow + 1}:G${lastDataRow})` },
    ]);
    styleDataRow(ws, totalRow.number, headers.length, false);
    for (let column = 1; column <= headers.length; column += 1) {
      totalRow.getCell(column).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE8F0F3" },
      };
      totalRow.getCell(column).font = { bold: true, size: 10, color: { argb: "FF0A3D50" } };
    }
    totalRow.getCell(5).numFmt = "0";
    totalRow.getCell(6).numFmt = "0";
    totalRow.getCell(7).numFmt = "0.0";
  }

  addFooter(ws, ws.rowCount + 2, headers.length);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function excelResponse(buffer: Buffer, filename: string): NextResponse {
  const ascii = filename
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9._-]/g, "-");

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}

