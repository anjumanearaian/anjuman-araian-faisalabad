import { COUNTRY_CHOICES } from "../lib/countries";
import { ChildGender } from "../components/ChildGender";
import { CardsToday } from "../components/admin/CardsToday";
import { AddedCategoryOptions, useCategoryNames } from "../components/AddedCategoryOptions";
import { MemberChangeReviewPanel } from "../components/admin/MemberChangeReviewPanel";
import { apiClient } from "../lib/apiClient";
import { MembershipNotificationStatus } from "../components/admin/MembershipNotificationStatus";
import { memberCardReadiness } from "../lib/memberCardReadiness";
import { registryMatchesSavedMember } from "../lib/memberReconciliation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { missingOfficeFields, officeProfilePatch, officeContactReadback, officeMemberView, historicalBatchEligible, officePaymentChanges, type OfficeMemberView } from "../lib/memberOfficeEdit";
import { useAdmin } from "../context/AdminContext";
import {
  Member,
  MemberAuditRow,
  MemberStatus,
  createAdminMember,
  deleteMember,
  fetchAdminMembers,
  fetchArchivedMembers,
  fetchMemberAudit,
  restoreMember,
  updateMember,
  recordHistoricalMembershipPayment,
  reactivateHistoricalMember,
  fetchHistoricalPaymentRegister,
  confirmHistoricalReceipt,
  downloadHistoricalReceipt,
  printHistoricalReceipt,
  sendHistoricalNotice,
  sendHistoricalFinanceNotice,
  recordHistoricalMembershipBatch,
  type HistoricalPaymentRegisterRow,
  updateMemberStatus,
  educationLevels,
  occupations,
  provinces,
  bloodGroups,
  blankFamily,
  childEducationLevels,
  casteBiradariSuggestions,
  religiousSectSuggestions,
  structuredOptionForEdit,
  joinStructuredOption,
} from "../lib/memberStore";
import { smartSearchSort } from "../lib/searchUtils";
import { citiesForProvince, districtForCity } from "../lib/pakistanLocations";
import { adminReviewMatchRequest, fetchAdminMatchRequests } from "../lib/matrimonialStore";
import { printMemberFormV2 } from "../lib/memberPrint";
import { MemberFeeReview, ProtectedSummaryActions } from "../components/admin/ProtectedSummaryActions";
import { MemberDataExportPanel } from "../components/admin/MemberDataExportPanel";
import { MemberDocumentsUpload } from "../components/admin/MemberDocumentsUpload";
import { HistoricalMembersPanel, HistoricalReviewDialog } from "../components/admin/HistoricalMembersPanel";
import { ExecutiveDuesPanel, DataHealthPanel } from "../components/admin/DataHubPanels";
import logo from "../../imports/logo.png";
import { Bell, Archive, ArrowLeft, CheckCircle, Crown, Heart, History, Lock, MessageCircle, Plus, Printer, RefreshCw, RotateCcw, Search, ShieldCheck, UserCog, Users, X } from "lucide-react";
import { canonicalMembershipType, membershipLabel } from "../lib/membershipCategory";
import { findFee, termMonths } from "../../../backend/lib/membershipFees";
import { getSiteSettings } from "../lib/settingsStore";
import { smartSearchMatch } from "../lib/smartSearch";
import { RestoreReasonDialog } from "../components/admin/RestoreReasonDialog";
import { WhatsAppSendDialog } from "../components/admin/WhatsAppSendDialog";
import { feeIsDue, memberFeeMessage, memberStatusMessage } from "../lib/whatsapp";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

const MEMBERSHIP_LABELS: Record<string, string> = {
  ordinary: "Annual Membership",
  annual: "Annual Membership",
  life: "Lifetime Membership",
  lifetime: "Lifetime Membership",
  patron: "Patron Membership",
  overseas: "Overseas Annual Membership",
  overseas_life: "Overseas Lifetime Membership",
};

function membershipTypeLabel(value?: string | null) {
  // GOV-03/14: one label source; legacy spellings ("Ordinary Member", "Patron") are normalised.
  if (!value) return "Not specified";
  const code = canonicalMembershipType(value);
  // Official form wording ("Lifetime Membership" / "Annual Membership") is kept; only the lookup is normalised.
  return code ? (MEMBERSHIP_LABELS[code] || membershipLabel(code)) : (MEMBERSHIP_LABELS[String(value).trim().toLowerCase()] || String(value));
}

function annualExpiryDate(member: Member) {
  // GOV-03/14: how long a membership lasts comes from its approved category (null = for life).
  const months = termMonths(findFee(getSiteSettings().membershipTiers || [], member.membershipType));
  if (!months || !member.approvedAt) return null;
  const approved = new Date(member.approvedAt);
  if (Number.isNaN(approved.getTime())) return null;
  const expiry = new Date(approved);
  expiry.setMonth(expiry.getMonth() + months);
  return expiry;
}

function annualExpiryState(member: Member): "not_annual" | "active" | "expiring" | "expired" {
  const expiry = annualExpiryDate(member);
  if (!expiry) return "not_annual";
  if (member.status === "expired") return "expired";
  const today = new Date(); today.setHours(0,0,0,0);
  const end = new Date(expiry); end.setHours(0,0,0,0);
  const days = Math.ceil((end.getTime() - today.getTime()) / 86400000);
  if (days < 0) return "expired";
  if (days <= 30) return "expiring";
  return "active";
}

const blankMember = () => ({
  formNo: "", memberNo: "", fullName: "", fatherName: "", cnic: "", dob: "", gender: "male", bloodGroup: "",
  email: "", phone: "", whatsapp: "", address: "", localArea: "", city: "Faisalabad", district: "Faisalabad", province: "Punjab", country: "Pakistan",
  education: "Other", educationDetail: "", occupation: "Other", occupationDetail: "", designation: "", institutionName: "", businessName: "",
  membershipType: "ordinary", paymentStatus: "pending", status: "pending", showOnPortal: true, showOnWeb: false,
  photoUrl: "", cnicFrontUrl: "", cnicBackUrl: "", paymentProofUrl: "", additionalPhotos: [] as string[], adminNote: "",
  referrerMemberId: "", referralStatus: "not_provided", familyInfo: blankFamily(), children: [] as any[],
});

