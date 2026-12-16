import type {
  AttendanceSessionStatus,
  AttendanceStatus,
  EmployeeStatus,
  Role,
  TransferItemStatus,
  TransferStatus,
} from "@/lib/labels";

export type LineOption = {
  id: string;
  code: string;
  name: string;
  requiredHeadcount: number;
  isActive: boolean;
  leaderName: string | null;
  headcount: number;
};

export type EmployeeDTO = {
  id: string;
  employeeCode: string;
  fullName: string;
  homeLineId: string;
  homeLineCode: string;
  homeLineName: string;
  joinDate: Date;
  status: EmployeeStatus;
  note: string | null;
  station: string | null;
  skillId: string | null;
  skillName: string | null;
  deactivatedAt: Date | null;
};

export type SkillOption = {
  id: string;
  name: string;
};

export type AttendanceRecordDTO = {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  homeLineId: string;
  homeLineCode: string;
  status: AttendanceStatus;
  checkInMinute: number | null;
  checkOutMinute: number | null;
  note: string | null;
  updatedAt: Date;
};

export type AttendanceSessionDTO = {
  id: string;
  lineId: string;
  lineCode: string;
  lineName: string;
  requiredHeadcount: number;
  workDate: Date;
  status: AttendanceSessionStatus;
  completedAt: Date | null;
  completedByName: string | null;
  otPlan: { plannedMinutes: number; startMinute: number; note: string | null } | null;
  records: AttendanceRecordDTO[];
};

export type WorkforceLine = {
  id: string;
  code: string;
  name: string;
  requiredHeadcount: number;
  leaderName: string | null;
  headcount: number;
  present: number;
  absent: number;
  leave: number;
  loanOut: number;
  loanIn: number;
  status: "SHORTAGE" | "SUFFICIENT" | "POTENTIAL_SURPLUS" | "NO_DATA";
  sessionStatus: AttendanceSessionStatus | null;
};

export type WorkforceOverview = {
  date: Date;
  totals: {
    employees: number;
    required: number;
    present: number;
    absent: number;
    leave: number;
    loanOut: number;
    loanIn: number;
    pendingRequests: number;
  };
  lines: WorkforceLine[];
  attention: WorkforceLine[];
  recentSessions: {
    id: string;
    lineName: string;
    completedAt: Date | null;
    completedByName: string | null;
    present: number;
    total: number;
  }[];
  pendingRequests: number;
};

export type TransferItemDTO = {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  status: TransferItemStatus;
  homeLineCode: string;
};

export type TransferRequestDTO = {
  id: string;
  requestingLineId: string;
  requestingLineName: string;
  requestingLineCode: string;
  providingLineId: string;
  providingLineName: string;
  providingLineCode: string;
  requestedById: string;
  requestedByName: string;
  decidedByName: string | null;
  status: TransferStatus;
  reason: string;
  startDate: Date;
  endDate: Date;
  requestedCount: number | null;
  note: string | null;
  decidedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  items: TransferItemDTO[];
};

export type OtRecordDTO = {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  actualLineId: string;
  actualLineName: string;
  otDate: Date;
  startMinute: number;
  endMinute: number;
  totalMinutes: number;
  note: string | null;
  source: "MANUAL" | "LINE_PLAN" | "REGISTRATION";
  createdByName: string;
};

export type OtSummaryRow = {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  lineName: string;
  days: number;
  totalMinutes: number;
  records: number;
};

export type AttendanceReportRow = {
  workDate: Date;
  lineCode: string;
  lineName: string;
  employeeCode: string;
  fullName: string;
  homeLineCode: string;
  workingLineCode: string;
  status: AttendanceStatus;
  sessionStatus: AttendanceSessionStatus;
  leaderName: string;
  submittedAt: Date | null;
  note: string | null;
};

export type OtReportRow = {
  otDate: Date;
  employeeCode: string;
  fullName: string;
  lineCode: string;
  lineName: string;
  startMinute: number;
  endMinute: number;
  totalMinutes: number;
  note: string | null;
  createdByName: string;
};

export type OtPlanDTO = {
  id: string;
  lineId: string;
  lineCode: string;
  lineName: string;
  plannedMinutes: number;
  startMinute: number;
  note: string | null;
  updatedAt: Date;
  updatedByName: string | null;
};

export type OtRegistrationGroupDTO = {
  homeLineId: string;
  homeLineCode: string;
  homeLineName: string;
  count: number;
  assignedLineId?: string | null;
  assignedLineCode?: string | null;
  assignedLineName?: string | null;
};

export type BorrowableRegistrationDTO = {
  registrationId: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  skillName: string | null;
  station: string | null;
  requestedMinutes: number;
};

