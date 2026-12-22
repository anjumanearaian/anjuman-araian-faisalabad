// GOV-03/04/14: Executive dues register. Pure calculation over rows read from the single
// member record, its active posts, posted Finance receipts and marked meeting attendance.
// Nothing here writes data; Finance remains the only place money is recorded.

export const EXECUTIVE_FEE_HEAD = "Executive Committee Annual Contribution";
export const DEFAULT_EXECUTIVE_FEE = 12000;
export const REQUIRED_MEETINGS = 3;
export const ATTENDED_STATUSES = ["present", "late", "online"] as const;

export type DuesMember = { id: string; memberNo: string; fullName: string; membershipType: string; posts: string[]; inCabinet: boolean };
export type DuesPayment = { memberId: string; amount: number; date: Date | string; receiptNo?: string | null };
export type DuesAttendance = { memberId: string; meetingDate: string; status: string };

export type DuesRow = {
  memberId: string; memberNo: string; fullName: string; membershipType: string; posts: string[];
  listedBecause: string; paid: number; due: number; balance: number; status: "paid" | "partial" | "pending" | "advance";
  arrears: number; totalOutstanding: number; byYear: Record<number, number>; meetingsAttended: number; attendanceMet: boolean;
  receipts: string[]; executiveStanding: "active" | "fee_pending" | "attendance_short";
};

export function yearOf(value: Date | string): number | null {
  const s = value instanceof Date ? value.toISOString() : String(value || "");
  const m = /^(\d{4})/.exec(s.trim());
  if (m) return Number(m[1]);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getUTCFullYear();
}

export function isExecutivePost(role: string): boolean {
  return /executive/i.test(String(role || ""));
}

/** Who belongs on the register: cabinet post holders, executive posts in any unit, or anyone who paid the executive fee. */
export function executiveRoster(members: DuesMember[], payments: DuesPayment[]): Array<DuesMember & { listedBecause: string }> {
  const payers = new Set(payments.map(p => p.memberId));
  return members.flatMap(m => {
    const reasons: string[] = [];
    if (m.inCabinet) reasons.push("Cabinet post");
    if (m.posts.some(isExecutivePost)) reasons.push("Executive post");
    if (payers.has(m.id)) reasons.push("Paid executive fee");
    return reasons.length ? [{ ...m, listedBecause: reasons.join(" · ") }] : [];
  });
}

export function buildDuesRegister(input: {
  members: DuesMember[]; payments: DuesPayment[]; attendance: DuesAttendance[];
  year: number; startYear: number; fee?: number | null; requiredMeetings?: number;
}) {
  const fee = input.fee && input.fee > 0 ? input.fee : DEFAULT_EXECUTIVE_FEE;
  const required = input.requiredMeetings ?? REQUIRED_MEETINGS;
  const startYear = Math.min(input.startYear, input.year);
  const years: number[] = [];
  for (let y = startYear; y <= input.year; y++) years.push(y);
  const roster = executiveRoster(input.members, input.payments);

  const rows: DuesRow[] = roster.map(m => {
    const byYear: Record<number, number> = {};
    for (const y of years) byYear[y] = 0;
    const receipts: string[] = [];
    for (const p of input.payments) {
      if (p.memberId !== m.id) continue;
      const y = yearOf(p.date);
      if (y === null || y < startYear || y > input.year) continue;
      byYear[y] += Number(p.amount) || 0;
      if (y === input.year && p.receiptNo) receipts.push(p.receiptNo);
    }
    const paid = byYear[input.year] || 0;
    const balance = Math.max(fee - paid, 0);
    const arrears = years.filter(y => y < input.year).reduce((sum, y) => sum + Math.max(fee - (byYear[y] || 0), 0), 0);
    const meetingsAttended = input.attendance.filter(a => a.memberId === m.id && yearOf(a.meetingDate) === input.year && (ATTENDED_STATUSES as readonly string[]).includes(a.status)).length;
    const status: DuesRow["status"] = paid > fee ? "advance" : paid >= fee ? "paid" : paid > 0 ? "partial" : "pending";
    const attendanceMet = meetingsAttended >= required;
    const executiveStanding: DuesRow["executiveStanding"] = balance > 0 ? "fee_pending" : attendanceMet ? "active" : "attendance_short";
    return { memberId: m.id, memberNo: m.memberNo, fullName: m.fullName, membershipType: m.membershipType, posts: m.posts, listedBecause: m.listedBecause,
      paid, due: fee, balance, status, arrears, totalOutstanding: balance + arrears, byYear, meetingsAttended, attendanceMet, receipts, executiveStanding };
  }).sort((a, b) => b.totalOutstanding - a.totalOutstanding || a.fullName.localeCompare(b.fullName));

  const summary = {
    year: input.year, startYear, fee, requiredMeetings: required, members: rows.length,
    paid: rows.filter(r => r.status === "paid" || r.status === "advance").length,
    partial: rows.filter(r => r.status === "partial").length,
    pending: rows.filter(r => r.status === "pending").length,
    collected: rows.reduce((s, r) => s + r.paid, 0),
    outstandingThisYear: rows.reduce((s, r) => s + r.balance, 0),
    arrears: rows.reduce((s, r) => s + r.arrears, 0),
    attendanceShort: rows.filter(r => !r.attendanceMet).length,
    activeStanding: rows.filter(r => r.executiveStanding === "active").length,
  };
  return { summary, years, rows };
}

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  // Neutralise spreadsheet formulas (CSV injection) and quote every cell.
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export function duesCsv(register: ReturnType<typeof buildDuesRegister>, label: (code: string) => string): string {
  const head = ["Member No", "Name", "Category", "Posts", "Listed because", ...register.years.map(y => "Paid " + y), "Due " + register.summary.year,
    "Balance " + register.summary.year, "Earlier arrears", "Total outstanding", "Status", "Meetings attended", "Attendance met", "Standing"];
  const lines = register.rows.map(r => [r.memberNo, r.fullName, label(r.membershipType), r.posts.join("; "), r.listedBecause, ...register.years.map(y => r.byYear[y] || 0),
    r.due, r.balance, r.arrears, r.totalOutstanding, r.status, r.meetingsAttended, r.attendanceMet ? "Yes" : "No", r.executiveStanding].map(csvCell).join(","));
  return "\ufeff" + [head.map(csvCell).join(","), ...lines].join("\r\n");
}