export function AdminMemberCenterPage() {
  useCategoryNames();
  const { role } = useAdmin();
  const isAdmin = ["admin", "super_admin", "welfare_manager"].includes(role || "");
  const isSuperAdmin = role === "super_admin";
  const [members, setMembers] = useState<Member[]>([]);
  const [archivedMembers, setArchivedMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState(()=>new URLSearchParams(window.location.search).get("q")||"");
  const [statusFilter, setStatusFilter] = useState<"all" | MemberStatus>("all");
  const [membershipFilter, setMembershipFilter] = useState("all");
  const [expiryFilter, setExpiryFilter] = useState<"all" | "active" | "expiring" | "expired">("all");
  const [params, setParams] = useSearchParams();
  const view = officeMemberView(params.get("tab"), isSuperAdmin);
  const setView = (next: OfficeMemberView) => setParams(previous => {
    const updated = new URLSearchParams(previous);
    if (next === "members") updated.delete("tab"); else updated.set("tab", next);
    updated.delete("q");
    return updated;
  });
  const [selected, setSelected] = useState<Member | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, any>>(blankMember());
  const editBaseline = useRef<Record<string, any> | null>(null);
  const [saving, setSaving] = useState(false);
  const [historicalReview, setHistoricalReview] = useState<Member | null>(null);
  const [whatsappFor, setWhatsappFor] = useState<Member | null>(null);
  const [restoreFor, setRestoreFor] = useState<{ name: string; memberNo?: string; done: (reason?: string) => void } | null>(null);
  const [matchRequests, setMatchRequests] = useState<any[]>([]);
  const [auditFor, setAuditFor] = useState<Member | null>(null);
  const [auditRows, setAuditRows] = useState<MemberAuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const registryReadVersion = useRef(0);
  const registryScroll = useRef<HTMLDivElement>(null);
  const [registryHorizontal, setRegistryHorizontal] = useState({ offset: 0, max: 0 });
  const syncRegistryHorizontal = () => {
    const el = registryScroll.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const offset = Math.min(max, Math.max(0, el.scrollLeft));
    setRegistryHorizontal(previous => previous.offset === offset && previous.max === max ? previous : { offset, max });
  };
  const scrollRegistry = (direction: number) => registryScroll.current?.scrollBy({ left: direction * 360, behavior: "auto" });
  useEffect(() => {
    const el = registryScroll.current;
    if (!el || view !== "members" || !isAdmin) return;
    syncRegistryHorizontal();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncRegistryHorizontal) : null;
    observer?.observe(el);
    const table = el.querySelector("table");
    if (table) observer?.observe(table);
    window.addEventListener("resize", syncRegistryHorizontal);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncRegistryHorizontal);
    };
  }, [view, isAdmin]);
  const loadMembers = async (afterWrite = false): Promise<Member[] | null> => {
    if (!isAdmin) return null;
    const version = ++registryReadVersion.current;
    setLoading(true); setError("");
    try {
      const rows = await fetchAdminMembers();
      if (version !== registryReadVersion.current) return null;
      setMembers(rows);
      return rows;
    } catch (e: any) {
      if (version === registryReadVersion.current) {
        setMessage("");
        setError(afterWrite ? "Change submitted, but the registry could not be refreshed. Use Refresh before editing again. " + (e?.message || "") : (e?.message || "Could not load members."));
      }
      return null;
    } finally {
      if (version === registryReadVersion.current) setLoading(false);
    }
  };

  const loadArchived = async () => {
    if (!isSuperAdmin) return;
    setLoading(true); setError("");
    try { setArchivedMembers(await fetchArchivedMembers()); }
    catch (e: any) { setError(e?.message || "Could not load archived members."); }
    finally { setLoading(false); }
  };

  const loadMatches = async () => {
    if (!isAdmin) return;
    setLoading(true); setError("");
    try { setMatchRequests(await fetchAdminMatchRequests()); }
    catch (e: any) { setError(e?.message || "Could not load match requests."); }
    finally { setLoading(false); }
  };

  useEffect(() => { void loadMembers(); }, [isAdmin]);
  useEffect(() => {
    if (view === "matches") void loadMatches();
    if (view === "archived") void loadArchived();
  }, [view, isAdmin, isSuperAdmin]);

  const filtered = useMemo(() => {
    const base = members.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (membershipFilter !== "all" && String(m.membershipType || "") !== membershipFilter) return false;
      if (expiryFilter !== "all" && annualExpiryState(m) !== expiryFilter) return false;
      return true;
    });
    if (search.trim()) return smartSearchSort(base, search, (m) => [m.formNo, m.memberNo, m.fullName, m.fatherName, m.cnic, m.phone, m.whatsapp, m.email, m.city, m.district, m.localArea, m.occupation, m.designation, m.institutionName, membershipTypeLabel(m.membershipType)], (m) => m.fullName);
    return [...base].sort((a, b) => {
      const byCreated = new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      return byCreated || String(b.memberNo || "").localeCompare(String(a.memberNo || ""));
    });
  }, [members, search, statusFilter, membershipFilter, expiryFilter]);

  const birthdaysToday = useMemo(() => {
    const now = new Date(Date.now() + 5 * 60 * 60 * 1000);
    const md = now.toISOString().slice(5, 10);
    const monthDay = (value?: string | null) => {
      const raw = String(value || "").trim();
      const match = raw.match(/(?:^|\D)(\d{4})-(\d{2})-(\d{2})(?:\D|$)/) || raw.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/);
      if (!match) return "";
      const [year, month, day] = match[1].length === 4 ? [Number(match[1]), Number(match[2]), Number(match[3])] : [Number(match[3]), Number(match[2]), Number(match[1])];
      const date = new Date(Date.UTC(year, month - 1, day));
      if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || date > new Date()) return "";
      return date.toISOString().slice(5, 10);
    };
    return members.flatMap((m) => {
      if (m.status !== "approved") return [];
      const rows: Array<{ label: string; memberNo: string }> = [];
      if (monthDay(m.dob) === md) rows.push({ label: m.fullName, memberNo: m.memberNo });
      for (const child of m.children || []) if (monthDay(child.dob) === md) rows.push({ label: `${child.fullName} (child of ${m.fullName})`, memberNo: m.memberNo });
      return rows;
    });
  }, [members]);

  const filteredArchived = useMemo(() => smartSearchSort(
    archivedMembers,
    search,
    (m) => [m.formNo, m.memberNo, m.fullName, m.fatherName, m.cnic, m.phone, m.email, m.city, m.archiveReason, m.archivedByName],
    (m) => m.fullName,
  ), [archivedMembers, search]);

  const startAdd = () => {
    editBaseline.current = null; setSelected(null); setForm(blankMember()); setShowForm(true); setMessage(""); setError("");
  };

  const startEdit = (m: Member) => {
    const edu = structuredOptionForEdit(m.education, educationLevels);
    const occ = structuredOptionForEdit(m.occupation, occupations);
    setSelected(m);
    const initial = {
      formNo: m.formNo || "", memberNo: m.memberNo || "", fullName: m.fullName || "", fatherName: m.fatherName || "", cnic: m.cnic || "", dob: m.dob || "",
      gender: m.gender || "male", bloodGroup: m.bloodGroup || "", email: m.email || "", phone: m.phone || "", whatsapp: m.whatsapp || "", address: m.address || "",
      localArea: m.localArea || "", city: m.city || "", district: m.district || districtForCity(m.city || ""), province: m.province || ((m.country || "Pakistan") === "Pakistan" ? "Punjab" : ""), country: m.country || "Pakistan",
      education: edu.base || "Other", educationDetail: edu.detail || "", occupation: occ.base || "Other", occupationDetail: occ.detail || "",
      designation: m.designation || "", institutionName: m.institutionName || "", businessName: m.businessName || "",
      membershipType: m.membershipType || "ordinary", paymentStatus: m.paymentStatus || "pending", status: m.status,
      showOnPortal: Boolean(m.showOnPortal), showOnWeb: Boolean(m.showOnWeb),
      photoUrl: m.photoUrl || "", cnicFrontUrl: m.cnicFrontUrl || "", cnicBackUrl: m.cnicBackUrl || "", paymentProofUrl: m.paymentProofUrl || "",
      additionalPhotos: Array.isArray(m.additionalPhotos) ? m.additionalPhotos : [], adminNote: m.adminNote || "",
      referrerMemberId: m.referrerMemberId || "", referralStatus: m.referralStatus || (m.referrerMemberId ? "pending" : "not_provided"),
      familyInfo: { ...blankFamily(), ...(m.familyInfo || m.family || {}) }, children: (m.children || []).map((c) => ({ ...c })),
    };
    editBaseline.current = structuredClone(initial);
    setForm(initial);
    setShowForm(true); setMessage(""); setError("");
  };

  const saveMember = async (profileOnly = Boolean(selected)) => {
    if (saving) return;
    if (selected && !editBaseline.current) { setError("Reopen the member record before saving."); return; }
    if (missingOfficeFields(form, selected ? editBaseline.current! : undefined).length) {
      setError("Full name, father name, CNIC and phone are required."); return;
    }
    if (profileOnly && selected && officePaymentChanges(editBaseline.current!, form) && !window.confirm("Save profile information only? Payment proof, payment status and application status edits will not be saved. Use the separate payment/status action to apply those changes.")) return;
    const recordHistorical = Boolean(!profileOnly && selected && form.paymentStatus === "recorded" && selected.paymentStatus !== "recorded");
    let historicalNote = "";
    if (recordHistorical) {
      if (selected?.status !== "approved") { setError("No changes saved. This member is not yet Approved. Close the form and use Historical Reactivation on the member row to restore both membership and historical payment together."); return; }
      if (!["admin", "super_admin"].includes(role || "")) { setError("Admin access required."); return; }
      if (selected?.paymentStatus === "submitted" && !isSuperAdmin) { setError("Only Super Admin may review a Submitted historical record."); return; }
      const note = prompt("Confirm the existing fee really was paid before the online system. Enter the old receipt/register reference or administrative confirmation. No new revenue or receipt will be posted.");
      if (!note || note.trim().length < 5) { setError("No changes saved. Enter a verified original receipt/register reference (at least 5 characters) to record an old payment."); return; }
      historicalNote = note.trim();
    }
    // Ask before anything is saved, so Cancel leaves the whole record unchanged.
    const restoring = Boolean(!profileOnly && selected && form.status === "approved" && !["approved", "expired"].includes(selected.status) && selected.membershipBasis === "historical");
    const restoreNote = restoring ? await restoreReason(selected!) : undefined;
    if (restoring && !restoreNote) return;
    setSaving(true); setError(""); setMessage("");
    const payload: Record<string, any> = {
      ...form,
      district: form.country === "Pakistan" ? districtForCity(form.city) : "",
      education: joinStructuredOption(form.education, form.educationDetail),
      occupation: joinStructuredOption(form.occupation, form.occupationDetail),
      referrerMemberId: form.referrerMemberId || null,
      referralStatus: form.referrerMemberId ? form.referralStatus : "not_provided",
      additionalPhotos: Array.isArray(form.additionalPhotos) ? form.additionalPhotos : [],
      familyInfo: { ...form.familyInfo, childrenCount: String((form.children || []).filter((c: any) => String(c.fullName || "").trim()).length), childrenDetails: selected ? (form.familyInfo?.childrenDetails || "") : "" },
      children: (form.children || []).filter((c: any) => String(c.fullName || "").trim()).map((c: any) => ({ id: c.id, fullName: c.fullName, dob: c.dob || "", education: c.education || "", gender: c.gender || "" })),
    };
    delete payload.educationDetail; delete payload.occupationDetail; delete payload.status;
    let savedId: string | undefined;
    let correctionSaved = false;
    let changedContact: Record<string, unknown> = {};
    try {
      if (selected) {
        if (recordHistorical || form.paymentStatus === (selected.paymentStatus || "pending")) delete payload.paymentStatus;
        const patch = officeProfilePatch(editBaseline.current!, form, payload, profileOnly);
        changedContact = patch;
        if (Object.keys(patch).length) {
          await updateMember(selected.id, patch, { showAlert: false });
          correctionSaved = true;
        }
        savedId = selected.id;
        if (recordHistorical) { await recordHistoricalMembershipPayment(selected.id, historicalNote); correctionSaved = true; }
        if (!profileOnly && form.status && form.status !== selected.status) { await updateMemberStatus(selected.id, form.status, undefined, form.adminNote, restoreNote); correctionSaved = true; }
      } else {
        const created = await createAdminMember({ ...payload, status: form.status });
        savedId = created.id;
        correctionSaved = true;
      }
      setShowForm(false); setSelected(null);
      const rows = await loadMembers(true);
      if (!rows) return;
      const refreshed = rows.find(row => row.id === savedId);
      if (!registryMatchesSavedMember(rows, savedId, profileOnly && selected ? { ...form, status: selected.status, membershipType: selected.membershipType } : form) || !officeContactReadback(refreshed ? { ...refreshed } : undefined, changedContact) || (recordHistorical && refreshed?.paymentStatus !== "recorded")) {
        setError("The saved member could not be reconciled with the refreshed registry. Review the record before making another change.");
        return;
      }
      setMessage(selected ? (profileOnly ? "Profile saved independently; payment and approval status unchanged by this action." : "Member record saved and registry refreshed.") : "Member added and registry refreshed.");
    } catch (e: any) {
      if (correctionSaved) {
        setShowForm(false); setSelected(null);
        await loadMembers(true);
        setError("Member details were saved, but the remaining action could not be confirmed. Review the refreshed record before retrying. " + (e?.message || ""));
      } else {
        setError(e?.message || "Could not save member.");
      }
    } finally { setSaving(false); }
  };

  // GOV-14: a historical membership is restored by a Super Admin with a written reason, not by a payment.
  const restoreReason = (m: Pick<Member, "fullName" | "memberNo">) => new Promise<string | undefined>((resolve) => {
    if (!isSuperAdmin) { setError("Only a Super Admin can restore a historical membership."); resolve(undefined); return; }
    setRestoreFor({ name: m.fullName, memberNo: m.memberNo, done: (reason) => { setRestoreFor(null); resolve(reason); } });
  });

  const approve = async (m: Member) => {
    const historical = m.membershipBasis === "historical" && m.status !== "expired";
    if (!historical && !confirm(`Approve ${m.fullName}? Payment must already be Received, Verified or Recorded.`)) return;
    const reason = historical ? await restoreReason(m) : undefined; if (historical && !reason) return;
    try { await updateMemberStatus(m.id, "approved", undefined, m.adminNote, reason); setMessage(`${m.fullName} approved.`); await loadMembers(); }
    catch (e: any) { setError(e?.message || "Approval failed."); }
  };

  const reactivateLegacy = async (m: Member) => {
    if (!isSuperAdmin || saving) return;
    setError(""); setMessage("");
    const reference = prompt("Enter the verified original receipt/register reference for this previously paid membership. Do not use a new payment reference.");
    if (!reference) return;
    if (reference.trim().length < 5) { setError("A verified historical reference is required."); return; }
    const reason = prompt("Reason the previous membership status was incorrect (required).");
    if (!reason) return;
    if (reason.trim().length < 10) { setError("Enter a clear administrative correction reason."); return; }
    let identityReviewReference: string | undefined;
    if (confirm("Was the CNIC incomplete in the old imported record, and have you verified the current identity against BOTH saved CNIC documents and the original membership register? OK = confirm this specific legacy identity correction. Cancel = require an exact historical identity match.")) {
      const reviewed = prompt("Enter the office identity-review reference (not a CNIC number).");
      if (!reviewed || reviewed.trim().length < 5) { setError("A verified identity-review reference is required; nothing was saved."); return; }
      identityReviewReference = reviewed.trim();
    }
    if (!confirm(`Restore the original membership ${m.memberNo} as Approved / Recorded? Confirm the old payment and membership evidence were reviewed. No new revenue or receipt will be created.`)) return;
    setSaving(true);
    try {
      await reactivateHistoricalMember(m.id, m.updatedAt, reference.trim(), reason.trim(), identityReviewReference);
      const rows = await loadMembers(true);
      const restored = rows?.find(row => row.id===m.id);
      if (!restored || restored.status!=="approved" || restored.paymentStatus!=="recorded") { setError("Reactivation could not be confirmed in the registry. Refresh before retrying."); return; }
      setMessage("Original membership restored as Approved / Recorded. Card: "+memberCardReadiness(restored)+". No new receipt or revenue was created.");
    } catch (e:any) { setError(e?.message || "Historical reactivation failed."); }
    finally { setSaving(false); }
  };

  const resubmitExisting = async (m: Member) => {
    if(!isSuperAdmin||saving)return;
    const reason=prompt("Describe the corrected documents or application details. This returns the existing applicant to review, without approving payment.");
    if(!reason || reason.trim().length<10)return;
    setSaving(true);setMessage("");setError("");
    try {
      const result=await apiClient<{status:string;message:string}>(`/members/${m.id}/resubmit`,{method:"POST",body:JSON.stringify({reason:reason.trim(),expectedUpdatedAt:m.updatedAt})});
      const rows=await loadMembers(true);
      if(result.status!=="pending" || rows?.find(row=>row.id===m.id)?.status!=="pending") {setError("Resubmission could not be confirmed. Refresh before retrying.");return;}
      setMessage(result.message);
    }catch(e:any){setError(e?.message||"Resubmission failed.");}
    finally{setSaving(false);}
  };

  const reject = async (m: Member) => {
    const reason = prompt(`Reason for rejecting ${m.fullName}:`, m.rejectionReason || "");
    if (reason === null) return;
    try { await updateMemberStatus(m.id, "rejected", reason, m.adminNote); setMessage(`${m.fullName} application rejected.`); await loadMembers(); }
    catch (e: any) { setError(e?.message || "Rejection failed."); }
  };

  const toggleSuspend = async (m: Member) => {
    const nextStatus: MemberStatus = m.status === "suspended" ? "approved" : "suspended";
    const historical = nextStatus === "approved" && m.membershipBasis === "historical";
    if (!historical && !confirm(`${nextStatus === "suspended" ? "Suspend" : "Reactivate"} ${m.fullName}?`)) return;
    const reason = historical ? await restoreReason(m) : undefined; if (historical && !reason) return;
    try { await updateMemberStatus(m.id, nextStatus, undefined, m.adminNote, reason); setMessage(`${m.fullName} is now ${nextStatus}.`); await loadMembers(); }
    catch (e: any) { setError(e?.message || "Status update failed."); }
  };

  const archiveMember = async (m: Member) => {
    if (!isSuperAdmin) { setError("Only Super Admin can archive a member record."); return; }
    if (!confirm(`Archive ${m.fullName} (${m.memberNo})? It will disappear from the active registry but no data or files will be deleted.`)) return;
    const reason = prompt("Archive reason (required):", "Archived after administrative review");
    if (!reason || reason.trim().length < 3) return;
    try { await deleteMember(m.id, reason.trim()); setMessage(`${m.fullName} archived. The record is preserved and can be restored.`); await loadMembers(); }
    catch (e: any) { setError(e?.message || "Archive failed."); }
  };

  const restoreArchived = async (m: Member) => {
    if (!isSuperAdmin) return;
    const reason = prompt(`Restore ${m.fullName} to the active registry?`, "Restored after Super Admin review");
    if (!reason || reason.trim().length < 3) return;
    try { await restoreMember(m.id, reason.trim()); setMessage(`${m.fullName} restored to the active registry.`); await Promise.all([loadMembers(), loadArchived()]); }
    catch (e: any) { setError(e?.message || "Restore failed."); }
  };

  const quickUpdate = async (m: Member, partial: Record<string, any>) => {
    setError(""); setMessage("");
    try {
      if (partial.paymentStatus === "recorded") {
        if (m.paymentStatus === "recorded") return;
        if (m.status !== "approved") { setError("No changes saved. Use Historical Reactivation to restore the existing membership and historical payment together."); return; }
        if (!["admin", "super_admin"].includes(role || "")) { setError("Admin access required."); return; }
        if (m.paymentStatus === "submitted" && !isSuperAdmin) { setError("Only Super Admin may review a Submitted historical record."); return; }
        const note = prompt("Confirm the existing fee really was paid before the online system. Enter the old receipt/register reference or administrative confirmation. No new revenue or receipt will be posted.");
        if (!note || note.trim().length < 5) return;
        await recordHistoricalMembershipPayment(m.id, note.trim());
        const rows = await loadMembers(true);
        if (rows?.find(row => row.id === m.id)?.paymentStatus !== "recorded") { setError("Recorded status could not be confirmed. Review the registry before retrying."); return; }
        setMessage("Historical payment recorded. No new revenue or receipt created.");
      } else { await updateMember(m.id, partial as any, { showAlert: false }); await loadMembers(true); }
    }
    catch (e: any) { setError(e?.message || "Update failed."); }
  };

  const reviewMatch = async (id: string, action: "forward" | "reject" | "close") => {
    const note = action === "reject" ? (prompt("Admin note / rejection reason (optional):") || "") : "";
    try { await adminReviewMatchRequest(id, action, note); await loadMatches(); setMessage(`Match request updated.`); }
    catch (e: any) { setError(e?.message || "Could not update match request."); }
  };

  const openAudit = async (m: Member) => {
    if (!isSuperAdmin) return;
    setAuditFor(m); setAuditRows([]); setAuditLoading(true); setError("");
    try { setAuditRows(await fetchMemberAudit(m.id)); }
    catch (e: any) { setError(e?.message || "Member audit history could not be loaded."); }
    finally { setAuditLoading(false); }
  };

  if (!isAdmin) {
    // An emailed request link must survive the sign-in step.
    if (params.get("request")) { try { sessionStorage.setItem("aea_admin_return", window.location.pathname + window.location.search); } catch { /* sign-in still works */ } }
    return <div style={{ minHeight: "100vh", background: "#f8f5ef", display: "grid", placeItems: "center", padding: 24 }}><div style={{ background: "white", maxWidth: 520, padding: 34, borderRadius: 14, boxShadow: "0 8px 35px rgba(0,0,0,.08)", textAlign: "center" }}><ShieldCheck size={38} color={GREEN} /><h2 style={{ color: GREEN }}>Admin authorization required</h2><p style={{ color: "#666", lineHeight: 1.7 }}>Sign in from the main Admin Panel first, then open the Member & Approval Center.</p><Link to="/admin" style={{ display: "inline-block", background: GREEN, color: "white", padding: "10px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 700 }}>Open Admin Panel</Link></div></div>;
  }

  return <div style={{ minHeight: "100vh", background: "#f8f5ef", fontFamily: "'Lato', sans-serif" }}>
    <header style={{ background: GREEN, color: "white", borderBottom: `4px solid ${GOLD}` }}><div style={{ maxWidth: 1240, margin: "0 auto", padding: "18px 22px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}><div style={{ display: "flex", alignItems: "center", gap: 14 }}><img src={logo} alt="Anjuman e Araian" style={{ width: 52, height: 52, objectFit: "contain", background: "white", borderRadius: 50, padding: 3 }} /><div><h1 style={{ margin: 0, fontFamily: "'Playfair Display', serif", fontSize: 23 }}>Member & Approval Center</h1><p style={{ margin: "4px 0 0", color: "rgba(255,255,255,.72)", fontSize: 12 }}>Anjuman-e-Araian Faisalabad</p></div></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Link to="/admin/operations" style={{ color: "white", textDecoration: "none", border: `1px solid ${GOLD}`, padding: "8px 12px", borderRadius: 7, fontWeight: 700, fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}><Crown size={14} /> Governance & Operations</Link><Link to="/admin" style={{ color: "white", textDecoration: "none", border: "1px solid rgba(255,255,255,.25)", padding: "8px 12px", borderRadius: 7, fontWeight: 700, fontSize: 12, display: "inline-flex", alignItems: "center", gap: 5 }}><ArrowLeft size={14} /> Main Admin Panel</Link></div></div></header>
    <main style={{ maxWidth: 1240, margin: "0 auto", padding: "26px 22px 60px" }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}><button onClick={() => { setView("members"); setSearch(""); }} style={tabButton(view === "members")}><Users size={15} /> Members & Approvals</button>{isSuperAdmin&&<button onClick={() => { setView("archived"); setSearch(""); }} style={tabButton(view === "archived")}><Archive size={15} /> Archived Members</button>}<button onClick={() => { setView("matches"); setSearch(""); }} style={tabButton(view === "matches")}><Heart size={15} /> Matrimonial Match Requests</button>
        <button type="button" aria-pressed={view === "notifications"} onClick={() => setView("notifications")} style={tabButton(view === "notifications")}>
          <Bell size={15} aria-hidden="true" /> Notifications & Reminders
        </button>{isSuperAdmin && <button type="button" onClick={() => setView("historical-members")} style={tabButton(view === "historical-members")}><History size={15}/> Historical Members</button>}{isSuperAdmin && <button type="button" onClick={() => setView("historical")} style={tabButton(view === "historical")}><History size={15}/> Historical Payment Register</button>}{isSuperAdmin && <button type="button" onClick={() => setView("executive-dues")} style={tabButton(view === "executive-dues")}><Crown size={15}/> Executive Dues</button>}{isSuperAdmin && <button type="button" onClick={() => setView("data-health")} style={tabButton(view === "data-health")}><ShieldCheck size={15}/> Data Health</button>}
      </div>
      {message && <Notice success text={message} />}{error && <Notice text={error} />}
      <MemberChangeReviewPanel onApplied={() => void loadMembers(true)} onOpenProfile={(id) => { const member = members.find((m) => m.id === id); if (member) startEdit(member); else setError("The member list is still loading. Try again in a moment."); }} />

      {view === "historical" && isSuperAdmin && <HistoricalPaymentRegister onRecorded={() => { void loadMembers(true); }} onOpenProfile={async (id) => { const rows = await loadMembers(); const member = rows?.find(row => row.id === id); if (member) startEdit(member); else setError("Member could not be loaded. Refresh the registry and review archive status."); }} />}
      {view === "historical-members" && isSuperAdmin && <HistoricalMembersPanel onChanged={() => { void loadMembers(true); }} onOpenProfile={async (id) => { const rows = await loadMembers(); const member = rows?.find(row => row.id === id); if (member) startEdit(member); else setError("Member could not be loaded. Check the Archived Members tab."); }} />}
      {restoreFor && <RestoreReasonDialog name={restoreFor.name} memberNo={restoreFor.memberNo} onCancel={() => restoreFor.done()} onConfirm={(reason) => restoreFor.done(reason)} />}
      {whatsappFor && <MemberWhatsAppDialog member={whatsappFor} onClose={() => setWhatsappFor(null)} />}
      {historicalReview && <HistoricalReviewDialog member={historicalReview} onClose={() => setHistoricalReview(null)} onDone={(msg) => { setHistoricalReview(null); setMessage(msg); void loadMembers(true); }} />}
      {view === "notifications" && <MembershipNotificationStatus />}
      {view === "members" && <>
        <div style={{ padding: "10px 13px", border: "1px solid #d7e2da", background: "#f2f8f4", borderRadius: 8, marginBottom: 14, color: "#526059", fontSize: 12, display: "flex", gap: 8, alignItems: "center" }}><Lock size={15} color={GREEN}/><span><b>Record protection:</b> member records are never physically deleted. Only Super Admin can archive them, and every create/update/archive/restore is retained in the permanent audit trail.</span></div>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(8,minmax(0,1fr))", gap: 12, marginBottom: 12 }} className="stats-grid"><Stat label="Total Members" value={members.length} /><Stat label="Pending" value={members.filter((m) => m.status === "pending").length} /><Stat label="Approved" value={members.filter((m) => m.status === "approved").length} /><Stat label="Expiring ≤30 Days" value={members.filter((m) => annualExpiryState(m) === "expiring").length} /><Stat label="Expired / Renewal Due" value={members.filter((m) => annualExpiryState(m) === "expired").length} /><Stat label="Birthdays Today" value={birthdaysToday.length} /><Stat label="Suspended" value={members.filter((m) => m.status === "suspended").length} /><Stat label="Payment Pending" value={members.filter((m) => !["received", "verified", "recorded"].includes(String(m.paymentStatus || ""))).length} /></section><CardsToday children={birthdaysToday.map((x) => x.label).filter((x) => x.includes("(child of "))}/>
        <section style={panelStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}><div><h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", margin: 0, fontSize: 20 }}>Member Registry</h2><p style={{ color: "#777", fontSize: 12, margin: "4px 0 0" }}>Newest registrations appear first. Sr. No. shows the current list order; Registration / Member No. remains the permanent member reference. Search, approve, edit, upload documents, print and publish from one protected registry.</p></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button onClick={() => void loadMembers()} style={secondaryButton}><RefreshCw size={14} /> Refresh</button>{(role === "admin" || isSuperAdmin) && <MemberDataExportPanel members={members} />}<button onClick={startAdd} style={primaryButton}><Plus size={14} /> Add Member</button></div></div>
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr .7fr .8fr .8fr auto", gap: 10, marginBottom: 16 }} className="filter-grid"><div style={{ position: "relative" }}><Search size={16} color="#999" style={{ position: "absolute", left: 12, top: 11 }} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, CNIC, phone, Registration / Member No..." style={{ ...fieldStyle, paddingLeft: 36 }} /></div><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} style={fieldStyle}><option value="all">All Statuses</option>{["pending","approved","expired","rejected","inactive","suspended","deceased"].map((x) => <option key={x} value={x}>{x}</option>)}</select><select value={membershipFilter} onChange={(e) => setMembershipFilter(e.target.value)} style={fieldStyle}><option value="all">All Memberships</option><option value="ordinary">Annual Membership</option><option value="life">Lifetime Membership</option><option value="overseas_life">Overseas Lifetime Membership</option><option value="overseas">Overseas Annual Membership</option><AddedCategoryOptions /></select><select value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value as any)} style={fieldStyle}><option value="all">All Expiry States</option><option value="active">Annual: Active</option><option value="expiring">Expiring ≤30 Days</option><option value="expired">Expired / Renewal Due</option></select><button onClick={() => { setSearch(""); setStatusFilter("all"); setMembershipFilter("all"); setExpiryFilter("all"); }} style={secondaryButton}>Reset</button></div>
          <div className="member-registry-scroll-controls"><span>Scroll left/right to view all columns. Member names and headings stay visible on larger screens.</span><div><button type="button" onClick={() => scrollRegistry(-1)} style={secondaryButton} aria-label="Scroll member registry left">← Left</button> <button type="button" onClick={() => scrollRegistry(1)} style={secondaryButton} aria-label="Scroll member registry right">Right →</button></div></div><label className="member-registry-top-scroll"><span>Horizontal scrollbar</span><input type="range" min={0} max={Math.max(1,registryHorizontal.max)} step={1} value={registryHorizontal.offset} disabled={registryHorizontal.max === 0} aria-label="Scroll member registry horizontally" aria-valuetext={registryHorizontal.max ? Math.round(registryHorizontal.offset / registryHorizontal.max * 100) + "% across table" : "All columns visible"} onChange={event => { const el=registryScroll.current; if(el){el.scrollLeft=Number(event.target.value);syncRegistryHorizontal();} }} /></label><div ref={registryScroll} onScroll={syncRegistryHorizontal} className="member-registry-scroll" tabIndex={0} role="region" aria-label="Member registry, scroll vertically and horizontally"><table className="member-registry-table" style={{ width: "100%", minWidth: 1340 }}><colgroup>{[62,175,210,145,185,160,130,100,240].map((width,i)=><col key={i} style={{width}} />)}</colgroup><thead><tr style={{ background: "#f8f5ef" }}>{["Sr. No.", "Form / Registration", "Member", "Location", "Status", "Membership / Expiry", "Payment", "Publishing", "Actions"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead><tbody>{filtered.map((m, index) => <tr key={m.id} style={{ borderBottom: "1px solid #eee" }}>
            <td style={{ ...tdStyle, width: 62, textAlign: "center" }}><strong style={{ color: GREEN }}>{index + 1}</strong></td>
            <td style={tdStyle}><strong style={{ color: GREEN }}>{m.formNo || "Auto pending"}</strong><br /><span style={{ fontSize: 11, color: "#777" }}>{m.memberNo}</span></td>
            <td style={tdStyle}><div style={{ display: "flex", gap: 9, alignItems: "center" }}>{m.photoUrl ? <img src={m.photoUrl} alt="" style={{ width: 38, height: 38, borderRadius: 50, objectFit: "cover" }} /> : <div style={{ width: 38, height: 38, borderRadius: 50, background: "#f0f7f3", display: "grid", placeItems: "center", color: GREEN, fontWeight: 800 }}>{m.fullName?.[0]}</div>}<div><strong>{m.fullName}</strong><div style={{ fontSize: 11, color: "#888" }}>{m.cnic}</div></div></div></td>
            <td style={tdStyle}>{m.city || "—"}<br /><span style={{ fontSize: 11, color: "#777" }}>{[m.localArea,m.province,m.country !== "Pakistan" && m.country].filter(Boolean).join(" · ")}</span></td>
            <td style={tdStyle}><StatusBadge status={m.status} /><div style={{marginTop:6,fontSize:10,color:memberCardReadiness(m)==="Eligible for public card"?GREEN:"#85631d",lineHeight:1.5,fontWeight:700}}>Card: {memberCardReadiness(m)}</div>{memberCardReadiness(m)==="Eligible for public card" && <a href={"/members/verify/"+encodeURIComponent(m.memberNo)} target="_blank" rel="noopener noreferrer" style={{fontSize:11,color:GREEN,fontWeight:800}}>Open public card</a>}</td>
            <td style={tdStyle}><strong style={{ color: GREEN, fontSize: 11 }}>{membershipTypeLabel(m.membershipType)}</strong>{annualExpiryDate(m) && <><br /><span style={{ fontSize: 10, color: annualExpiryState(m) === "expired" ? "#b91c1c" : annualExpiryState(m) === "expiring" ? "#9a6700" : "#777" }}>Expiry: {annualExpiryDate(m)!.toLocaleDateString("en-GB")} · {annualExpiryState(m) === "expired" ? "Renewal due" : annualExpiryState(m) === "expiring" ? "Expiring soon" : "Active"}</span></>}</td>
            <td style={tdStyle}><select disabled={role === "welfare_manager"} value={m.paymentStatus || "pending"} onChange={(e) => void quickUpdate(m, { paymentStatus: e.target.value })} style={{ ...miniSelect, minWidth: 100 }}>{["pending","submitted","received","verified","recorded","rejected"].map((x) => <option key={x} value={x}>{x}</option>)}</select></td>
            <td style={tdStyle}><label style={checkLabel}><input type="checkbox" checked={Boolean(m.showOnPortal)} onChange={(e) => void quickUpdate(m, { showOnPortal: e.target.checked })} /> Portal</label><label style={checkLabel}><input type="checkbox" checked={Boolean(m.showOnWeb)} onChange={(e) => void quickUpdate(m, { showOnWeb: e.target.checked })} /> Web</label></td>
            <td style={tdStyle}><div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}><button onClick={() => startEdit(m)} style={tinyButton}>Edit / Documents</button>{isSuperAdmin && m.membershipBasis !== "historical" && !m.isArchived && !["suspended","expired","deceased","inactive"].includes(m.status) && <button type="button" disabled={saving} onClick={() => { setError(""); setMessage(""); setHistoricalReview(m); }} style={{ ...tinyButton, color: GREEN, borderColor: GOLD, fontWeight: 800 }} title="Pre-online member: approve on historical basis, no finance involvement"><History size={12}/> Review Historical Membership</button>}{m.membershipBasis === "historical" && <span style={{ ...tinyButton, cursor: "default", borderColor: GOLD, background: "#fbf6e9" }}>Historical member</span>}{isSuperAdmin && ["pending","rejected"].includes(m.status) && ["pending","submitted","rejected","received","verified"].includes(m.paymentStatus || "") && <button type="button" disabled={saving} onClick={()=>void resubmitExisting(m)} style={tinyButton}>Resubmit for Review</button>}{isSuperAdmin && ["pending","rejected","deceased"].includes(m.status) && ["pending","submitted"].includes(m.paymentStatus || "") && <button type="button" disabled={saving} onClick={() => void reactivateLegacy(m)} style={tinyButton}><RotateCcw size={12}/> Historical Reactivation</button>}{m.status !== "approved" && <button onClick={() => void approve(m)} style={{ ...tinyButton, color: "#166534", borderColor: "#86efac" }}>Approve</button>}{m.status !== "rejected" && <button onClick={() => void reject(m)} style={{ ...tinyButton, color: "#b91c1c", borderColor: "#fecaca" }}>Reject</button>}<button onClick={() => void toggleSuspend(m)} style={tinyButton}>{m.status === "suspended" ? "Reactivate" : "Suspend"}</button><button onClick={() => void printMemberFormV2(m)} style={tinyButton}><Printer size={12} /> A4 Form</button><button onClick={() => setWhatsappFor(m)} style={tinyButton}><MessageCircle size={12} /> WhatsApp</button>{isSuperAdmin&&<button onClick={() => void openAudit(m)} style={tinyButton}><History size={12}/> Audit</button>}{isSuperAdmin?<button onClick={() => void archiveMember(m)} style={{ ...tinyButton, color: "#9b2c2c", borderColor: "#e7b8b8" }}><Archive size={12} /> Archive</button>:<span style={{...tinyButton,cursor:"default",color:"#777",background:"#f6f6f6"}}><Lock size={11}/> Locked</span>}</div></td>
          </tr>)}</tbody></table>{!loading && filtered.length === 0 && <div style={{ padding: 40, textAlign: "center", color: "#999" }}>No members match this search/filter.</div>}{loading && <div style={{ padding: 40, textAlign: "center", color: "#777" }}>Loading member registry...</div>}</div>
        </section>
        <section style={{ ...panelStyle, marginTop: 20 }}><div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}><Crown size={18} color={GOLD} /><h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", margin: 0, fontSize: 19 }}>Governance & Role Assignments</h2></div><p style={{ color: "#777", fontSize: 12, margin: "0 0 14px", lineHeight: 1.65 }}>Cabinet, committee, zone and special-purpose assignments are managed in one Governance & Operations Center. Every role links to this same approved Member ID, so no duplicate person record is created.</p><Link to="/admin/operations" style={{ ...primaryButton, textDecoration: "none", width: "fit-content" }}><UserCog size={14} /> Open Governance & Operations</Link></section>
      </>}

      {view === "archived" && isSuperAdmin && <section style={panelStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}><div><h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", margin: 0 }}>Archived Member Records</h2><p style={{ color: "#777", fontSize: 12, margin: "4px 0 0" }}>Hidden from active lists and public/member directories. Nothing is physically deleted. Super Admin can restore at any time.</p></div><button onClick={() => void loadArchived()} style={secondaryButton}><RefreshCw size={14}/> Refresh</button></div>
        <div style={{ position:"relative", marginBottom:12 }}><Search size={16} color="#999" style={{ position:"absolute",left:12,top:11 }}/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search archived name, member no., CNIC, reason..." style={{...fieldStyle,paddingLeft:36}}/></div>
        <div style={{ overflowX:"auto" }}><table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}><thead><tr style={{background:"#f8f5ef"}}>{["Member","Registration","Archived On","Archived By / Reason","Action"].map((h)=><th key={h} style={thStyle}>{h}</th>)}</tr></thead><tbody>{filteredArchived.map((m)=><tr key={m.id} style={{borderTop:"1px solid #eee"}}><td style={tdStyle}><strong>{m.fullName}</strong><div style={{fontSize:10,color:"#888"}}>{m.cnic}</div></td><td style={tdStyle}>{m.memberNo}</td><td style={tdStyle}>{m.archivedAt?new Date(m.archivedAt).toLocaleString("en-GB"):"—"}</td><td style={tdStyle}>{m.archivedByName||"Super Admin"}<div style={{fontSize:10,color:"#888",maxWidth:340}}>{m.archiveReason||"—"}</div></td><td style={tdStyle}><div style={{display:"flex",gap:6,flexWrap:"wrap"}}><button onClick={()=>void openAudit(m)} style={tinyButton}><History size={12}/> Audit</button><button onClick={()=>void restoreArchived(m)} style={{...tinyButton,color:"#166534",borderColor:"#86efac"}}><RotateCcw size={12}/> Restore</button></div></td></tr>)}{!loading&&!filteredArchived.length&&<tr><td colSpan={5} style={{padding:35,textAlign:"center",color:"#888"}}>No archived members found.</td></tr>}</tbody></table></div>
      </section>}

      {view === "executive-dues" && isSuperAdmin && <ExecutiveDuesPanel />}
      {view === "data-health" && isSuperAdmin && <DataHealthPanel onOpenMember={(no) => { setView("members"); setSearch(no); }} />}
      {view === "matches" && <section style={panelStyle}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}><div><h2 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 20, margin: 0 }}>Matrimonial Match Requests</h2><p style={{ color: "#777", fontSize: 12, margin: "4px 0 0" }}>Admin reviews first; target consent is required before contact release.</p></div><button onClick={() => void loadMatches()} style={secondaryButton}><RefreshCw size={14} /> Refresh</button></div><div style={{ display: "grid", gap: 12 }}>{matchRequests.map((r) => <div key={r.id} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 16, display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "center" }}><div><div style={{ color: GREEN, fontWeight: 800 }}>{r.requester?.profileCode} → {r.target?.profileCode}</div><div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>{r.requester?.gender} · {r.requester?.age} · {r.requester?.city} · {r.requester?.education} · {r.requester?.profession}</div><div style={{ marginTop: 6 }}><StatusBadge status={r.status} /></div></div><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{r.status === "pending_admin" && <><button onClick={() => void reviewMatch(r.id, "forward")} style={{ ...tinyButton, color: "#166534", borderColor: "#86efac" }}>Forward for Consent</button><button onClick={() => void reviewMatch(r.id, "reject")} style={{ ...tinyButton, color: "#b91c1c", borderColor: "#fecaca" }}>Reject</button></>}{["accepted","declined","rejected"].includes(r.status) && <button onClick={() => void reviewMatch(r.id, "close")} style={tinyButton}>Close</button>}</div></div>)}</div>{!loading && matchRequests.length === 0 && <div style={{ padding: 42, textAlign: "center", color: "#999" }}>No match requests yet.</div>}</section>}
    </main>
    {showForm && <MemberFormModal form={form} setForm={setForm} selected={selected} allMembers={members} saving={saving} error={error} onClose={() => setShowForm(false)} onSave={() => void saveMember(Boolean(selected))} onSaveStatus={() => void saveMember(false)} hasStatusChanges={Boolean(selected && editBaseline.current && officePaymentChanges(editBaseline.current, form))} onCategorySaved={()=>{setShowForm(false);setSelected(null);void loadMembers(true);}} />}
    {auditFor&&<AuditModal member={auditFor} rows={auditRows} loading={auditLoading} onClose={()=>{setAuditFor(null);setAuditRows([]);}}/>}
    <style>{`.member-registry-scroll-controls{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:0 0 8px;color:#526059;font-size:12px}.member-registry-scroll{position:relative;max-height:min(65vh,680px);overflow:auto;border:1px solid #e1e8e2;border-radius:8px}.member-registry-top-scroll{display:flex;flex-direction:column;gap:3px;color:#526059;font-size:11px;font-weight:700;margin:4px 0 6px;min-width:0}.member-registry-top-scroll input{display:block;width:100%;min-width:0;height:26px;margin:0;accent-color:#1a4d2e;cursor:ew-resize}.member-registry-top-scroll input:disabled{cursor:default;opacity:.45}.member-registry-top-scroll input:focus-visible{outline:2px solid #1a4d2e;outline-offset:2px}.member-registry-scroll:focus-visible{outline:2px solid #1a4d2e;outline-offset:2px}.member-registry-table{border-collapse:separate;border-spacing:0;table-layout:fixed}.member-registry-table th{position:sticky;top:0;z-index:3;background:#f8f5ef;white-space:normal!important;box-shadow:0 1px 0 #d7e2da}.member-registry-table td{background:#fff;border-bottom:1px solid #eee;overflow-wrap:anywhere}.member-registry-table td img{flex-shrink:0}.member-registry-table td:nth-child(3),.member-registry-table th:nth-child(3){position:sticky;left:0;box-shadow:2px 0 3px #0001}.member-registry-table td:nth-child(3){z-index:2}.member-registry-table th:nth-child(3){z-index:4}.member-registry-table td:last-child button{white-space:normal}.member-registry-table{min-width:1407px!important}@media(max-width:700px){.member-registry-table td:nth-child(3),.member-registry-table th:nth-child(3){left:auto;position:static;box-shadow:none}.member-registry-table th:nth-child(3){position:sticky;top:0;z-index:3}.member-registry-scroll{max-height:60vh;max-width:100%;overscroll-behavior-x:contain;touch-action:pan-x pan-y}.member-registry-top-scroll input{height:36px}.member-registry-scroll-controls>div{display:flex;gap:6px}.member-registry-scroll-controls>div button{min-height:44px}} @media(max-width:900px){.stats-grid{grid-template-columns:1fr 1fr!important}.filter-grid,.modal-grid,.child-grid{grid-template-columns:1fr!important}} @media(max-width:560px){.stats-grid{grid-template-columns:1fr!important}}`}</style>
  </div>;
}