export type OtBorrowItemDTO = {
  registrationId: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  skillName: string | null;
  station: string | null;
  requestedMinutes: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
};

export type OtBorrowRequestDTO = {
  id: string;
  workDate: Date;
  homeLineId: string;
  homeLineCode: string;
  homeLineName: string;
  requestingLineId: string;
  requestingLineCode: string;
  requestingLineName: string;
  requestedByName: string;
  decidedByName: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  startMinute: number;
  endMinute: number;
  note: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  items: OtBorrowItemDTO[];
};

export type OtRegistrationDTO = {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  homeLineId: string;
  homeLineCode: string;
  homeLineName: string;
  requestedMinutes: number;
  note: string | null;
  status: import("@/lib/labels").OtRegistrationStatus;
  assignedLineId: string | null;
  assignedLineCode: string | null;
  assignedLineName: string | null;
  assignedByName: string | null;
  assignedAt: Date | null;
  otStartMinute: number | null;
  otEndMinute: number | null;
  otTotalMinutes: number | null;
  createdAt: Date;
};

export type PublicOtInfo = {
  employee: {
    employeeCode: string;
    fullName: string;
    lineCode: string;
    lineName: string;
  };
  plan: {
    plannedMinutes: number;
    startMinute: number;
    note: string | null;
    updatedAt: Date;
  } | null;
  registration: {
    id: string;
    requestedMinutes: number;
    note: string | null;
    status: import("@/lib/labels").OtRegistrationStatus;
    assignedLineCode: string | null;
    assignedLineName: string | null;
    otStartMinute: number | null;
    otEndMinute: number | null;
    otTotalMinutes: number | null;
  } | null;
  otRecord: {
    startMinute: number;
    endMinute: number;
    totalMinutes: number;
    lineCode: string;
    lineName: string;
  } | null;
  attendance: {
    today: {
      status: AttendanceStatus;
      checkInMinute: number | null;
      checkOutMinute: number | null;
    } | null;
    history: {
      workDate: Date;
      status: AttendanceStatus;
      checkInMinute: number | null;
      checkOutMinute: number | null;
      lineCode: string;
    }[];
  };
};

export type UserDTO = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  lineId: string | null;
  lineName: string | null;
  isPoolCoordinator: boolean;
  createdAt: Date;
};

export type PoolStatus = "NO_SURPLUS" | "COLLECTING" | "READY" | "DONE";

export type PoolDateState = "OPEN" | "ENDED" | "PAST" | "FUTURE";

export type PoolSkillCount = {
  skillId: string | null;
  name: string;
  count: number;
};

export type PoolLineDTO = {
  id: string;
  code: string;
  name: string;
  leaderName: string | null;
  requiredHeadcount: number;
  present: number;
  effectivePresent: number;
  surplus: number;
  shortage: number;
  poolOut: number;
  poolIn: number;
  pushed: number;
  remainingToPush: number;
  sessionStatus: AttendanceSessionStatus | null;
  skills: PoolSkillCount[];
};

export type PoolEmployeeDTO = {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  skillId: string | null;
  skillName: string | null;
  sourceLineId: string;
  sourceLineCode: string;
  sourceLineName: string;
  targetLineId: string | null;
  targetLineCode: string | null;
  targetLineName: string | null;
  status: "POOLED" | "ASSIGNED";
  pooledById: string;
  pooledByName: string | null;
  assignedById: string | null;
  assignedByName: string | null;
  pooledAt: Date;
  assignedAt: Date | null;
};

export type PoolCandidateDTO = {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  skillId: string | null;
  skillName: string | null;
};

export type PoolCoordinatorDTO = {
  id: string;
  fullName: string;
  lineId: string | null;
  lineCode: string | null;
  lineName: string | null;
};

export type PoolLeaderDTO = {
  id: string;
  fullName: string;
  lineId: string | null;
  lineCode: string | null;
  lineName: string | null;
  isPoolCoordinator: boolean;
};

export type ManpowerPoolOverview = {
  date: Date;
  isToday: boolean;
  isOpen: boolean;
  dateState: PoolDateState;
  status: PoolStatus;
  ready: boolean;
  isCoordinator: boolean;
  canAllocate: boolean;
  coordinator: PoolCoordinatorDTO | null;
  lines: PoolLineDTO[];
  myLine: PoolLineDTO | null;
  candidates: PoolCandidateDTO[];
  pool: PoolEmployeeDTO[];
  leaders: PoolLeaderDTO[];
  totalSurplus: number;
  totalPushed: number;
  totalShortage: number;
  availableCount: number;
};
