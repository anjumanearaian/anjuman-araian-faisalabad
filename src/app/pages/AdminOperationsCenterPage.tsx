import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BadgeDollarSign, Building2, CalendarDays, CheckCircle2, CircleDollarSign,
  Crown, Download, Edit2, FileText, Globe2, Landmark, LayoutDashboard, Loader2, Plus,
  ReceiptText, RefreshCw, Save, ShieldCheck, Trash2, UserCog, Users, WalletCards, XCircle, LogOut,
} from "lucide-react";
import { useAdmin } from "../context/AdminContext";
import { fetchAllMembers, Member } from "../lib/memberStore";
import {
  archiveOrganizationAssignment, archiveOrganizationUnit, bootstrapLegacyLeadership, createGovernanceMeeting,
  createOrganizationAssignment, createOrganizationUnit, fetchGovernanceMeetings,
  fetchGovernanceSummary, fetchOrganizationAssignments, fetchOrganizationUnits,
  GovernanceMeeting, GovernanceSummary, MeetingAttendance, OrganizationAssignment, OrganizationUnit,
  OrganizationUnitType, fetchMeetingAttendance, initializeMeetingAttendance, saveMeetingAttendance, fetchChairSuggestion, confirmMeetingChair, meetingDocumentUrl, finalizeMeetingMinutes, MeetingDocumentType, updateGovernanceMeeting, updateOrganizationAssignment, updateOrganizationUnit,
  fetchGovernanceRoles, createGovernanceRole, updateGovernanceRole, GovernanceRole,
  restoreOrganizationAssignment, restoreOrganizationUnit, fetchGovernanceAudit, GovernanceAuditEntry,
} from "../lib/governanceStore";
import { createOverseasChapter, deleteOverseasChapter, fetchOverseasChapters, OverseasChapter, updateOverseasChapter } from "../lib/overseasStore";
import { createFinanceTransaction, fetchFinanceLedger, fetchFinanceMembers, fetchFinanceSummary, financeReceiptUrl, FinanceLedgerRow, FinanceSummary, voidFinanceTransaction } from "../lib/financeStore";
import { ApiError } from "../lib/apiClient";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { downloadCsv } from "../lib/csvDownload";
import { smartSearchMatch } from "../lib/smartSearch";

const GREEN = "#155a35";
const DARK = "#0d4328";
const GOLD = "#cda84d";
const BG = "#f8f5ef";
const BORDER = "#e8e2d7";

type CenterTab = "overview" | "members" | "roles" | "structure" | "meetings" | "overseas" | "finance" | "history";
const TAB_IDS: CenterTab[] = ["overview", "members", "roles", "structure", "meetings", "overseas", "finance", "history"];
const TAB_TITLES: Record<CenterTab, string> = { overview: "Overview", members: "Members & Posts", roles: "Roles List", structure: "Cabinets / Committees / Zones", meetings: "Meetings & Minutes", overseas: "Overseas", finance: "Finance Ledger", history: "Change History" };
const unitTypeLabel = (t: string) => ({ cabinet: "Cabinet / Executive Council", committee: "Committee", working_group: "Working Group", zone: "Zone", area: "Area / Local Unit", chapter: "Chapter", other: "Other" } as Record<string, string>)[t] || t.replace(/_/g, " ");
const meetingTypeLabel = (t: string) => ({ meeting: "General Meeting", agm: "Annual General Meeting", committee: "Committee Meeting", emergency: "Emergency Meeting", other: "Other" } as Record<string, string>)[t] || t;
const minutesLabel = (m: { minutesStatus?: string | null; minutes?: string | null }) => m.minutesStatus === "finalized" ? "Finalized" : (m.minutes || "").trim() ? "Draft written" : "Not written";

const roleSuggestions = [
  "President", "General Secretary", "Senior Vice President - Overseas", "Senior Vice President - Legal",
  "Senior Vice President", "Vice President", "Information Secretary", "Finance Secretary", "Joint Secretary",
  "Deputy Secretary", "Media Coordinator", "Chief Election Commissioner", "Senior Executive Member",
  "Executive Member", "Chairman", "Assistant Finance Secretary", "Welfare Secretary", "Election Commissioner",
  "Committee Convener", "Committee Co-Convener", "Committee Secretary", "Coordinator", "Member",
];
const roleRanks: Record<string, number> = {
  President: 1,
  "General Secretary": 2,
  "Senior Vice President - Overseas": 3,
  "Senior Vice President - Legal": 4,
  "Senior Vice President": 5,
  "Vice President": 6,
  "Information Secretary": 9,
  "Finance Secretary": 10,
  "Joint Secretary": 11,
  "Deputy Secretary": 12,
  "Media Coordinator": 13,
  "Chief Election Commissioner": 14,
  "Senior Executive Member": 15,
  "Executive Member": 16,
  Chairman: 20,
  "Assistant Finance Secretary": 50,
  "Welfare Secretary": 80,
  "Election Commissioner": 90,
  "Committee Convener": 100,
  "Committee Co-Convener": 105,
  "Committee Secretary": 110,
  Coordinator: 140,
  Member: 200,
};
const defaultRoleRank = (role: string) => roleRanks[role] ?? 180;
const blankAssignment = () => ({ id: "", memberId: "", organizationId: "", role: "", rank: 150, period: "", notes: "" });
const unitTypes: { value: OrganizationUnitType; label: string }[] = [
  { value: "cabinet", label: "Cabinet / Executive Council" }, { value: "committee", label: "Committee" },
  { value: "working_group", label: "Working Group / Task Committee" }, { value: "zone", label: "Zone" },
  { value: "area", label: "Area / Local Unit" }, { value: "chapter", label: "Chapter" }, { value: "other", label: "Other" },
];
const ISO_COUNTRY_CODES = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const regionNames = typeof Intl !== "undefined" && (Intl as any).DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryOptions = ISO_COUNTRY_CODES.map((code) => ({ code, name: regionNames?.of(code) || code })).sort((a, b) => a.name.localeCompare(b.name));
const flagFor = (code: string) => code.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));