function AuditModal({ member, rows, loading, onClose }: { member: Member; rows: MemberAuditRow[]; loading: boolean; onClose: () => void }) {
  return <div style={{position:"fixed",inset:0,zIndex:1200,background:"rgba(0,0,0,.55)",display:"grid",placeItems:"center",padding:16}}><div style={{width:"min(760px,96vw)",maxHeight:"88vh",overflow:"auto",background:"white",borderRadius:14,boxShadow:"0 24px 80px rgba(0,0,0,.28)"}}><div style={{padding:"17px 20px",borderBottom:"1px solid #eee",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}><div><h3 style={{margin:0,color:GREEN,fontFamily:"'Playfair Display', serif"}}>Member Audit History</h3><div style={{fontSize:11,color:"#777",marginTop:3}}>{member.fullName} · {member.memberNo}</div></div><button onClick={onClose} style={{border:0,background:"transparent",cursor:"pointer",color:"#777"}}><X size={20}/></button></div><div style={{padding:18}}>{loading?<div style={{padding:25,textAlign:"center",color:"#777"}}>Loading audit history...</div>:rows.length?<div style={{display:"grid",gap:9}}>{rows.map((r)=><div key={r.id} style={{border:"1px solid #e5e7eb",borderRadius:9,padding:"10px 12px"}}><div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong style={{color:GREEN,textTransform:"capitalize"}}>{r.action.replace(/_/g," ")}</strong><span style={{fontSize:10,color:"#888"}}>{new Date(r.createdAt).toLocaleString("en-GB")}</span></div><div style={{fontSize:11,color:"#666",marginTop:4}}>{r.actorName?`By: ${r.actorName}${r.actorRole?` · ${r.actorRole.replace(/_/g," ")}`:""}`:"System audit"}{r.reason?` · ${r.reason}`:""}</div></div>)}</div>:<div style={{padding:25,textAlign:"center",color:"#888"}}>No audit events found.</div>}</div></div></div>;
}

function HistoricalPaymentRegister({onRecorded,onOpenProfile}:{onRecorded:()=>void;onOpenProfile:(id:string)=>Promise<void>}) {
  const [rows,setRows]=useState<HistoricalPaymentRegisterRow[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [receiptFor,setReceiptFor]=useState<HistoricalPaymentRegisterRow|null>(null);
  const [receipt,setReceipt]=useState({receiptNo:"",paidDate:"",amount:"",evidence:""});
  const eligible=historicalBatchEligible;
  async function refresh(){
    setBusy(true);setError("");setLoaded(false);setSelected([]);
    try {const data=await fetchHistoricalPaymentRegister();setRows(data.rows);setLoaded(true);}
    catch(e:any){setRows([]);setError(e?.message||"Could not load historical payment register.");}
    finally{setBusy(false);}
  }
  useEffect(()=>{void refresh();},[]);
  const visible=rows.filter(r=>(filter==="all"||(filter==="review"?r.status!=="approved":r.paymentStatus===filter))&&
    (!query.trim()||smartSearchMatch([r.fullName,r.memberNo,(r as any).fatherName,(r as any).phone,(r as any).cnic],query)));
  async function save(){
    if(busy||!loaded||!selected.length||note.trim().length<5)return;
    if(!window.confirm("Confirm "+selected.length+" selected members paid before the online system, based on the old register. No new revenue or receipt will be posted."))return;
    setBusy(true);setError("");setMessage("");
    try {const result=await recordHistoricalMembershipBatch(selected,note.trim());setNote("");setMessage(result.count+" historical payments recorded.");onRecorded();await refresh();}
    catch(e:any){setError(e?.message||"Historical batch could not be confirmed. Refresh before retrying.");}
    finally{setBusy(false);}
  }
  async function saveReceipt(){
    if(!receiptFor||busy||!window.confirm("Confirm this is the ORIGINAL receipt number, date and amount from the old register. No ledger entry will be created."))return;
    setBusy(true);setError("");setMessage("");
    try{await confirmHistoricalReceipt(receiptFor.id,{...receipt,amount:Number(receipt.amount)});setReceiptFor(null);setMessage("Original receipt reference saved.");await refresh();}
    catch(e:any){setError(e?.message||"Receipt reference could not be saved.");}finally{setBusy(false);}
  }
  async function financeNotice(){
    if(busy||!window.confirm("Send aggregate information only to the active verified Finance Officer? No financial transaction will be created."))return;
    setBusy(true);setError("");setMessage("");
    try{const result=await sendHistoricalFinanceNotice();setMessage(result.state==="nothing_new"?"No new historical records to notify.":result.count+" records: "+result.state.replace(/_/g," ")+"; inbox delivery is not confirmed.");}
    catch(e:any){setError(e?.message||"Finance intimation could not be confirmed.");}finally{setBusy(false);}
  }
  async function documentAction(r:HistoricalPaymentRegisterRow,send:boolean){
    if(busy)return;
    if(send&&!window.confirm("Send acknowledgement to the member's matching verified email?"))return;
    setBusy(true);setError("");setMessage("");
    try{if(send){const result=await sendHistoricalNotice(r.id);setMessage(result.state.replace(/_/g," ")+"; inbox delivery is not confirmed.");await refresh();}else await downloadHistoricalReceipt(r.id);}
    catch(e:any){setError(e?.message||"Document action failed.");}finally{setBusy(false);}
  }
  return <section style={panelStyle}>
    <h2 style={{color:GREEN}}>Historical Membership Payment Register</h2>
    <p style={{fontSize:12,lineHeight:1.6}}>Super Admin only. Previously Recorded members needing individual review are visible here even if no longer Approved. Open Profile to correct ordinary information without changing payment. Only eligible Approved/Pending rows may be selected for batch recording; other states need individual review.</p>
    {loaded&&<div style={{display:"flex",flexWrap:"wrap",gap:12,marginBottom:12}}>{["pending","recorded","submitted","verified"].map(status=><strong key={status}>{status}: {rows.filter(r=>r.paymentStatus===status).length}</strong>)}</div>}
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
      <select aria-label="Payment status" value={filter} onChange={e=>{setFilter(e.target.value);setSelected([]);}} style={{...fieldStyle,width:"auto"}}>{["all","review","pending","recorded","submitted","received","verified","rejected"].map(v=><option key={v} value={v}>{v==="review"?"Membership review required":v}</option>)}</select>
      <input aria-label="Search members" value={query} onChange={e=>{setQuery(e.target.value);setSelected([]);}} placeholder="Name / member number" style={{...fieldStyle,flex:"1 1 180px"}}/>
      <button disabled={busy} onClick={()=>void refresh()} style={secondaryButton}>Refresh</button>
      <button disabled={busy||!loaded} onClick={()=>setSelected(visible.filter(eligible).slice(0,200).map(r=>r.id))} style={secondaryButton}>Select eligible shown (max 200)</button>
      <button disabled={busy} onClick={()=>setSelected([])} style={secondaryButton}>Clear selection</button>
    </div>
    {error&&<Notice text={error}/>} {message&&<Notice success text={message}/>}
    <div style={{overflowX:"auto"}}><table style={{width:"100%",minWidth:700,borderCollapse:"collapse"}}><thead><tr>{["Select","Member","Membership status","Payment","Email on file","Online evidence","Historical audit","Original receipt / notice"].map(v=><th key={v} style={thStyle}>{v}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}><td style={tdStyle}><input type="checkbox" aria-label={"Select "+r.memberNo} checked={selected.includes(r.id)} disabled={busy||!eligible(r)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(id=>id!==r.id))}/></td><td style={tdStyle}>{r.memberNo}<br/>{r.fullName}<br/><button disabled={busy} type="button" style={tinyButton} onClick={()=>void onOpenProfile(r.id)}>Open Profile</button></td><td style={tdStyle}>{r.status}</td><td style={tdStyle}>{r.paymentStatus}</td><td style={tdStyle}>{r.emailPresent?"Yes":"No"}</td><td style={tdStyle}>{r.hasProof||r.hasOnlinePayment?"Present":"None linked"}</td><td style={tdStyle}>{r.recordedAt?new Date(r.recordedAt).toLocaleString("en-GB",{timeZone:"Asia/Karachi"}):"No new audit event"}{r.recordedBy&&<><br/>{r.recordedBy}</>}{r.historicalNote&&<><br/>{r.historicalNote}</>}</td><td style={tdStyle}>{r.originalReceiptNo||"Not confirmed"}{r.status==="approved"&&r.paymentStatus==="recorded"&&<div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{r.originalReceiptNo?<><button disabled={busy} style={tinyButton} onClick={()=>void documentAction(r,false)}>PDF</button><button disabled={busy} style={tinyButton} onClick={()=>{void printHistoricalReceipt(r.id).catch(e=>setError(e?.message||"Print unavailable."));}}>Unicode print / PDF</button><button disabled={busy||!!r.notificationState||!r.emailPresent} style={tinyButton} onClick={()=>void documentAction(r,true)}>Send email</button></>:<button disabled={busy} style={tinyButton} onClick={()=>{setReceiptFor(r);setReceipt({receiptNo:"",paidDate:"",amount:"",evidence:""});}}>Confirm old receipt</button>}</div>}{r.notificationState?.replace(/_/g," ")}</td></tr>)}</tbody></table></div>
    {receiptFor&&<section style={{...panelStyle,marginTop:12}}><h3>Original receipt · {receiptFor.memberNo}</h3><label>Original receipt number<input value={receipt.receiptNo} onChange={e=>setReceipt(v=>({...v,receiptNo:e.target.value}))} style={fieldStyle}/></label><label>Original payment date<input type="date" value={receipt.paidDate} onChange={e=>setReceipt(v=>({...v,paidDate:e.target.value}))} style={fieldStyle}/></label><label>Original PKR amount<input type="number" min="0.01" step="0.01" value={receipt.amount} onChange={e=>setReceipt(v=>({...v,amount:e.target.value}))} style={fieldStyle}/></label><label>Old register evidence<input value={receipt.evidence} onChange={e=>setReceipt(v=>({...v,evidence:e.target.value}))} style={fieldStyle}/></label><button disabled={busy||!receipt.receiptNo.trim()||!receipt.paidDate||!(Number(receipt.amount)>0)||receipt.evidence.trim().length<5} onClick={()=>void saveReceipt()} style={primaryButton}>Save confirmed original reference</button> <button disabled={busy} onClick={()=>setReceiptFor(null)} style={secondaryButton}>Cancel</button></section>}
    {busy&&<p role="status">Loading or saving…</p>}{loaded&&!visible.length&&<p>No matching records.</p>}
    <label style={{display:"block",marginTop:16}}>Old register reference / confirmation note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} style={{...fieldStyle,width:"100%",minHeight:76}}/></label>
    <button disabled={busy||!loaded||selected.length===0||selected.length>200||note.trim().length<5} onClick={()=>void save()} style={primaryButton}>Record {selected.length} selected historical payments</button>
    <p style={{fontSize:12}}>Recording itself does not issue receipts or send emails. Finance intimation is separate and contains only aggregate counts.</p><button disabled={busy} onClick={()=>void financeNotice()} style={secondaryButton}>Notify verified Finance Officer</button>
  </section>;
}

function MemberFormModal({ form, setForm, selected, allMembers, saving, error, onClose, onSave,onSaveStatus,hasStatusChanges,onCategorySaved }: { form: Record<string, any>; setForm: (v: any) => void; selected: Member | null; allMembers: Member[]; saving: boolean; error: string; onClose: () => void; onSave: () => void; onSaveStatus:()=>void; hasStatusChanges:boolean; onCategorySaved:()=>void }) {
  const { role } = useAdmin();
  const set = (key: string, value: any) => setForm((p: any) => ({ ...p, [key]: value }));
  const setFamily = (key: string, value: any) => setForm((p: any) => ({ ...p, familyInfo: { ...(p.familyInfo || blankFamily()), [key]: value } }));
  const setChildCount = (raw: string) => { const count = Math.max(0, Math.min(20, Number(raw) || 0)); setForm((p: any) => ({ ...p, children: Array.from({ length: count }, (_, i) => p.children?.[i] || { fullName: "", dob: "", education: "Not Started" }) })); };
  const setChild = (i: number, key: string, value: string) => setForm((p: any) => ({ ...p, children: p.children.map((c: any, index: number) => index === i ? { ...c, [key]: value } : c) }));
  const home = (form.country || "Pakistan") === "Pakistan", provinceCities = home ? citiesForProvince(form.province || "Punjab") : [];
  const onCountry = (country: string) => setForm((p: any) => country === "Pakistan" ? { ...p, country, province: "Punjab", city: "Faisalabad", district: "Faisalabad" } : (p.country || "Pakistan") === "Pakistan" ? { ...p, country, province: "", city: "", district: "" } : { ...p, country });
  const onProvince = (province: string) => setForm((p: any) => { const allowed = citiesForProvince(province); const city = allowed.includes(p.city) ? p.city : ""; return { ...p, province, city, district: city ? districtForCity(city) : "" }; });
  const onCity = (city: string) => setForm((p: any) => ({ ...p, city, district: (p.country || "Pakistan") === "Pakistan" ? districtForCity(city) : "" }));
  return <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.55)", display: "grid", placeItems: "center", padding: 16 }}><div style={{ background: "white", borderRadius: 14, width: "min(980px,96vw)", maxHeight: "92vh", overflow: "auto", boxShadow: "0 20px 70px rgba(0,0,0,.25)" }}>
    <div style={{ padding: "20px 24px", borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", alignItems: "center" }}><div><h2 style={{ color: GREEN, margin: 0, fontFamily: "'Playfair Display', serif", fontSize: 21 }}>{selected ? "Edit Member Record" : "Add New Member"}</h2><p style={{ color: "#777", fontSize: 12, margin: "4px 0 0" }}>Staff can complete the same member information and document uploads used by the online registration form.</p></div><button onClick={onClose} style={{ border: 0, background: "none", cursor: "pointer", color: "#777" }}>✕</button></div>
    <div style={{ padding: 24 }}>
      <FormSection title="Form & Membership Numbers"><Grid><Field label="Form No. (optional/manual)" value={form.formNo} onChange={(v) => set("formNo", v)} placeholder="Auto if blank" /><Field label="Registration / Member No. (optional/manual)" value={form.memberNo} onChange={(v) => set("memberNo", v)} placeholder="Auto if blank" /><SelectField label="Application Status" value={form.status} onChange={(v) => set("status", v)} options={["pending","approved","expired","rejected","inactive","suspended","deceased"]} />{selected?.membershipBasis === "historical" ? <span title="AEA-068: historical membership has no payment or finance fields.">Membership basis · Historical (no finance fields)</span> : selected?.paymentStatus === "recorded" ? <span title="Use the authorized historical or finance review workflow for corrections.">Payment · Recorded (protected)</span> : role === "welfare_manager" ? <span>Payment · {form.paymentStatus}</span> : <SelectField label="Payment Status" value={form.paymentStatus} onChange={(v) => set("paymentStatus", v)} options={["pending","submitted","received","verified","recorded","rejected"]} />}</Grid>{selected && selected.status !== "approved" && ["pending","submitted"].includes(selected.paymentStatus || "") && form.paymentStatus==="recorded" && <p role="status" style={{color:"#92400e",fontSize:13}}>To restore an old paid membership, close this form and choose Historical Reactivation from the member row. Save Changes cannot approve or record payment in this state.</p>}</FormSection>
      <FormSection title="Personal Information"><Grid><Field label="Full Name *" value={form.fullName} onChange={(v) => set("fullName", v)} /><Field label="Father's Name *" value={form.fatherName} onChange={(v) => set("fatherName", v)} /><Field label="CNIC *" value={form.cnic} onChange={(v) => set("cnic", v)} /><Field label="Date of Birth" type="date" value={form.dob} onChange={(v) => set("dob", v)} /><SelectField label="Gender" value={form.gender} onChange={(v) => set("gender", v)} options={["male","female","other"]} /><SelectField label="Blood Group" value={form.bloodGroup} onChange={(v) => set("bloodGroup", v)} options={["", ...bloodGroups]} /></Grid></FormSection>
      <FormSection title="Contact & Location"><Grid><Field label="Email" type="email" value={form.email} onChange={(v) => set("email", v)} /><Field label="Phone *" value={form.phone} onChange={(v) => set("phone", v)} /><Field label="WhatsApp" value={form.whatsapp} onChange={(v) => set("whatsapp", v)} /><SelectField label="Country" value={form.country || "Pakistan"} onChange={onCountry} options={COUNTRY_CHOICES} />{home ? <SelectField label="Province / Region" value={form.province} onChange={onProvince} options={provinces} /> : <Field label="State / Province" value={form.province || ""} onChange={(v) => set("province", v)} />}<label style={labelWrap}>City / Town<input list="admin-province-cities" value={form.city || ""} onChange={(e) => onCity(e.target.value)} style={fieldStyle} /><datalist id="admin-province-cities">{provinceCities.map((x) => <option key={x} value={x} />)}</datalist></label><Field label="Local Area / Tehsil / Village" value={form.localArea} onChange={(v) => set("localArea", v)} /><div style={{ gridColumn: "span 2" }}><Field label="Full Address" value={form.address} onChange={(v) => set("address", v)} /></div></Grid></FormSection>
      <FormSection title="Education & Work"><Grid><SelectField label="Education Level" value={form.education} onChange={(v) => set("education", v)} options={educationLevels} /><Field label={form.education==="Other"?"Specify other qualification":"Specialization / Degree"} value={form.educationDetail} onChange={(v) => set("educationDetail", v)} /><SelectField label="Occupation" value={form.occupation} onChange={(v) => set("occupation", v)} options={occupations} /><Field label={form.occupation==="Other"?"Specify other occupation":"Occupation Field / Specialty"} value={form.occupationDetail} onChange={(v) => set("occupationDetail", v)} /><Field label="Designation / Role" value={form.designation} onChange={(v) => set("designation", v)} /><Field label="Institute / Organization" value={form.institutionName} onChange={(v) => set("institutionName", v)} /><div style={{ gridColumn: "span 2" }}><Field label="Business Name" value={form.businessName} onChange={(v) => set("businessName", v)} /></div></Grid></FormSection>
      <FormSection title="Referral"><Grid><label style={labelWrap}>Existing Member Referrer<select value={form.referrerMemberId || ""} onChange={(e) => set("referrerMemberId", e.target.value)} style={fieldStyle}><option value="">No referrer / optional</option>{allMembers.filter((m) => m.status === "approved" && m.id !== selected?.id).sort((a,b)=>a.fullName.localeCompare(b.fullName)).map((m) => <option key={m.id} value={m.id}>{m.fullName} · {m.memberNo}</option>)}</select></label><SelectField label="Referral Status" value={form.referralStatus || "not_provided"} onChange={(v) => set("referralStatus", v)} options={["not_provided","pending","confirmed","rejected"]} /></Grid></FormSection>
      <FormSection title="Family / Biradari (Private)"><Grid><Field label="Spouse Name" value={form.familyInfo?.spouseName || ""} onChange={(v) => setFamily("spouseName", v)} /><label style={labelWrap}>Number of Children<select value={String(form.children?.length || 0)} onChange={(e) => setChildCount(e.target.value)} style={fieldStyle}>{Array.from({ length: 21 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select></label><Field label="Araian Family Branch / Biradari" value={form.familyInfo?.familyBranch || ""} onChange={(v) => setFamily("familyBranch", v)} /><label style={labelWrap}>Caste / Biradari<input list="admin-castes" value={form.familyInfo?.caste || ""} onChange={(e) => setFamily("caste", e.target.value)} style={fieldStyle} /><datalist id="admin-castes">{casteBiradariSuggestions.map((x) => <option key={x} value={x} />)}</datalist></label><label style={labelWrap}>Religious Affiliation / Maslak<input list="admin-sects" value={form.familyInfo?.religiousSect || ""} onChange={(e) => setFamily("religiousSect", e.target.value)} style={fieldStyle} /><datalist id="admin-sects">{religiousSectSuggestions.map((x) => <option key={x} value={x} />)}</datalist></label><Field label="Family City / Area" value={form.familyInfo?.familyCity || ""} onChange={(v) => setFamily("familyCity", v)} /><Field label="Family Contact Person" value={form.familyInfo?.familyContactName || ""} onChange={(v) => setFamily("familyContactName", v)} /><Field label="Family Contact Number" value={form.familyInfo?.familyContactNumber || ""} onChange={(v) => setFamily("familyContactNumber", v)} /><Field label="Emergency Contact Name" value={form.familyInfo?.emergencyContactName || ""} onChange={(v) => setFamily("emergencyContactName", v)} /><Field label="Emergency Contact Number" value={form.familyInfo?.emergencyContactNumber || ""} onChange={(v) => setFamily("emergencyContactNumber", v)} /></Grid>{form.children?.length > 0 && <div style={{ display: "grid", gap: 9, marginTop: 14 }}>{form.children.map((c: any, i: number) => <div key={i} style={{ display: "grid", gridTemplateColumns: "1.3fr auto 1fr 1fr", gap: 14, border: "1px solid #eee", padding: 10, borderRadius: 8 }} className="child-grid"><Field label={`Child ${i + 1} Name`} value={c.fullName || ""} onChange={(v) => setChild(i,"fullName",v)} /><ChildGender name={`child-gender-${i}`} value={c.gender} onChange={(v) => setChild(i,"gender",v)}/><Field label="Date of Birth" type="date" value={c.dob || ""} onChange={(v) => setChild(i,"dob",v)} /><SelectField label="Education" value={c.education || "Not Started"} onChange={(v) => setChild(i,"education",v)} options={childEducationLevels} /></div>)}</div>}</FormSection>
      <FormSection title="Member Documents & Uploads"><MemberDocumentsUpload photoUrl={form.photoUrl} cnicFrontUrl={form.cnicFrontUrl} cnicBackUrl={form.cnicBackUrl} paymentProofUrl={form.paymentProofUrl} paymentProofReadOnly={selected?.paymentStatus === "recorded"} hidePaymentProof={selected?.membershipBasis === "historical"} additionalFiles={Array.isArray(form.additionalPhotos) ? form.additionalPhotos : []} onChange={(key, value) => set(key, value)} /></FormSection>
      <FormSection title="Membership & Publishing"><Grid>{selected?<span>Current category: {membershipTypeLabel(selected.membershipType)}</span>:<MembershipTypeField value={form.membershipType} onChange={(v) => set("membershipType", v)} />}<div style={{ display: "grid", alignContent: "end", color: "#777", fontSize: 11, lineHeight: 1.6 }}>Profile photo and supporting documents are managed in the Member Documents section above.</div><label style={checkBoxCard}><input type="checkbox" checked={Boolean(form.showOnPortal)} onChange={(e) => set("showOnPortal", e.target.checked)} /> Show to approved members in portal</label><label style={checkBoxCard}><input type="checkbox" checked={Boolean(form.showOnWeb)} onChange={(e) => set("showOnWeb", e.target.checked)} /> Show in public web directory</label><p style={{gridColumn:"1 / -1",fontSize:12,lineHeight:1.6,color:"#536359",margin:0}}>Executive card publication requires an approved adult member with a valid date of birth and public permission. Verify the existing records and obtain the member’s permission before enabling Web visibility. Date of birth and contact details never appear on the public card.</p><div style={{ gridColumn: "span 2" }}><Field label="Admin Note (Internal Only)" value={form.adminNote} onChange={(v) => set("adminNote", v)} /></div></Grid></FormSection>
      {selected&&<><MemberFeeReview member={selected} canCorrect={role==="super_admin"} onSaved={onCategorySaved}/><ProtectedSummaryActions endpoint={"/members/"+encodeURIComponent(selected.id)+"/share-summary"}/></>}
      {error && <div role="alert" aria-live="assertive" style={{marginTop:12}}><Notice text={error}/></div>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22 }}><button onClick={onClose} style={secondaryButton}>Cancel</button><button disabled={saving} onClick={onSave} style={primaryButton}><CheckCircle size={14} /> {saving ? "Saving..." : selected ? "Save Profile Only" : "Create Member"}</button>{selected&&hasStatusChanges&&<button disabled={saving} onClick={onSaveStatus} style={secondaryButton}>Save &amp; Apply Payment / Status Changes</button>}</div>
    </div>
  </div></div>;
}

function MembershipTypeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <label style={labelWrap}>Membership Type<select value={value || "ordinary"} onChange={(e) => onChange(e.target.value)} style={fieldStyle}><option value="ordinary">Annual Membership</option><option value="life">Lifetime Membership</option><option value="overseas_life">Overseas Lifetime Membership</option><option value="overseas">Overseas Annual Membership</option><AddedCategoryOptions /></select></label>;
}

// GOV-03/09/14: message choices follow the member's real state; historical members never get a fee notice.
function MemberWhatsAppDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const [review, setReview] = useState<{ fee: number | null; matching?: { receiptNo?: string } | null } | null | undefined>(undefined);
  useEffect(() => { let live = true; apiClient<any>("/members/" + encodeURIComponent(member.id) + "/fee-review", { cache: "no-store" }).then((r) => { if (live) setReview(r); }).catch(() => { if (live) setReview(null); }); return () => { live = false; }; }, [member.id]);
  if (review === undefined) return null;
  const input = { fullName: member.fullName, memberNo: member.memberNo, status: member.status, paymentStatus: member.paymentStatus, membershipBasis: member.membershipBasis, category: membershipTypeLabel(member.membershipType), feePkr: review?.fee, receiptNo: member.membershipBasis === "historical" ? null : review?.matching?.receiptNo };
  const templates = [{ label: "Membership status", text: memberStatusMessage(input) }, ...(feeIsDue(input) ? [{ label: "Fee notice", text: memberFeeMessage(input) }] : [])];
  return <WhatsAppSendDialog name={member.fullName} phone={member.whatsapp || member.phone} email={member.email} templates={templates} onClose={onClose}>
    <ProtectedSummaryActions endpoint={"/members/" + encodeURIComponent(member.id) + "/share-summary"} />
    <p style={{ fontSize: 13, color: "#4b5563", margin: 0, lineHeight: 1.6 }}>WhatsApp does not let a website attach a file. Download the PDF, then attach it in the chat.</p>
  </WhatsAppSendDialog>;
}

function Stat({ label, value }: { label: string; value: number }) { return <div style={{ ...panelStyle, padding: 16 }}><div style={{ color: "#777", fontSize: 11, textTransform: "uppercase", fontWeight: 700 }}>{label}</div><div style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontWeight: 800, fontSize: 26, marginTop: 4 }}>{value}</div></div>; }
function StatusBadge({ status }: { status: string }) { const bad = ["rejected","declined","suspended","expired"].includes(status); const ok = ["approved","accepted","verified","confirmed"].includes(status); return <span style={{ display: "inline-block", background: ok ? "#dcfce7" : bad ? "#fee2e2" : "#fef9c3", color: ok ? "#166534" : bad ? "#b91c1c" : "#854d0e", borderRadius: 20, padding: "4px 8px", fontSize: 10, fontWeight: 800, textTransform: "capitalize" }}>{String(status).replace(/_/g," ")}</span>; }
function Notice({ text, success = false }: { text: string; success?: boolean }) { return <div style={{ background: success ? "#dcfce7" : "#fee2e2", border: `1px solid ${success ? "#86efac" : "#fecaca"}`, color: success ? "#166534" : "#b91c1c", borderRadius: 8, padding: "11px 14px", marginBottom: 16, fontSize: 13 }}>{text}</div>; }
function FormSection({ title, children }: { title: string; children: React.ReactNode }) { return <div style={{ marginBottom: 24 }}><h3 style={{ color: GREEN, fontSize: 14, textTransform: "uppercase", letterSpacing: ".04em", borderBottom: "1px solid #eee", paddingBottom: 7, margin: "0 0 12px" }}>{title}</h3>{children}</div>; }
function Grid({ children }: { children: React.ReactNode }) { return <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="modal-grid">{children}</div>; }
function Field({ label, value, onChange, type = "text", placeholder = "" }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) { return <label style={labelWrap}>{label}<input type={type} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={fieldStyle} /></label>; }
function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) { return <label style={labelWrap}>{label}<select value={value || ""} onChange={(e) => onChange(e.target.value)} style={fieldStyle}>{options.map((x) => <option key={x} value={x}>{x || "Not specified"}</option>)}</select></label>; }