const panel: React.CSSProperties = { background: "#fff", border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 8px 30px rgba(25,61,41,.06)", padding: 20 };
const field: React.CSSProperties = { width: "100%", minHeight: 46, border: `1px solid ${BORDER}`, borderRadius: 8, padding: "10px 12px", fontSize: 16, color: "#333", background: "#fff", boxSizing: "border-box" };
const label: React.CSSProperties = { display: "block", color: GREEN, fontSize: 14, fontWeight: 800, marginBottom: 6 };
const primary: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 14px", minHeight: 44, fontSize: 14, fontWeight: 800, cursor: "pointer" };
const secondary: React.CSSProperties = { ...primary, background: "white", color: GREEN, border: `1px solid rgba(21,90,53,.28)` };

function money(value: number) { return `Rs. ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`; }
function asDate(value: string) { try { return new Date(value).toLocaleDateString("en-GB"); } catch { return value; } }
function isSchemaError(error: unknown) { return error instanceof ApiError && /Prisma schema|Database tables|Database columns|schema/i.test(error.message || ""); }

export function AdminOperationsCenterPage() {
  const { isAdmin, role, logout, can } = useAdmin();
  const financeOnly = role === "finance_secretary" || role === "assistant_finance_secretary";
  const [tab, setTab] = useState<CenterTab>(() => {
    if (financeOnly) return "finance";
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null;
    return (TAB_IDS as string[]).includes(asked || "") ? asked as CenterTab : "overview";
  });
  // GOV-14: the browser tab title and address follow the open section, so tabs/bookmarks/refresh show where you are.
  // This changes only the title and the ?tab= part of the address; no data is reloaded or changed.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") !== tab) { url.searchParams.set("tab", tab); window.history.replaceState(window.history.state, "", url.toString()); }
    document.title = `${TAB_TITLES[tab]} · Operations Center · Anjuman-e-Araian Admin`;
  }, [tab]);
  useEffect(() => { document.body.dataset.pageOwnsTitle = "1"; return () => { delete document.body.dataset.pageOwnsTitle; }; }, []);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberView, setMemberView] = useState<"active" | "archived" | "all">("active");
  const [openRole, setOpenRole] = useState("");
  const [openUnit, setOpenUnit] = useState("");
  const [meetingSearch, setMeetingSearch] = useState("");
  const [history, setHistory] = useState<GovernanceAuditEntry[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [historyError, setHistoryError] = useState("");
  useEffect(() => { if (tab === "history" && isAdmin) { setHistoryError(""); fetchGovernanceAudit().then(setHistory).catch((e) => setHistoryError(e?.message || "Could not load the history.")); } }, [tab, isAdmin]);
  async function restoreAndReload(kind: "assignment" | "unit", id: string, label: string) {
    if (!confirm(`Restore ${label}? It becomes active again everywhere (admin, cards and website).`)) return;
    try { if (kind === "assignment") await restoreOrganizationAssignment(id); else await restoreOrganizationUnit(id); flash(`✓ ${label} restored.`); await loadAll(); }
    catch (e: any) { setError(e?.message || "Could not restore."); }
  }
  const [loading, setLoading] = useState(true);
  const [databaseReady, setDatabaseReady] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [summary, setSummary] = useState<GovernanceSummary>({ units: 0, activeAssignments: 0, meetings: 0, heldMeetings: 0 });
  const [members, setMembers] = useState<Array<Pick<Member, "id" | "memberNo" | "fullName" | "status" | "email">>>([]);
  const [units, setUnits] = useState<OrganizationUnit[]>([]);
  const [roles, setRoles] = useState<GovernanceRole[]>([]);
  const blankRole = { id: "", designation: "", displayOrder: 100, canChair: false, isActive: true };
  const [roleForm, setRoleForm] = useState(blankRole);
  const [roleMessage, setRoleMessage] = useState("");
  const [assignments, setAssignments] = useState<OrganizationAssignment[]>([]);
  const [meetings, setMeetings] = useState<GovernanceMeeting[]>([]);
  const [chapters, setChapters] = useState<OverseasChapter[]>([]);
  const [financeSummary, setFinanceSummary] = useState<FinanceSummary>({ credits: 0, debits: 0, balance: 0, count: 0, legacyCount: 0 });
  const [ledger, setLedger] = useState<FinanceLedgerRow[]>([]);

  const [unitForm, setUnitForm] = useState({ id: "", name: "", type: "committee" as OrganizationUnitType, parentId: "", areaName: "", displayOrder: 0, tenureStart: "", tenureEnd: "", description: "", isActive: true });
  const [assignmentForm, setAssignmentForm] = useState(blankAssignment());
  const [meetingForm, setMeetingForm] = useState({ id: "", organizationId: "", title: "", meetingType: "meeting" as GovernanceMeeting["meetingType"], date: "", time: "", venue: "", status: "announced" as GovernanceMeeting["status"], notice: "", agenda: "", minutes: "", images: [] as string[], published: false });
  const [attendanceMeetingId, setAttendanceMeetingId] = useState("");
  const [attendanceMeetingTitle, setAttendanceMeetingTitle] = useState("");
  const [attendanceRows, setAttendanceRows] = useState<MeetingAttendance[]>([]);
  const [attendanceEntry, setAttendanceEntry] = useState<{ memberId: string; attendeeType: MeetingAttendance["attendeeType"]; guestName: string; guestDesignation: string; status: MeetingAttendance["status"]; remarks: string }>({ memberId: "", attendeeType: "member", guestName: "", guestDesignation: "", status: "present", remarks: "" });
  const [chapterForm, setChapterForm] = useState({ id: "", countryCode: "", country: "", flag: "", city: "", established: "", coordinator: "", phone: "", email: "", members: 0 });
  const [financeForm, setFinanceForm] = useState({ type: "revenue" as "revenue" | "expense" | "adjustment", direction: "credit" as "credit" | "debit", memberId: "", partyName: "", category: "Membership Fee", amount: "", paymentMethod: "Cash", cashBookNo: "", externalReference: "", description: "", transactionDate: new Date().toISOString().slice(0, 10) });
  const [financeQuery, setFinanceQuery] = useState("");
  const [financeType, setFinanceType] = useState("all");

  const approvedMembers = useMemo(() => members.filter((m) => m.status === "approved").sort((a, b) => a.fullName.localeCompare(b.fullName)), [members]);
  const activeUnits = useMemo(() => units.filter((u) => u.isActive), [units]);
  const activeRoles = roles.filter((r) => r.isActive).sort((a, b) => a.displayOrder - b.displayOrder || a.designation.localeCompare(b.designation));
  const roleOptions = activeRoles.length ? activeRoles.map((r) => r.designation) : roleSuggestions;
  const rankFor = (role: string) => activeRoles.find((r) => r.designation === role)?.displayOrder ?? defaultRoleRank(role);
  const selectedRoleIsStandard = roleOptions.includes(assignmentForm.role);

  const loadAll = async () => {
    setLoading(true); setError("");
    if (financeOnly) setTab("finance");
    try {
      if (financeOnly) {
        const [financeMembers, fSummary, fRows] = await Promise.all([
          fetchFinanceMembers(), fetchFinanceSummary(), fetchFinanceLedger(financeQuery, financeType),
        ]);
        setMembers(financeMembers.map(m => ({ ...m, email: m.email ?? "" })));
        setFinanceSummary(fSummary);
        setLedger(fRows);
        setDatabaseReady(true);
        setTab("finance");
        return;
      }

      const memberResult = await fetchAllMembers(1, 1000);
      setMembers(memberResult.data.map((m: Member) => ({ id: m.id, memberNo: m.memberNo, fullName: m.fullName, status: m.status, email: m.email })));
      const [govSummary, unitRows, assignmentRows, meetingRows, chapterRows] = await Promise.all([
        fetchGovernanceSummary(), fetchOrganizationUnits(), fetchOrganizationAssignments(), fetchGovernanceMeetings(), fetchOverseasChapters(),
      ]);
      setSummary(govSummary); setUnits(unitRows); setAssignments(assignmentRows); setMeetings(meetingRows); setChapters(chapterRows);
      try { setRoles(await fetchGovernanceRoles()); } catch { setRoles([]); }
      try {
        if (can("finance")) {
          const [fSummary, fRows] = await Promise.all([fetchFinanceSummary(), fetchFinanceLedger(financeQuery, financeType)]);
          setFinanceSummary(fSummary); setLedger(fRows);
        }
      } catch (financeError) {
        if (role === "admin" || role === "super_admin") throw financeError;
      }
      setDatabaseReady(true);
    } catch (e: any) {
      if (isSchemaError(e)) setDatabaseReady(false);
      setError(e?.message || "The operations center could not load its data.");
    } finally { setLoading(false); }
  };

  useEffect(() => { if (isAdmin) void loadAll(); }, [isAdmin, role]);
  useEffect(() => { if (isAdmin && databaseReady && tab === "finance") void fetchFinanceLedger(financeQuery, financeType).then(setLedger).catch(() => {}); }, [financeQuery, financeType, tab]);

  const flash = (message: string) => { setSuccess(message); window.setTimeout(() => setSuccess(""), 2500); };

  if (!isAdmin) {
    return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: BG, fontFamily: "Lato, sans-serif" }}><div style={{ ...panel, maxWidth: 430, textAlign: "center" }}><ShieldCheck size={38} color={GOLD} /><h2 style={{ color: GREEN }}>Administrator sign-in required</h2><p style={{ color: "#666" }}>Open the main Admin Panel and sign in first.</p><button style={primary} onClick={() => location.assign("/admin")}>Open Admin Panel</button></div></div>;
  }

  async function saveUnit() {
    setError("");
    try {
      const payload = { ...unitForm, parentId: unitForm.parentId || null, tenureStart: unitForm.tenureStart || null, tenureEnd: unitForm.tenureEnd || null, areaName: unitForm.areaName || null };
      if (unitForm.id) await updateOrganizationUnit(unitForm.id, payload); else await createOrganizationUnit(payload);
      setUnitForm({ id: "", name: "", type: "committee", parentId: "", areaName: "", displayOrder: 0, tenureStart: "", tenureEnd: "", description: "", isActive: true });
      await loadAll(); flash("Organization structure saved.");
    } catch (e: any) { setError(e.message || "Could not save the structure."); }
  }
  async function saveAssignment() {
    setError("");
    try {
      const editingId = assignmentForm.id;
      const payload = {
        memberId: assignmentForm.memberId,
        organizationId: assignmentForm.organizationId,
        role: assignmentForm.role.trim(),
        rank: assignmentForm.rank,
        period: assignmentForm.period.trim() || null,
        notes: assignmentForm.notes.trim() || null,
        isActive: true,
      };
      if (editingId) await updateOrganizationAssignment(editingId, payload);
      else await createOrganizationAssignment(payload);
      setAssignmentForm(blankAssignment());
      await loadAll(); flash(editingId ? "Member role assignment updated." : "Member role assignment saved.");
    } catch (e: any) { setError(e.message || "Could not save assignment."); }
  }
  function editAssignment(a: OrganizationAssignment) {
    setAssignmentForm({
      id: a.id,
      memberId: a.memberId,
      organizationId: a.organizationId,
      role: a.role,
      rank: a.rank,
      period: a.period || "",
      notes: a.notes || "",
    });
    setTab("members");
    setError("");
    window.scrollTo({ top: 180, behavior: "smooth" });
  }
  function addAnotherRole(a: OrganizationAssignment) {
    setAssignmentForm({ ...blankAssignment(), memberId: a.memberId, rank: 150 });
    setTab("members");
    setError("");
    window.scrollTo({ top: 180, behavior: "smooth" });
  }
  async function openAttendance(meeting: GovernanceMeeting) {
    setError("");
    try {
      const rows = await fetchMeetingAttendance(meeting.id);
      setAttendanceMeetingId(meeting.id);
      setAttendanceMeetingTitle(meeting.title);
      setAttendanceRows(rows);
      setAttendanceEntry({ memberId: "", attendeeType: "member", guestName: "", guestDesignation: "", status: "present", remarks: "" });
    } catch (e: any) { setError(e.message || "Could not load meeting attendance."); }
  }
  function addAttendanceDraft() {
    if (attendanceEntry.attendeeType === "member") {
      const member = approvedMembers.find((m) => m.id === attendanceEntry.memberId);
      if (!member) { setError("Select an approved member for attendance."); return; }
      const row: MeetingAttendance = { memberId: member.id, attendeeType: "member", status: attendanceEntry.status, remarks: attendanceEntry.remarks || null, member: { id: member.id, memberNo: member.memberNo, fullName: member.fullName } };
      setAttendanceRows((current) => current.some((x) => x.memberId === member.id) ? current.map((x) => x.memberId === member.id ? { ...x, ...row } : x) : [...current, row]);
    } else {
      if (!attendanceEntry.guestName.trim()) { setError("Enter the guest / volunteer name."); return; }
      const row: MeetingAttendance = {
        attendeeType: attendanceEntry.attendeeType,
        guestName: attendanceEntry.guestName.trim(),
        guestDesignation: attendanceEntry.guestDesignation.trim() || null,
        status: attendanceEntry.status,
        remarks: attendanceEntry.remarks || null,
        memberId: null,
      };
      setAttendanceRows((current) => [...current, row]);
    }
    setAttendanceEntry({ memberId: "", attendeeType: "member", guestName: "", guestDesignation: "", status: "present", remarks: "" });
  }
  async function loadOfficialRoster() {
    if (!attendanceMeetingId) return;
    setError("");
    try {
      const result = await initializeMeetingAttendance(attendanceMeetingId);
      const refreshed = await fetchMeetingAttendance(attendanceMeetingId);
      setAttendanceRows(refreshed);
      flash(`${result.count} official member(s) loaded from ${(result as any).unitName || "the selected body"}.`);
    } catch (e: any) { setError(e.message || "Could not load the official meeting roster."); }
  }
  async function suggestAndConfirmChair() {
    if (!attendanceMeetingId) return;
    setError("");
    try {
      const result = await fetchChairSuggestion(attendanceMeetingId);
      if (!result.suggestion) { setError("No eligible present office bearer was found for chairperson."); return; }
      const c = result.suggestion;
      if (!confirm(`Use ${c.name} (${c.designation}) as chairperson for this meeting?`)) return;
      await confirmMeetingChair(attendanceMeetingId, c);
      flash(`Chairperson confirmed: ${c.name}.`);
    } catch (e: any) { setError(e.message || "Could not determine the meeting chairperson."); }
  }
  async function persistAttendance() {
    if (!attendanceMeetingId) return;
    setError("");
    try {
      await saveMeetingAttendance(attendanceMeetingId, attendanceRows);
      const refreshed = await fetchMeetingAttendance(attendanceMeetingId);
      setAttendanceRows(refreshed);
      const meetingRows = await fetchGovernanceMeetings();
      setMeetings(meetingRows);
      flash("Meeting attendance saved.");
    } catch (e: any) { setError(e.message || "Could not save meeting attendance."); }
  }

  async function meetingPdfAction(meeting: GovernanceMeeting, type: MeetingDocumentType, action: "view" | "download" | "print") {
    setError("");
    try {
      const response = await fetch(meetingDocumentUrl(meeting.id, type, action === "download" ? "download" : "view"), {
        headers: { Authorization: `Bearer ${sessionStorage.getItem("araian_admin_token") || ""}` },
      });
      if (!response.ok) {
        let message = "Meeting PDF could not be generated.";
        try { const body = await response.json(); message = body?.error || message; } catch {}
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      if (action === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${meeting.date || "meeting"}-${type}.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1200);
        return;
      }
      const w = window.open(url, "_blank");
      if (!w) throw new Error("Allow pop-ups to view or print the PDF.");
      if (action === "print") {
        window.setTimeout(() => {
          try { w.focus(); w.print(); } catch {}
        }, 1800);
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e: any) { setError(e.message || "Meeting PDF could not be opened."); }
  }

  async function finalizeMinutesNow(meeting: GovernanceMeeting) {
    if (!confirm("Finalize these minutes as the official internal record? This does not publish the meeting publicly.")) return;
    setError("");
    try {
      await finalizeMeetingMinutes(meeting.id);
      await loadAll();
      flash("Official internal meeting record finalized.");
    } catch (e: any) { setError(e.message || "Could not finalize the meeting minutes."); }
  }

  async function saveMeeting() {
    setError("");
    try {
      const payload = { ...meetingForm, organizationId: meetingForm.organizationId || null, time: meetingForm.time || null, venue: meetingForm.venue || null, notice: meetingForm.notice || null, agenda: meetingForm.agenda || null, minutes: meetingForm.minutes || null };
      if (meetingForm.id) await updateGovernanceMeeting(meetingForm.id, payload); else await createGovernanceMeeting(payload);
      setMeetingForm({ id: "", organizationId: "", title: "", meetingType: "meeting", date: "", time: "", venue: "", status: "announced", notice: "", agenda: "", minutes: "", images: [], published: false });
      await loadAll(); flash("Meeting record saved.");
    } catch (e: any) { setError(e.message || "Could not save meeting."); }
  }
  async function saveChapter() {
    setError("");
    if (!chapterForm.country) { setError("Choose the country of this overseas chapter."); return; }
    try {
      const payload = { country: chapterForm.country, flag: chapterForm.flag, city: chapterForm.city, established: chapterForm.established, coordinator: chapterForm.coordinator, phone: chapterForm.phone, email: chapterForm.email, members: chapterForm.members };
      if (chapterForm.id) await updateOverseasChapter(chapterForm.id, payload); else await createOverseasChapter(payload);
      setChapterForm({ id: "", countryCode: "", country: "", flag: "", city: "", established: "", coordinator: "", phone: "", email: "", members: 0 });
      await loadAll(); flash("Overseas chapter saved.");
    } catch (e: any) { setError(e.message || "Could not save chapter."); }
  }
  async function saveFinance() {
    setError("");
    try {
      const amount = Number(financeForm.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid amount greater than zero.");
      await createFinanceTransaction({ ...financeForm, amount, memberId: financeForm.memberId || null, transactionDate: financeForm.transactionDate, direction: financeForm.type === "expense" ? "debit" : financeForm.type === "revenue" ? "credit" : financeForm.direction });
      setFinanceForm({ type: "revenue", direction: "credit", memberId: "", partyName: "", category: "Membership Fee", amount: "", paymentMethod: "Cash", cashBookNo: "", externalReference: "", description: "", transactionDate: new Date().toISOString().slice(0, 10) });
      await loadAll(); flash("Ledger transaction posted.");
    } catch (e: any) { setError(e.message || "Could not post transaction."); }
  }
  async function downloadReceipt(row: FinanceLedgerRow) {
    if (row.source !== "ledger") return;
    try {
      const response = await fetch(financeReceiptUrl(row.id), { headers: { Authorization: `Bearer ${sessionStorage.getItem("araian_admin_token") || ""}` } });
      if (!response.ok) throw new Error("Receipt PDF could not be generated.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = `${row.receiptNo || row.voucherNo || row.transactionNo}.pdf`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message); }
  }

  const tabs: { id: CenterTab; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "members", label: "Members & Posts", icon: UserCog }, { id: "roles", label: "Roles List", icon: Crown },
    { id: "structure", label: "Cabinets / Committees / Zones", icon: Building2 }, { id: "meetings", label: "Meetings & Minutes", icon: CalendarDays },
    { id: "overseas", label: "Overseas", icon: Globe2 }, { id: "finance", label: "Finance Ledger", icon: WalletCards }, { id: "history", label: "Change History", icon: ShieldCheck },
  ];
  const visibleTabs = financeOnly ? tabs.filter((item) => item.id === "finance") : tabs.filter((item) => (item.id !== "finance" || can("finance")) && (item.id !== "overseas" || can("website")));

  return <div className="ops-root" style={{ minHeight: "100vh", background: BG, color: "#333", fontFamily: "Lato, Arial, sans-serif" }}>
    <style>{`@media(max-width:800px){.ops-header{padding:18px 16px!important}.ops-main{padding:16px!important}.ops-tabs{overflow-x:auto;flex-wrap:nowrap!important}.ops-grid2,.ops-grid3,.ops-grid4{grid-template-columns:1fr!important}.ops-table{min-width:780px}.ops-title{font-size:23px!important}.ops-actions{width:100%;justify-content:flex-start!important}} .ops-table-wrap{overflow-x:auto} .ops-table td{font-size:14px!important;line-height:1.45} .ops-table td small{display:block;margin-top:3px;color:#777;font-size:12px;font-weight:400;text-transform:none} .ops-table tbody tr:hover{background:#fcfaf5} .ops-act{min-height:38px!important;padding:7px 11px!important;font-size:13px!important} .ops-menu{position:relative;display:inline-block} .ops-menu>summary{list-style:none} .ops-menu>summary::-webkit-details-marker{display:none} .ops-menu-list{position:absolute;right:0;z-index:20;margin-top:4px;background:#fff;border:1px solid ${BORDER};border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.12);padding:6px;min-width:220px;display:grid;gap:2px} .ops-menu-list button{background:none;border:0;text-align:left;padding:9px 10px;border-radius:7px;font-size:14px;color:#333;cursor:pointer;display:flex;gap:8px;align-items:center} .ops-menu-list button:hover{background:#f3efe6} .ops-hint{display:block;color:#6b7280;font-size:12.5px;margin-top:5px;line-height:1.4} .ops-warn{display:inline-block;margin-top:4px;background:#fef3c7;color:#92400e;border-radius:6px;padding:2px 7px;font-size:12px;font-weight:700} .ops-btn:hover{filter:brightness(.97)} .ops-tab-active{background:${GREEN}!important;color:#fff!important;border-color:${GREEN}!important}`}</style>
    <header className="ops-header" style={{ background: DARK, color: "white", borderBottom: `3px solid ${GOLD}`, padding: "22px 6vw", display: "flex", gap: 18, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <div><h1 className="ops-title" style={{ fontFamily: "Playfair Display, Georgia, serif", fontSize: 29, margin: 0 }}>Governance & Operations Center</h1><p style={{ margin: "6px 0 0", opacity: .78, fontSize: 12 }}>One control center for members, cabinets, committees, meetings, overseas chapters and finance records.</p></div>
      <div className="ops-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
        {!financeOnly && <button className="ops-btn" style={{ ...secondary, background: "transparent", color: "white", borderColor: "rgba(255,255,255,.25)" }} onClick={() => location.assign("/admin/members")}><Users size={14}/> Member Center</button>}
        {!financeOnly && <button className="ops-btn" style={{ ...secondary, background: "transparent", color: "white", borderColor: "rgba(255,255,255,.25)" }} onClick={() => location.assign("/admin")}><ArrowLeft size={14}/> Main Admin</button>}
        {financeOnly && <button className="ops-btn" style={{ ...secondary, background: "transparent", color: "white", borderColor: "rgba(255,255,255,.25)" }} onClick={() => { logout(); location.assign("/admin"); }}><LogOut size={14}/> Sign Out</button>}
      </div>
    </header>
    <main className="ops-main" style={{ padding: "24px 6vw 50px" }}>
      <div className="ops-tabs" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{visibleTabs.map(({ id, label: text, icon: Icon }) => <button key={id} onClick={() => setTab(id)} className={`ops-btn ${tab === id ? "ops-tab-active" : ""}`} style={{ ...secondary, whiteSpace: "nowrap" }}><Icon size={14}/>{text}</button>)}</div>
      {!databaseReady && <div style={{ ...panel, marginBottom: 18, borderColor: "#f5b5b5", background: "#fff3f3" }}><div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}><XCircle color="#b42318"/><div><strong style={{ color: "#b42318" }}>Database upgrade required before this panel can save records.</strong><p style={{ color: "#7a3030", margin: "6px 0 0", fontSize: 12 }}>The package includes an additive Prisma schema and a safe SQL migration. It does not delete or rename existing tables. Apply the included migration to the preview database first, then test before production.</p></div></div></div>}
      {error && <div style={{ padding: "11px 14px", borderRadius: 9, background: "#fee2e2", color: "#991b1b", marginBottom: 14, fontSize: 12, fontWeight: 700 }}>{error}</div>}
      {success && <div style={{ padding: "11px 14px", borderRadius: 9, background: "#dcfce7", color: "#166534", marginBottom: 14, fontSize: 12, fontWeight: 700 }}>{success}</div>}
      {loading && <div style={{ ...panel, display: "flex", gap: 9, alignItems: "center", color: "#666" }}><Loader2 size={18}/><span>Loading authoritative records...</span></div>}

      {!loading && tab === "overview" && <div style={{ display: "grid", gap: 18 }}>
        <div className="ops-grid4" style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12 }}>
          {[ ["Approved Members", approvedMembers.length, Users], ["Active Units", summary.units, Building2], ["Active Role Assignments", summary.activeAssignments, Crown], ["Meetings Recorded", summary.meetings, CalendarDays] ].map(([text, value, Icon]: any) => <div key={text} style={panel}><Icon size={20} color={GOLD}/><p style={{ margin: "10px 0 3px", color: "#777", fontSize: 11, textTransform: "uppercase", fontWeight: 800 }}>{text}</p><strong style={{ color: GREEN, fontFamily: "Playfair Display,serif", fontSize: 27 }}>{value}</strong></div>)}
        </div>
        <div className="ops-grid3" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 12 }}>
          <div style={panel}><h3 style={{ color: GREEN, marginTop: 0 }}>Member administration</h3><p style={{ color: "#666", fontSize: 12 }}>Approve, add and edit member records in the existing master registry. Role assignments always link back to one approved member ID, so multiple posts never create duplicate people.</p><div style={{display:"flex",gap:7,flexWrap:"wrap"}}><button style={primary} onClick={() => location.assign("/admin/members")}><Users size={14}/> Open Member Center</button><button style={secondary} disabled={!databaseReady} onClick={async()=>{try{const result=await bootstrapLegacyLeadership(); await loadAll(); flash(`${result.imported} linked legacy leadership role(s) imported; ${result.skipped} skipped.`);}catch(e:any){setError(e.message||"Legacy leadership import failed.");}}}><RefreshCw size={13}/> Import Linked Legacy Roles</button></div></div>
          <div style={panel}><h3 style={{ color: GREEN, marginTop: 0 }}>Create any committee or zone</h3><p style={{ color: "#666", fontSize: 12 }}>Admin can create a cabinet, committee, working group, zone, area or chapter and place it under a parent unit without creating duplicate people.</p><button style={primary} onClick={() => setTab("structure")}><Building2 size={14}/> Manage Structure</button></div>
          <div style={panel}><h3 style={{ color: GREEN, marginTop: 0 }}>Ledger with audit trail</h3><p style={{ color: "#666", fontSize: 12 }}>Existing revenue remains visible. New receipts, expenses and adjustments receive ledger serials and preserve the issuing administrator.</p><button style={primary} onClick={() => setTab("finance")}><BadgeDollarSign size={14}/> Open Finance</button></div>
        </div>
      </div>}

      {!loading && tab === "members" && <div style={{ display: "grid", gap: 18 }}>
        <div style={{ ...panel, display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}><div><h2 style={{ color: GREEN, margin: 0, fontFamily: "Playfair Display,serif" }}>{assignmentForm.id ? "Edit Member Role Assignment" : "Assign an Existing Approved Member"}</h2><p style={{ fontSize: 12, color: "#777", marginBottom: 0 }}>One person stays one member record. The same member can hold multiple roles, including roles in different cabinets, committees, zones or chapters.</p></div><button style={secondary} onClick={() => location.assign("/admin/members")}><Plus size={14}/> Add / Edit Member</button></div>
        <div style={panel}><div className="ops-grid3" style={{ display: "grid", gridTemplateColumns: "1.4fr 1.2fr 1fr", gap: 12 }}>
          <div><label style={label}>Approved member</label><select style={field} value={assignmentForm.memberId} onChange={(e) => setAssignmentForm({ ...assignmentForm, memberId: e.target.value })}><option value="">Select member</option>{approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.fullName} · {m.memberNo}</option>)}</select></div>
          <div><label style={label}>Cabinet / committee / zone</label><small className="ops-hint" style={{marginTop:-2,marginBottom:6}}>Which body this post belongs to.</small><select style={field} value={assignmentForm.organizationId} onChange={(e) => setAssignmentForm({ ...assignmentForm, organizationId: e.target.value })}><option value="">Select unit</option>{activeUnits.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.type.replace(/_/g," ")})</option>)}</select></div>
          <div><label style={label}>Post (from Roles list)</label><select style={field} value={selectedRoleIsStandard ? assignmentForm.role : ""} onChange={(e) => { const nextRole = e.target.value; setAssignmentForm({ ...assignmentForm, role: nextRole, rank: nextRole ? rankFor(nextRole) : assignmentForm.rank }); }}><option value="">Select post</option>{roleOptions.map((x) => <option value={x} key={x}>{x}</option>)}</select>{assignmentForm.role && !selectedRoleIsStandard && <small role="alert" style={{ display: "block", color: "#991b1b", fontSize: 13, marginTop: 4 }}>“{assignmentForm.role}” is not in the Roles list. Choose a post, or ask the Super Admin to add it in the Roles tab.</small>}<button type="button" style={{ ...secondary, marginTop: 6, minHeight: 36, fontSize: 13 }} onClick={() => setTab("roles")}>Post missing? Open Roles list</button></div>
          <div><label style={label}>Display / hierarchy order</label><input type="number" min="0" max="999" style={field} value={assignmentForm.rank} onChange={(e) => setAssignmentForm({ ...assignmentForm, rank: Number(e.target.value) })}/><small className="ops-hint">Lower number shows higher on cards and lists. It is filled in from the Roles list when you pick a post.</small></div>
          <div><label style={label}>Tenure / period</label><input style={field} placeholder="2026–2028" value={assignmentForm.period} onChange={(e) => setAssignmentForm({ ...assignmentForm, period: e.target.value })}/></div>
          <div><label style={label}>Assignment note</label><input style={field} placeholder="Purpose or responsibility" value={assignmentForm.notes} onChange={(e) => setAssignmentForm({ ...assignmentForm, notes: e.target.value })}/></div>
        </div><div style={{ marginTop: 14, display:"flex", gap:8, flexWrap:"wrap" }}><button disabled={!databaseReady || !assignmentForm.memberId || !assignmentForm.organizationId || !selectedRoleIsStandard} style={{ ...primary, opacity: !databaseReady ? .5 : 1 }} onClick={() => void saveAssignment()}><UserCog size={14}/> {assignmentForm.id ? "Update Assignment" : "Save Assignment"}</button>{assignmentForm.id && <button style={secondary} onClick={() => setAssignmentForm(blankAssignment())}>Cancel Edit</button>}</div></div>
        {(() => {
          const dupKey = (a: OrganizationAssignment) => `${a.memberId}|${a.role.toLowerCase()}|${a.organizationId}`;
          const dupCount = new Map<string, number>();
          assignments.filter((a) => a.isActive).forEach((a) => dupCount.set(dupKey(a), (dupCount.get(dupKey(a)) || 0) + 1));
          const list = assignments
            .filter((a) => memberView === "all" || (memberView === "active" ? a.isActive : !a.isActive))
            .filter((a) => !memberSearch.trim() || smartSearchMatch([a.member?.fullName, a.member?.memberNo, a.role, a.organization?.name, a.period, a.notes], memberSearch))
            .sort((a, b) => Number(b.isActive) - Number(a.isActive) || (a.organization?.name || "").localeCompare(b.organization?.name || "") || a.rank - b.rank || (a.member?.fullName || "").localeCompare(b.member?.fullName || ""));
          const duplicates = [...dupCount.values()].filter((n) => n > 1).length;
          return <>
            <Toolbar search={memberSearch} onSearch={setMemberSearch} placeholder="Search member, AAF no., post, body or tenure — type 1, 2 or more words" count={list.length}
              onCsv={() => downloadCsv("members-and-posts", ["Member","Member No","City","Post","Body","Body type","Order","Tenure","Note","Status","Duplicate"], list.map((a) => [a.member?.fullName, a.member?.memberNo, a.member?.city, a.role, a.organization?.name, unitTypeLabel(a.organization?.type || ""), a.rank, a.period, a.notes, a.isActive ? "Active" : "Archived", a.isActive && (dupCount.get(dupKey(a)) || 0) > 1 ? "Yes" : ""]))}>
              <select aria-label="Show" style={{ ...field, width: 170 }} value={memberView} onChange={(e) => setMemberView(e.target.value as any)}><option value="active">Active posts</option><option value="archived">Archived posts</option><option value="all">All posts</option></select>
            </Toolbar>
            {duplicates > 0 && memberView !== "archived" && <div role="status" style={{ ...panel, padding: 12, background: "#fffbeb", borderColor: "#fcd34d", color: "#92400e", fontSize: 14 }}>{duplicates} post(s) are recorded twice for the same member in the same body (marked <strong>Duplicate</strong> below). Keep the one with the correct tenure and press <strong>Archive</strong> on the other — history is kept.</div>}
            <DataTable headers={["Member","Post","Body","Tenure","Status","Actions"]}>{list.map((a) => { const dup = a.isActive && (dupCount.get(dupKey(a)) || 0) > 1; return <tr key={a.id} style={{ opacity: a.isActive ? 1 : .6 }}><Td><strong>{a.member?.fullName || "Member"}</strong><small>{a.member?.memberNo}</small></Td><Td>{a.role}{dup && <span className="ops-warn">Duplicate</span>}</Td><Td>{a.organization?.name || "-"}<small>{unitTypeLabel(a.organization?.type || "")}</small></Td><Td>{a.period || "—"}</Td><Td>{a.isActive ? <Status text="Active" good/> : <Status text="Archived"/>}</Td><Td><div style={{ display:"flex",gap:6,flexWrap:"wrap" }}><button className="ops-act" style={secondary} title="Change this post" onClick={() => editAssignment(a)}><Edit2 size={12}/> Edit</button><button className="ops-act" style={secondary} title="Give this member another post" onClick={() => addAnotherRole(a)}><Plus size={12}/> Another post</button>{!a.isActive && <button className="ops-act" style={primary} title="Make this post active again" onClick={() => void restoreAndReload("assignment", a.id, `“${a.role}” for ${a.member?.fullName}`)}>Restore</button>}{a.isActive && <button className="ops-act" style={secondary} title="End this post (history is kept)" onClick={async () => { if (confirm(`Archive “${a.role}” for ${a.member?.fullName}? The history stays.`)) { await archiveOrganizationAssignment(a.id); await loadAll(); } }}>Archive</button>}</div></Td></tr>; })}{!list.length && <tr><td colSpan={6} style={{ padding: 24, textAlign: "center", color: "#777" }}>No posts match.</td></tr>}</DataTable>
          </>;
        })()}
      </div>}

      {!loading && tab === "roles" && <div style={{ display: "grid", gap: 18 }}>
        <div style={panel}>
          <h2 style={{ color: GREEN, fontFamily: "Playfair Display,serif", marginTop: 0 }}>{roleForm.id ? "Edit Post" : "Add a Post to the Roles List"}</h2>
          <p style={{ fontSize: 14, color: "#555", lineHeight: 1.6 }}>Every post on a member card, the cabinet page and meeting documents comes from this list. The order number decides who appears first (1 = top). Renaming a post updates every member who holds it. A post is retired, never deleted, so history stays intact.{role !== "super_admin" ? " Only the Super Admin can change this list." : ""}</p>
          <div className="ops-grid3" style={{ display: "grid", gridTemplateColumns: "1.6fr .7fr 1fr", gap: 12 }}>
            <Field labelText="Post title"><input style={field} value={roleForm.designation} onChange={(e) => setRoleForm({ ...roleForm, designation: e.target.value })} placeholder="e.g. Patron-in-Chief"/></Field>
            <Field labelText="Order (1 = top)"><input type="number" min="0" max="999" style={field} value={roleForm.displayOrder} onChange={(e) => setRoleForm({ ...roleForm, displayOrder: Number(e.target.value) })}/></Field>
            <Field labelText="Options"><label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 15, minHeight: 46 }}><input type="checkbox" checked={roleForm.canChair} onChange={(e) => setRoleForm({ ...roleForm, canChair: e.target.checked })} style={{ width: 20, height: 20 }}/> Can preside over meetings</label></Field>
          </div>
          {roleMessage && <p role="status" style={{ fontSize: 14, color: roleMessage.startsWith("✓") ? "#166534" : "#991b1b" }}>{roleMessage}</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button disabled={role !== "super_admin" || roleForm.designation.trim().length < 2} style={{ ...primary, opacity: role !== "super_admin" ? .5 : 1 }} onClick={async () => {
              setRoleMessage("");
              try {
                const body = { designation: roleForm.designation.trim(), displayOrder: roleForm.displayOrder, canChair: roleForm.canChair, isActive: roleForm.isActive };
                if (roleForm.id) { const r = await updateGovernanceRole(roleForm.id, body); setRoleMessage("✓ Saved." + (r.renamedAssignments ? ` ${r.renamedAssignments} member post(s) renamed everywhere.` : "")); }
                else { await createGovernanceRole(body); setRoleMessage("✓ Post added. It can now be assigned to members."); }
                setRoleForm(blankRole); setRoles(await fetchGovernanceRoles()); await loadAll();
              } catch (e: any) { setRoleMessage(e?.message || "Could not save the post."); }
            }}><Save size={14}/> {roleForm.id ? "Save Post" : "Add Post"}</button>
            {roleForm.id && <button style={secondary} onClick={() => { setRoleForm(blankRole); setRoleMessage(""); }}>Cancel</button>}
          </div>
        </div>
        <Toolbar count={roles.length} countLabel="posts" onCsv={() => downloadCsv("roles-list", ["Order","Post","Can preside","Status","Members holding","Who holds it"], roles.map((r) => { const h = assignments.filter((a) => a.isActive && a.role === r.designation); return [r.displayOrder, r.designation, r.canChair ? "Yes" : "No", r.isActive ? "Active" : "Retired", h.length, h.map((a) => `${a.member?.fullName || ""} (${a.member?.memberNo || ""}, ${a.organization?.name || ""})`).join("; ")]; }))} />
        <div style={{ display: "grid", gap: 8 }}>{roles.map((r) => <div key={r.id} style={{ ...panel, padding: 14, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", opacity: r.isActive ? 1 : .6 }}>
          <div style={{ flex: "1 1 320px" }}><strong style={{ fontSize: 17 }}>{r.displayOrder}. {r.designation}</strong><div style={{ fontSize: 14, color: "#666" }}>{(r.activeAssignments ?? 0) > 0 ? <button type="button" onClick={() => setOpenRole(openRole === r.id ? "" : r.id)} style={{ background: "none", border: 0, padding: 0, color: GREEN, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 14 }}>{r.activeAssignments} member(s) hold this post {openRole === r.id ? "▴" : "▾"}</button> : "No one holds this post"}{r.canChair ? " · can preside" : ""}{r.isActive ? "" : " · retired"}</div>
            {openRole === r.id && <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 14, color: "#333", lineHeight: 1.7 }}>{assignments.filter((a) => a.isActive && a.role === r.designation).map((a) => <li key={a.id}>{a.member?.fullName} <span style={{ color: "#888" }}>· {a.member?.memberNo} · {a.organization?.name}{a.period ? ` · ${a.period}` : ""}</span></li>)}</ul>}</div>
          {role === "super_admin" && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button style={secondary} onClick={() => { setRoleForm({ id: r.id, designation: r.designation, displayOrder: r.displayOrder, canChair: r.canChair, isActive: r.isActive }); setRoleMessage(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Edit2 size={12}/> Edit</button>
            <button style={secondary} onClick={async () => {
              if (r.isActive && (r.activeAssignments ?? 0) > 0 && !confirm(`${r.activeAssignments} member(s) still hold “${r.designation}”. Retire it anyway? Their current posts stay until you change them.`)) return;
              try { await updateGovernanceRole(r.id, { designation: r.designation, displayOrder: r.displayOrder, canChair: r.canChair, chairPriority: r.chairPriority, isActive: !r.isActive }); setRoles(await fetchGovernanceRoles()); }
              catch (e: any) { setRoleMessage(e?.message || "Could not update the post."); }
            }}>{r.isActive ? "Retire" : "Restore"}</button>
          </div>}
        </div>)}{!roles.length && <p style={{ color: "#666" }}>The Roles list could not be loaded.</p>}</div>
      </div>}

      {!loading && tab === "structure" && <div style={{ display: "grid", gap: 18 }}>
        <div style={panel}><h2 style={{ color: GREEN, fontFamily: "Playfair Display,serif", marginTop: 0 }}>{unitForm.id ? "Edit Organization Unit" : "Create Cabinet, Committee, Zone or Area"}</h2><div className="ops-grid3" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 12 }}>
          <Field labelText="Name"><input style={field} value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="e.g. Annual AGM & Family Gala Management Committee"/></Field>
          <Field labelText="Type" hint="Cabinet = the elected body. Committee / working group = a team for one job. Zone / area / chapter = a place."><select style={field} value={unitForm.type} onChange={(e) => setUnitForm({ ...unitForm, type: e.target.value as OrganizationUnitType })}>{unitTypes.map((x) => <option value={x.value} key={x.value}>{x.label}</option>)}</select></Field>
          <Field labelText="Inside which body? (optional)" hint="Only for a sub-committee, e.g. a committee that works under the Executive Council. Leave as top level otherwise."><select style={field} value={unitForm.parentId} onChange={(e) => setUnitForm({ ...unitForm, parentId: e.target.value })}><option value="">Top level (not inside another body)</option>{units.filter((u) => u.id !== unitForm.id && u.isActive).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
          {["zone","area","chapter"].includes(unitForm.type) && <Field labelText="Locality name" hint="The place this zone, area or chapter covers."><input style={field} value={unitForm.areaName} onChange={(e) => setUnitForm({ ...unitForm, areaName: e.target.value })} placeholder="e.g. Samanabad"/></Field>}
          <Field labelText="Display order" hint="Position in lists and on the website: 1 shows first."><input style={field} type="number" min="0" value={unitForm.displayOrder} onChange={(e) => setUnitForm({ ...unitForm, displayOrder: Number(e.target.value) })}/></Field>
          <Field labelText="Tenure (years)" hint="e.g. 2024 to 2026. Leave empty for permanent bodies."><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}><input style={field} placeholder="From, e.g. 2024" value={unitForm.tenureStart} onChange={(e) => setUnitForm({ ...unitForm, tenureStart: e.target.value })}/><input style={field} placeholder="To, e.g. 2026" value={unitForm.tenureEnd} onChange={(e) => setUnitForm({ ...unitForm, tenureEnd: e.target.value })}/></div></Field>
        </div><Field labelText="Purpose / description"><textarea style={{ ...field, minHeight: 74 }} value={unitForm.description} onChange={(e) => setUnitForm({ ...unitForm, description: e.target.value })}/></Field><div style={{ display: "flex", gap: 8 }}><button disabled={!databaseReady || unitForm.name.trim().length < 2} style={primary} onClick={() => void saveUnit()}><Save size={14}/> {unitForm.id ? "Update Unit" : "Create Unit"}</button>{unitForm.id && <button style={secondary} onClick={() => setUnitForm({ id: "", name: "", type: "committee", parentId: "", areaName: "", displayOrder: 0, tenureStart: "", tenureEnd: "", description: "", isActive: true })}>Cancel</button>}</div></div>
        <Toolbar count={units.length} countLabel="bodies" onCsv={() => downloadCsv("cabinets-committees-zones", ["Body","Type","Inside","Locality","Display order","Tenure from","Tenure to","Status","Active members","Members","Meetings","Purpose"], units.map((u) => { const m = assignments.filter((a) => a.organizationId === u.id && a.isActive); return [u.name, unitTypeLabel(u.type), u.parent?.name || "Top level", u.areaName, u.displayOrder, u.tenureStart, u.tenureEnd, u.isActive ? "Active" : "Archived", m.length, m.map((a) => `${a.member?.fullName || ""} – ${a.role}`).join("; "), u._count?.meetings ?? 0, u.description]; }))} />
        <DataTable headers={["Body","Type","Inside / locality","Members","Meetings","Actions"]}>{units.map((u) => { const m = assignments.filter((a) => a.organizationId === u.id && a.isActive).sort((a, b) => a.rank - b.rank); const looksLikePost = activeRoles.some((r) => r.designation.toLowerCase() === u.name.trim().toLowerCase()); return <tr key={u.id} style={{ opacity: u.isActive ? 1 : .6 }}><Td><strong>{u.name}</strong><small>{u.isActive ? "Active" : "Archived"}{u.tenureStart || u.tenureEnd ? ` · ${u.tenureStart || "?"}–${u.tenureEnd || "?"}` : ""}</small>{looksLikePost && <span className="ops-warn" title="This name is a post in the Roles list. Members should be given this post inside the cabinet, not put in a separate body.">Same name as a post</span>}</Td><Td>{unitTypeLabel(u.type)}</Td><Td>{u.parent?.name || "Top level"}{u.areaName && <small>{u.areaName}</small>}</Td><Td>{m.length ? <button type="button" onClick={() => setOpenUnit(openUnit === u.id ? "" : u.id)} style={{ background: "none", border: 0, padding: 0, color: GREEN, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 14 }}>{m.length} member(s) {openUnit === u.id ? "▴" : "▾"}</button> : "0"}{openUnit === u.id && <ul style={{ margin: "6px 0 0", paddingLeft: 16, lineHeight: 1.6 }}>{m.map((a) => <li key={a.id}>{a.member?.fullName} <span style={{ color: "#888" }}>· {a.role}</span></li>)}</ul>}</Td><Td>{u._count?.meetings ?? 0}</Td><Td><div style={{ display:"flex",gap:6,flexWrap:"wrap" }}><button className="ops-act" style={secondary} onClick={() => { setUnitForm({ id:u.id,name:u.name,type:u.type,parentId:u.parentId||"",areaName:u.areaName||"",displayOrder:u.displayOrder,tenureStart:u.tenureStart||"",tenureEnd:u.tenureEnd||"",description:u.description||"",isActive:u.isActive }); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Edit2 size={12}/> Edit</button>{u.isActive ? <button className="ops-act" style={secondary} onClick={async () => { if(confirm(`Archive “${u.name}”? Its posts and meetings stay in the records, and you can restore it later.`)){ await archiveOrganizationUnit(u.id); await loadAll(); } }}><Trash2 size={12}/> Archive</button> : <button className="ops-act" style={primary} onClick={() => void restoreAndReload("unit", u.id, `“${u.name}”`)}>Restore</button>}</div></Td></tr>; })}</DataTable>
      </div>}

      {!loading && tab === "meetings" && <div style={{ display: "grid", gap: 18 }}>
        <div style={panel}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:14,flexWrap:"wrap"}}>
            <div>
              <h2 style={{ color: GREEN, fontFamily: "Playfair Display,serif", margin:"0 0 4px" }}>{meetingForm.id ? "Update Meeting, Minutes & Photos" : "Create Meeting Notice"}</h2>
              <p style={{ color:"#777",fontSize:12,margin:"0 0 12px" }}>A meeting starts as an announcement. After it is held, update the same record with minutes, attendance and photos instead of creating a duplicate meeting.</p>
            </div>
            {meetingForm.id && (()=>{ const current=meetings.find(x=>x.id===meetingForm.id); return current ? <DocMenu meeting={current} onAction={meetingPdfAction}/> : null; })()}
          </div>
          <div className="ops-grid3" style={{ display:"grid",gridTemplateColumns:"1.5fr 1fr 1fr",gap:12 }}>
          <Field labelText="Meeting title"><input style={field} value={meetingForm.title} onChange={(e)=>setMeetingForm({...meetingForm,title:e.target.value})}/></Field>
          <Field labelText="Meeting type" hint="What kind of meeting. Shown on the notice."><select style={field} value={meetingForm.meetingType} onChange={(e)=>setMeetingForm({...meetingForm,meetingType:e.target.value as any})}><option value="meeting">General Meeting</option><option value="agm">Annual General Meeting</option><option value="committee">Committee Meeting</option><option value="emergency">Emergency Meeting</option><option value="other">Other</option></select></Field>
          <Field labelText="Which body is meeting?" hint="Attendance loads this body's members automatically."><select style={field} value={meetingForm.organizationId} onChange={(e)=>setMeetingForm({...meetingForm,organizationId:e.target.value})}><option value="">General / no unit</option>{activeUnits.map((u)=><option value={u.id} key={u.id}>{u.name}</option>)}</select></Field>
          <Field labelText="Date"><input type="date" style={field} value={meetingForm.date} onChange={(e)=>setMeetingForm({...meetingForm,date:e.target.value})}/></Field><Field labelText="Time"><input type="time" style={field} value={meetingForm.time} onChange={(e)=>setMeetingForm({...meetingForm,time:e.target.value})}/></Field><Field labelText="Venue"><input style={field} value={meetingForm.venue} onChange={(e)=>setMeetingForm({...meetingForm,venue:e.target.value})}/></Field>
          <Field labelText="Status"><select style={field} value={meetingForm.status} onChange={(e)=>setMeetingForm({...meetingForm,status:e.target.value as any})}><option value="announced">Announced / Upcoming</option><option value="held">Held / Completed</option><option value="postponed">Postponed</option><option value="cancelled">Cancelled</option></select></Field>
          <Field labelText="Show on the website?" hint="Only the notice and agenda are ever public; minutes stay internal."><select style={field} value={meetingForm.published ? "yes":"no"} onChange={(e)=>setMeetingForm({...meetingForm,published:e.target.value==="yes"})}><option value="no">No — internal only</option><option value="yes">Yes — notice & agenda</option></select></Field>
        </div><div className="ops-grid3" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}><Field labelText="Meeting notice" hint="Paste from chat or Word is fine: **bold**, # heading, 1. numbered item, - bullet. It prints formatted on the letterhead."><textarea style={{...field,minHeight:105}} value={meetingForm.notice} onChange={(e)=>setMeetingForm({...meetingForm,notice:e.target.value})}/></Field><Field labelText="Agenda" hint="Paste from chat or Word is fine: **bold**, # heading, 1. numbered item, - bullet. It prints formatted on the letterhead."><textarea style={{...field,minHeight:105}} value={meetingForm.agenda} onChange={(e)=>setMeetingForm({...meetingForm,agenda:e.target.value})}/></Field><Field labelText="Minutes / decisions" hint="Paste from chat or Word is fine: **bold**, # heading, 1. numbered item, - bullet. It prints formatted on the letterhead."><textarea style={{...field,minHeight:105}} value={meetingForm.minutes} onChange={(e)=>setMeetingForm({...meetingForm,minutes:e.target.value})} placeholder="Complete after the meeting"/></Field></div><div style={{marginTop:12}}><MultiImageUpload label="Meeting Photos" images={meetingForm.images} onChange={(images)=>setMeetingForm({...meetingForm,images})} maxFiles={20}/></div><div style={{display:"flex",gap:10,marginTop:14,flexWrap:"wrap"}}><button disabled={!databaseReady || meetingForm.title.trim().length<3 || !meetingForm.date} style={primary} onClick={()=>void saveMeeting()}><Save size={14}/> {meetingForm.id?"Update Meeting":"Save Meeting"}</button>{!meetingForm.id && <span className="ops-hint" style={{alignSelf:"center",margin:0}}>After saving, the notice, agenda and attendance documents become available.</span>}{meetingForm.id&&<button style={secondary} onClick={()=>setMeetingForm({ id:"",organizationId:"",title:"",meetingType:"meeting",date:"",time:"",venue:"",status:"announced",notice:"",agenda:"",minutes:"",images:[],published:false })}>Cancel</button>}</div></div>
        {attendanceMeetingId && <div style={panel}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:12}}>
            <div>
              <h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:0}}>Live Meeting Attendance</h2>
              <p style={{fontSize:12,color:"#777",margin:"4px 0 0"}}>{attendanceMeetingTitle} · {attendanceRows.length} attendee(s)</p>
            </div>
            <div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
              <button style={secondary} onClick={()=>void loadOfficialRoster()}><Users size={13}/> Load this body's members</button>
              <button style={secondary} onClick={()=>void suggestAndConfirmChair()}><Crown size={13}/> Confirm Presiding Officer</button>
              <button style={secondary} onClick={()=>{setAttendanceMeetingId("");setAttendanceMeetingTitle("");setAttendanceRows([]);}}>Close</button>
            </div>
          </div>

          <div className="ops-grid3" style={{display:"grid",gridTemplateColumns:"1fr 1.5fr .8fr",gap:10,alignItems:"end"}}>
            <Field labelText="Attendee type">
              <select style={field} value={attendanceEntry.attendeeType} onChange={(e)=>setAttendanceEntry({...attendanceEntry,attendeeType:e.target.value as MeetingAttendance["attendeeType"],memberId:"",guestName:"",guestDesignation:""})}>
                <option value="member">Official Member</option>
                <option value="volunteer">Volunteer</option>
                <option value="guest">Guest</option>
                <option value="special_invitee">Special Invitee</option>
                <option value="observer">Observer</option>
              </select>
            </Field>
            {attendanceEntry.attendeeType==="member" ? <Field labelText="Approved member"><select style={field} value={attendanceEntry.memberId} onChange={(e)=>setAttendanceEntry({...attendanceEntry,memberId:e.target.value})}><option value="">Select member</option>{approvedMembers.map((m)=><option key={m.id} value={m.id}>{m.fullName} · {m.memberNo}</option>)}</select></Field> :
              <Field labelText="Guest / volunteer name"><input style={field} value={attendanceEntry.guestName} onChange={(e)=>setAttendanceEntry({...attendanceEntry,guestName:e.target.value})} placeholder="Full name"/></Field>}
            <Field labelText="Status"><select style={field} value={attendanceEntry.status} onChange={(e)=>setAttendanceEntry({...attendanceEntry,status:e.target.value as MeetingAttendance["status"]})}><option value="present">Present</option><option value="late">Late</option><option value="online">Online</option><option value="leave">Leave</option><option value="absent">Absent</option><option value="excused">Excused</option><option value="not_marked">Not Marked</option></select></Field>
          </div>
          {attendanceEntry.attendeeType!=="member" && <div className="ops-grid3" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}><Field labelText="Guest designation / role"><input style={field} value={attendanceEntry.guestDesignation} onChange={(e)=>setAttendanceEntry({...attendanceEntry,guestDesignation:e.target.value})}/></Field><Field labelText="Remarks"><input style={field} value={attendanceEntry.remarks} onChange={(e)=>setAttendanceEntry({...attendanceEntry,remarks:e.target.value})}/></Field></div>}
          {attendanceEntry.attendeeType==="member" && <Field labelText="Remarks"><input style={field} value={attendanceEntry.remarks} onChange={(e)=>setAttendanceEntry({...attendanceEntry,remarks:e.target.value})}/></Field>}
          <div style={{display:"flex",gap:8,marginBottom:12}}>
            <button style={secondary} onClick={addAttendanceDraft}><Plus size={13}/> Add / Update Attendee</button>
            <button style={primary} onClick={()=>void persistAttendance()}><Save size={13}/> Save Attendance</button>
          </div>

          <div style={{display:"flex",gap:12,flexWrap:"wrap",margin:"4px 0 12px",fontSize:12}}>
            <strong>Present: {attendanceRows.filter(a=>["present","late","online"].includes(a.status)).length}</strong>
            <span>Absent: {attendanceRows.filter(a=>a.status==="absent").length}</span>
            <span>Leave/Excused: {attendanceRows.filter(a=>["leave","excused"].includes(a.status)).length}</span>
            <span>Not marked: {attendanceRows.filter(a=>a.status==="not_marked").length}</span>
          </div>

          <div style={{fontSize:11,color:"#777",margin:"0 0 8px"}}>Official members are loaded only from the body / committee selected on this meeting. Guests, volunteers and special invitees are added separately and do not change the official roster.</div>
          <div className="ops-table-wrap"><table className="ops-table" style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead><tr style={{background:"#f8f5ef"}}>{["Attendee","Designation / Type","Status","Remarks","Action"].map((h)=><th key={h} style={{padding:"9px",textAlign:"left",fontSize:10,color:"#777",textTransform:"uppercase"}}>{h}</th>)}</tr></thead>
            <tbody>{attendanceRows.map((a,idx)=><tr key={a.id||a.memberId||`guest-${idx}-${a.guestName||""}`} style={{borderTop:`1px solid ${BORDER}`}}>
              <td style={{padding:9}}><strong>{a.member?.fullName||approvedMembers.find(m=>m.id===a.memberId)?.fullName||a.guestName||"Attendee"}</strong><small style={{display:"block",color:"#999"}}>{a.member?.memberNo||approvedMembers.find(m=>m.id===a.memberId)?.memberNo||a.guestDesignation||""}</small></td>
              <td style={{padding:9}}>{a.organizationRole || (a.attendeeType||"member").replace(/_/g," ")}</td>
              <td style={{padding:9}}><select style={{...field,minHeight:34,padding:"5px 7px"}} value={a.status} onChange={(e)=>setAttendanceRows(rows=>rows.map((x,i)=>i===idx?{...x,status:e.target.value as MeetingAttendance["status"]}:x))}><option value="not_marked">Not Marked</option><option value="present">Present</option><option value="late">Late</option><option value="online">Online</option><option value="leave">Leave</option><option value="absent">Absent</option><option value="excused">Excused</option></select></td>
              <td style={{padding:9}}><input style={{...field,minHeight:34,padding:"5px 7px"}} value={a.remarks||""} onChange={(e)=>setAttendanceRows(rows=>rows.map((x,i)=>i===idx?{...x,remarks:e.target.value}:x))}/></td>
              <td style={{padding:9}}><button style={secondary} onClick={()=>setAttendanceRows((rows)=>rows.filter((_,i)=>i!==idx))}>Remove</button></td>
            </tr>)}{!attendanceRows.length&&<tr><td colSpan={5} style={{padding:20,textAlign:"center",color:"#888"}}>No attendance loaded yet. Press “Load this body's members”, or add an attendee above.</td></tr>}</tbody>
          </table></div>
        </div>}

        {(() => {
          const list = meetings.filter((m) => !meetingSearch.trim() || smartSearchMatch([m.title, meetingTypeLabel(m.meetingType), m.organization?.name, m.date, m.venue, m.status, minutesLabel(m)], meetingSearch));
          return <>
            <Toolbar search={meetingSearch} onSearch={setMeetingSearch} placeholder="Search title, body, venue or date — type 1, 2 or more words" count={list.length} countLabel="meetings"
              onCsv={() => downloadCsv("meetings", ["Title","Type","Body","Date","Time","Venue","Meeting status","Minutes","Attendance entries","Photos","On website","Notice","Agenda"], list.map((m) => [m.title, meetingTypeLabel(m.meetingType), m.organization?.name || "General", m.date, m.time, m.venue, m.status, minutesLabel(m), m._count?.attendance ?? 0, m.images?.length || 0, m.published ? "Yes" : "No", m.notice, m.agenda]))} />
            <DataTable headers={["Meeting","Body","Date & time","Venue","Status","Minutes","Actions"]}>{list.map((m)=><tr key={m.id}><Td><strong>{m.title}</strong><small>{meetingTypeLabel(m.meetingType)}{m.images?.length ? ` · ${m.images.length} photo(s)` : ""}</small></Td><Td>{m.organization?.name||"General"}</Td><Td style={{whiteSpace:"nowrap"}}>{m.date}<small>{m.time||""}</small></Td><Td>{m.venue||"—"}</Td><Td><Status text={m.status} good={m.status==="held"||m.status==="announced"}/></Td><Td><Status text={minutesLabel(m)} good={m.minutesStatus==="finalized"}/></Td><Td><div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"flex-start"}}>
              <button className="ops-act" style={secondary} title="Edit details, minutes and photos" onClick={()=>{setMeetingForm({id:m.id,organizationId:m.organizationId||"",title:m.title,meetingType:m.meetingType,date:m.date,time:m.time||"",venue:m.venue||"",status:m.status,notice:m.notice||"",agenda:m.agenda||"",minutes:m.minutes||"",images:m.images||[],published:m.published}); window.scrollTo({top:0,behavior:"smooth"});}}><Edit2 size={12}/> Edit</button>
              <button className="ops-act" style={secondary} onClick={()=>void openAttendance(m)}><Users size={12}/> Attendance{m._count?.attendance?` (${m._count.attendance})`:""}</button>
              <DocMenu meeting={m} onAction={meetingPdfAction}/>
              {m.minutesStatus!=="finalized" && <button className="ops-act" style={primary} title="Lock the minutes as the official record" onClick={()=>void finalizeMinutesNow(m)}>Finalize</button>}
            </div></Td></tr>)}{!list.length && <tr><td colSpan={7} style={{ padding: 24, textAlign: "center", color: "#777" }}>No meetings match.</td></tr>}</DataTable>
          </>;
        })()}
      </div>}

      {!loading && tab === "overseas" && <div style={{display:"grid",gap:18}}>
        <div style={panel}><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",marginTop:0}}>{chapterForm.id?"Edit Overseas Chapter":"Add Overseas Chapter"}</h2><div className="ops-grid3" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
          <Field labelText="Country" hint="Tip: click the list and type the first letters of the country."><select style={field} value={chapterForm.countryCode} onChange={(e)=>{const code=e.target.value; const opt=countryOptions.find(x=>x.code===code); setChapterForm({...chapterForm,countryCode:code,country:opt?.name||"",flag:code?flagFor(code):""});}}><option value="">Select country</option>{countryOptions.filter((x)=>x.code!=="PK").map((x)=><option key={x.code} value={x.code}>{x.name}</option>)}</select></Field>
          <Field labelText="City / region"><input style={field} value={chapterForm.city} onChange={(e)=>setChapterForm({...chapterForm,city:e.target.value})}/></Field><Field labelText="Year established"><input style={field} value={chapterForm.established} onChange={(e)=>setChapterForm({...chapterForm,established:e.target.value})}/></Field>
          <Field labelText="Coordinator"><input style={field} value={chapterForm.coordinator} onChange={(e)=>setChapterForm({...chapterForm,coordinator:e.target.value})}/></Field><Field labelText="Phone"><input style={field} value={chapterForm.phone} onChange={(e)=>setChapterForm({...chapterForm,phone:e.target.value})}/></Field><Field labelText="Email"><input type="email" style={field} value={chapterForm.email} onChange={(e)=>setChapterForm({...chapterForm,email:e.target.value})}/></Field><Field labelText="Number of members"><input type="number" min="0" style={field} value={chapterForm.members} onChange={(e)=>setChapterForm({...chapterForm,members:Number(e.target.value)})}/></Field>
        </div><div style={{display:"flex",gap:8,marginTop:13}}><button style={primary} onClick={()=>void saveChapter()}><Save size={14}/> Save Chapter</button>{chapterForm.id&&<button style={secondary} onClick={()=>setChapterForm({id:"",countryCode:"",country:"",flag:"",city:"",established:"",coordinator:"",phone:"",email:"",members:0})}>Cancel</button>}</div></div>
        <Toolbar count={chapters.length} countLabel="chapters" onCsv={() => downloadCsv("overseas-chapters", ["Country","City / region","Established","Coordinator","Phone","Email","Members"], chapters.map((c) => [c.country, c.city, c.established, c.coordinator, c.phone, c.email, c.members]))} />
        <DataTable headers={["Country","Location","Coordinator","Contact","Members","Actions"]}>{chapters.map((c)=><tr key={c.id}><Td><strong>{c.flag} {c.country}</strong><small>Est. {c.established||"-"}</small></Td><Td>{c.city||"-"}</Td><Td>{c.coordinator||"-"}</Td><Td>{c.phone||"-"}<small>{c.email||""}</small></Td><Td>{c.members}</Td><Td><div style={{display:"flex",gap:6}}><button style={secondary} onClick={()=>{const match=countryOptions.find(x=>x.name===c.country); setChapterForm({id:c.id,countryCode:match?.code||"PK",country:c.country,flag:c.flag,city:c.city,established:c.established,coordinator:c.coordinator,phone:c.phone,email:c.email,members:c.members});}}><Edit2 size={12}/> Edit</button><button style={secondary} onClick={async()=>{if(confirm("Delete this overseas chapter?")){await deleteOverseasChapter(c.id);await loadAll();}}}><Trash2 size={12}/></button></div></Td></tr>)}</DataTable>
      </div>}

      {!loading && tab === "finance" && <div style={{display:"grid",gap:18}}>
        <div className="ops-grid3" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:12}}><MoneyCard title="Total Credits / Revenue" value={financeSummary.credits} icon={CircleDollarSign}/><MoneyCard title="Total Debits / Expenses" value={financeSummary.debits} icon={ReceiptText}/><MoneyCard title="Current Ledger Balance" value={financeSummary.balance} icon={Landmark}/></div>
        <div style={panel}><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",marginTop:0}}>Post Revenue, Expense or Adjustment</h2><p style={{fontSize:12,color:"#777"}}>Existing member revenue is shown automatically as legacy revenue. New entries receive a permanent ledger serial and receipt/voucher number. Corrections are voided or adjusted, not silently deleted.</p><div className="ops-grid4" style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:12}}>
          <Field labelText="Transaction"><select style={field} value={financeForm.type} onChange={(e)=>{const type=e.target.value as any; setFinanceForm({...financeForm,type,direction:type==="expense"?"debit":type==="revenue"?"credit":financeForm.direction});}}><option value="revenue">Revenue / Receipt</option><option value="expense">Expense / Payment</option><option value="adjustment">Adjustment (+ / -)</option></select></Field>
          {financeForm.type==="adjustment"&&<Field labelText="Adjustment direction"><select style={field} value={financeForm.direction} onChange={(e)=>setFinanceForm({...financeForm,direction:e.target.value as any})}><option value="credit">Plus / Credit</option><option value="debit">Minus / Debit</option></select></Field>}
          <Field labelText="Link approved member (optional)"><select style={field} value={financeForm.memberId} onChange={(e)=>{const member=approvedMembers.find(m=>m.id===e.target.value);setFinanceForm({...financeForm,memberId:e.target.value,partyName:member?.fullName||financeForm.partyName});}}><option value="">No member link</option>{approvedMembers.map((m)=><option key={m.id} value={m.id}>{m.fullName} · {m.memberNo}</option>)}</select></Field>
          <Field labelText="Name / payer / payee"><input style={field} value={financeForm.partyName} onChange={(e)=>setFinanceForm({...financeForm,partyName:e.target.value})}/></Field><Field labelText="Category"><input list="finance-category-options" style={field} value={financeForm.category} onChange={(e)=>setFinanceForm({...financeForm,category:e.target.value})}/><datalist id="finance-category-options"><option value="Membership Fee"/><option value="Family Gala Registration"/><option value="Donation"/><option value="Sponsorship"/><option value="Office Expense"/><option value="Event Expense"/><option value="Printing"/><option value="Welfare Payment"/></datalist></Field>
          <Field labelText="Amount"><input type="number" min="0" step="0.01" style={field} value={financeForm.amount} onChange={(e)=>setFinanceForm({...financeForm,amount:e.target.value})}/></Field><Field labelText="Cash / C-in-book No."><input style={field} value={financeForm.cashBookNo} onChange={(e)=>setFinanceForm({...financeForm,cashBookNo:e.target.value})}/></Field><Field labelText="Payment method"><select style={field} value={financeForm.paymentMethod} onChange={(e)=>setFinanceForm({...financeForm,paymentMethod:e.target.value})}><option>Cash</option><option>Bank Transfer</option><option>Cheque</option><option>Online</option><option>Other</option></select></Field><Field labelText="Date"><input type="date" style={field} value={financeForm.transactionDate} onChange={(e)=>setFinanceForm({...financeForm,transactionDate:e.target.value})}/></Field><Field labelText="External reference"><input style={field} value={financeForm.externalReference} onChange={(e)=>setFinanceForm({...financeForm,externalReference:e.target.value})}/></Field>
        </div><Field labelText="Description / note"><textarea style={{...field,minHeight:72}} value={financeForm.description} onChange={(e)=>setFinanceForm({...financeForm,description:e.target.value})}/></Field><button disabled={!databaseReady||!financeForm.partyName.trim()||!financeForm.amount} style={primary} onClick={()=>void saveFinance()}><Save size={14}/> Post to Ledger</button></div>
        <div style={panel}><div style={{display:"flex",gap:10,justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",marginBottom:12}}><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:0}}>One-Page Ledger</h2><div style={{display:"flex",gap:7,flexWrap:"wrap"}}><input style={{...field,width:230}} placeholder="Search name, receipt, category — 1, 2 or more words" value={financeQuery} onChange={(e)=>setFinanceQuery(e.target.value)}/><select style={{...field,width:150}} value={financeType} onChange={(e)=>setFinanceType(e.target.value)}><option value="all">All</option><option value="revenue">Revenue</option><option value="expense">Expense</option><option value="adjustment">Adjustments</option></select><button style={secondary} onClick={()=>void loadAll()}><RefreshCw size={13}/> Refresh</button><button style={secondary} onClick={()=>downloadCsv("finance-ledger",["S.No","Date","Type","Credit / Debit","Party","Member No","Category","Receipt / Voucher","Transaction No","Cash Book","Payment method","Sender","External reference","Credit","Debit","Status","Issued by","Role","Handled by","Description","Source"],ledger.map((r)=>[r.serialNo??"Legacy",r.transactionDate?String(r.transactionDate).slice(0,10):"",r.type,r.direction,r.partyName,r.member?.memberNo,r.category,r.receiptNo||r.voucherNo,r.transactionNo,r.cashBookNo,r.paymentMethod,r.paymentSenderName,r.externalReference,r.direction==="credit"?r.amount:"",r.direction==="debit"?r.amount:"",(r as any).status,r.issuedByName,r.issuedByRole,r.handledByName,r.description,r.source]))}><Download size={13}/> CSV</button></div></div><div className="ops-table-wrap"><table className="ops-table" style={{width:"100%",borderCollapse:"collapse",fontSize:12}}><thead><tr style={{background:"#f8f5ef"}}>{["S.No.","Date","Party","Category","Receipt / Voucher","Cash Book","Credit","Debit","Issued By","Action"].map(h=><th key={h} style={{padding:"10px",textAlign:"left",color:"#777",fontSize:10,textTransform:"uppercase"}}>{h}</th>)}</tr></thead><tbody>{ledger.map((r)=><tr key={r.id} style={{borderTop:`1px solid ${BORDER}`,opacity:r.status==="void"?.45:1}}><td style={{padding:10}}>{r.serialNo??"Legacy"}</td><td style={{padding:10}}>{asDate(r.transactionDate)}</td><td style={{padding:10}}><strong>{r.partyName}</strong>{r.member?.memberNo&&<small style={{display:"block",color:"#999"}}>{r.member.memberNo}</small>}</td><td style={{padding:10}}>{r.category}</td><td style={{padding:10}}>{r.receiptNo||r.voucherNo||r.transactionNo}</td><td style={{padding:10}}>{r.cashBookNo||"-"}</td><td style={{padding:10,color:GREEN,fontWeight:800}}>{r.direction==="credit"?money(r.amount):"-"}</td><td style={{padding:10,color:"#b42318",fontWeight:800}}>{r.direction==="debit"?money(r.amount):"-"}</td><td style={{padding:10}}>{r.issuedByName||"Legacy"}<small style={{display:"block",color:"#999"}}>{r.issuedByRole?.replace(/_/g," ")||""}</small></td><td style={{padding:10}}><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{r.source==="ledger"&&<button style={secondary} onClick={()=>void downloadReceipt(r)}><Download size={12}/> PDF</button>}{r.source==="ledger"&&r.status!=="void"&&<button style={secondary} onClick={async()=>{const reason=prompt("Reason for voiding this transaction?");if(reason&&reason.trim().length>=3){await voidFinanceTransaction(r.id,reason.trim());await loadAll();}}}>Void</button>}</div></td></tr>)}{!ledger.length&&<tr><td colSpan={10} style={{padding:30,textAlign:"center",color:"#888"}}>No ledger entries found.</td></tr>}</tbody></table></div></div>
      </div>}
      {!loading && tab === "history" && <div style={{ display: "grid", gap: 14 }}>
        <div style={{ ...panel, padding: 14 }}><h2 style={{ color: GREEN, fontFamily: "Playfair Display,serif", margin: 0 }}>Change History</h2><p style={{ fontSize: 14, color: "#555", margin: "6px 0 0" }}>Every post, body and Roles-list change: who did it, when, and why. Nothing is deleted — an archived post or body can be brought back with <strong>Restore</strong> in its tab.</p></div>
        {historyError && <div role="alert" style={{ ...panel, padding: 12, color: "#991b1b" }}>{historyError}</div>}
        {(() => {
          const describe = (h: GovernanceAuditEntry) => { const d = { ...(h.beforeData || {}), ...(h.afterData || {}) }; const who = assignments.find((a) => a.id === h.recordId); const unit = units.find((u) => u.id === h.recordId); return who ? `${who.member?.fullName} — ${who.role} (${who.organization?.name})` : unit ? unit.name : d.designation || d.name || d.role || h.recordId || ""; };
          const list = history.filter((h) => !historySearch.trim() || smartSearchMatch([ACTION_LABELS[h.action] || h.action, h.actorName, h.overrideReason, describe(h)], historySearch));
          return <>
            <Toolbar search={historySearch} onSearch={setHistorySearch} placeholder="Search name, post, action or who changed it" count={list.length} countLabel="changes"
              onCsv={() => downloadCsv("change-history", ["Date","Action","Record","Changed by","Role","Reason"], list.map((h) => [new Date(h.createdAt).toLocaleString("en-GB"), ACTION_LABELS[h.action] || h.action, describe(h), h.actorName, h.actorRole, h.overrideReason]))} />
            <DataTable headers={["When","What happened","Record","Changed by","Reason"]}>{list.map((h) => <tr key={h.id}><Td style={{ whiteSpace: "nowrap" }}>{new Date(h.createdAt).toLocaleDateString("en-GB")}<small>{new Date(h.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</small></Td><Td>{ACTION_LABELS[h.action] || h.action}</Td><Td>{describe(h)}</Td><Td>{h.actorName || "—"}<small>{(h.actorRole || "").replace(/_/g, " ")}</small></Td><Td>{h.overrideReason || "—"}</Td></tr>)}{!list.length && <tr><td colSpan={5} style={{ padding: 24, textAlign: "center", color: "#777" }}>No changes recorded yet.</td></tr>}</DataTable>
          </>;
        })()}
      </div>}
    </main>
  </div>;
}

const ACTION_LABELS: Record<string, string> = {
  assignment_created: "Post assigned", unit_created: "Body added", unit_updated: "Body edited",
  assignment_archived: "Post archived", assignment_archived_duplicate: "Duplicate post archived", assignment_restored: "Post restored", assignment_updated: "Post edited",
  unit_archived: "Body archived", unit_restored: "Body restored", role_created: "Post added to Roles list", role_updated: "Roles list post edited", role_retired: "Post retired", role_restored: "Post restored to Roles list",
};

function Field({ labelText, hint, children }: { labelText: string; hint?: string; children: any }) { return <div style={{marginBottom:10}}><label style={label}>{labelText}</label>{children}{hint && <small className="ops-hint">{hint}</small>}</div>; }
function Toolbar({ search, onSearch, placeholder, count, countLabel = "rows", onCsv, children }: { search?: string; onSearch?: (v: string) => void; placeholder?: string; count: number; countLabel?: string; onCsv: () => void; children?: any }) {
  return <div style={{ ...panel, padding: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
    {onSearch && <input type="search" aria-label="Search" style={{ ...field, flex: "1 1 320px" }} placeholder={placeholder} value={search} onChange={(e) => onSearch(e.target.value)}/>}
    {children}
    <span style={{ color: "#666", fontSize: 14, marginLeft: onSearch ? 0 : "auto" }}>{count} {countLabel}</span>
    <button type="button" style={secondary} onClick={onCsv} title="Download this list with all details"><Download size={14}/> Download CSV</button>
  </div>;
}
// One menu for every meeting document, so each button does one thing.
function DocMenu({ meeting, onAction }: { meeting: GovernanceMeeting; onAction: (m: GovernanceMeeting, type: MeetingDocumentType, mode: "view" | "print" | "download") => any }) {
  const run = (e: any, type: MeetingDocumentType, mode: "view" | "print" | "download") => { e.currentTarget.closest("details")?.removeAttribute("open"); void onAction(meeting, type, mode); };
  const final = meeting.minutesStatus === "finalized";
  return <details className="ops-menu">
    <summary className="ops-act" style={{ ...secondary, cursor: "pointer" }}><FileText size={12}/> Documents ▾</summary>
    <div className="ops-menu-list" role="menu">
      <button role="menuitem" onClick={(e) => run(e, "notice", "view")}><FileText size={14}/> Meeting notice</button>
      <button role="menuitem" onClick={(e) => run(e, "agenda", "view")}><FileText size={14}/> Agenda</button>
      <button role="menuitem" onClick={(e) => run(e, "attendance", "view")}><Users size={14}/> Attendance sheet</button>
      <button role="menuitem" onClick={(e) => run(e, "minutes", final ? "download" : "view")}><FileText size={14}/> {final ? "Final minutes (download)" : "Minutes preview"}</button>
      <button role="menuitem" onClick={(e) => run(e, "package", "download")}><Download size={14}/> Complete file (all in one PDF)</button>
    </div>
  </details>;
}
function Status({ text, good=false }: { text:string; good?:boolean }) { return <span style={{display:"inline-flex",padding:"3px 8px",borderRadius:999,background:good?"#dcfce7":"#f3f4f6",color:good?"#166534":"#555",fontSize:10,fontWeight:800,textTransform:"capitalize"}}>{text.replace(/_/g," ")}</span>; }
function Td({ children, style }: { children:any; style?: React.CSSProperties }) { return <td style={{padding:"12px 12px",verticalAlign:"top",borderTop:`1px solid ${BORDER}`,fontSize:14,...style}}>{children}</td>; }
function DataTable({ headers, children }: { headers:string[]; children:any }) { return <div style={panel}><div className="ops-table-wrap"><table className="ops-table" style={{width:"100%",borderCollapse:"collapse"}}><thead><tr style={{background:"#f8f5ef"}}>{headers.map(h=><th key={h} style={{padding:"10px 12px",textAlign:"left",fontSize:10,color:"#777",textTransform:"uppercase",letterSpacing:".03em"}}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div></div>; }
function MoneyCard({ title, value, icon: Icon }: { title:string; value:number; icon:any }) { return <div style={panel}><Icon size={20} color={GOLD}/><p style={{fontSize:11,color:"#777",textTransform:"uppercase",fontWeight:800,margin:"10px 0 4px"}}>{title}</p><strong style={{fontFamily:"Playfair Display,serif",color:GREEN,fontSize:24}}>{money(value)}</strong></div>; }