const panelStyle: React.CSSProperties = { background: "white", borderRadius: 12, padding: 20, boxShadow: "0 2px 12px rgba(0,0,0,.06)" };
const fieldStyle: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "9px 11px", border: "1px solid #d9e2dc", borderRadius: 10, background: "white", fontSize: 14 };
const labelWrap: React.CSSProperties = { display: "grid", gap: 6, color: GREEN, fontSize: 14, fontWeight: 800 };
const primaryButton: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, background: GREEN, color: "white", border: 0, borderRadius: 10, padding: "9px 13px", fontWeight: 800, fontSize: 14, cursor: "pointer" };
const secondaryButton: React.CSSProperties = { ...primaryButton, background: "white", color: GREEN, border: "1px solid #cbd8cf" };
const tinyButton: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 4, background: "white", color: GREEN, border: "1px solid #cbd8cf", borderRadius: 6, padding: "5px 7px", fontWeight: 700, fontSize: 10, cursor: "pointer" };
const miniSelect: React.CSSProperties = { padding: "5px 7px", border: "1px solid #ddd", borderRadius: 6, background: "white", fontSize: 10 };
const checkLabel: React.CSSProperties = { display: "block", fontSize: 10, color: "#555", marginBottom: 4 };
const checkBoxCard: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, border: "1px solid #e5e7eb", borderRadius: 8, padding: 10, color: "#555", fontSize: 11, fontWeight: 700 };
const thStyle: React.CSSProperties = { padding: "11px 10px", textAlign: "left", color: "#777", fontSize: 14, textTransform: "uppercase", letterSpacing: ".04em", whiteSpace: "nowrap" };
const tdStyle: React.CSSProperties = { padding: "11px 10px", fontSize: 14, verticalAlign: "middle" };
function tabButton(active: boolean): React.CSSProperties { return { display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${active ? GREEN : "#d7ded9"}`, background: active ? GREEN : "white", color: active ? "white" : GREEN, borderRadius: 8, padding: "9px 13px", fontWeight: 800, cursor: "pointer" }; }

