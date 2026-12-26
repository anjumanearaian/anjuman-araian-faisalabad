// GOV-03/09: photos for one family: open them, or close them again. They open only when both families allow it.
import { useState } from "react";
import { Eye, EyeOff, Image as ImageIcon } from "lucide-react";
import { Link } from "react-router";
import { apiClient } from "../../lib/apiClient";
export function PhotoSwitch({ request, onChanged }: { request: any; onChanged: () => void }) {
  const s = request.photoState, [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (!s) return null;
  const set = async (show: boolean) => {
    setBusy(true); setError("");
    try { await apiClient("/matrimonial/match-requests/" + encodeURIComponent(request.id) + "/photos", { method: "POST", body: JSON.stringify({ show }) }); onChanged(); }
    catch (e: any) { setError(e?.message || "Could not save. Please try again."); } finally { setBusy(false); }
  };
  const line = !s.hasPhoto ? "Your file has no photo yet. · آپ کی فائل میں ابھی تصویر نہیں۔" : s.officeOnly ? "Your file says: only the office sees the photos. · آپ نے تصویر صرف دفتر کے لیے رکھی ہے۔"
    : s.mine && s.theirs ? "Both families can see the photos. · دونوں خاندان تصویریں دیکھ سکتے ہیں۔" : s.mine ? "You allowed your photos. They open when the other family allows theirs too. · آپ کی طرف سے اجازت ہے۔ دوسری فیملی بھی اجازت دے تو دونوں کی تصویریں کھلیں گی۔"
    : s.theirs ? "The other family allows its photos. They open when you allow yours too. · دوسری فیملی نے اجازت دے دی ہے۔ آپ بھی دیں تو تصویریں کھل جائیں گی۔" : "Photos are closed. · تصویریں بند ہیں۔";
  return <div style={{ border: "1px solid #c9d8ce", background: "white", borderRadius: 12, padding: 14, margin: "12px 0" }}>
    <p style={{ margin: "0 0 10px", fontSize: 16, lineHeight: 1.7, color: "#1f2b24" }}><ImageIcon size={18} style={{ display: "inline-block", verticalAlign: "-3px", marginInlineEnd: 6 }} aria-hidden="true"/>{line}</p>
    {!s.hasPhoto || s.officeOnly ? <Link to="/matrimonial" style={{ ...btn, background: "white", color: GREEN }}>Open my photos · میری تصویریں</Link>
      : <button type="button" disabled={busy} onClick={() => void set(!s.mine)} style={s.mine ? { ...btn, background: "white", color: "#8f1d12", borderColor: "#8f1d12" } : btn}>{s.mine ? <EyeOff size={20} style={{ flexShrink: 0 }}/> : <Eye size={20} style={{ flexShrink: 0 }}/>}{s.mine ? "Hide our photos from this family · چھپائیں" : "Show our photos to this family · دکھائیں"}</button>}
    {error && <p role="alert" style={{ color: "#8f1d12", fontSize: 16, margin: "8px 0 0" }}>{error}</p>}
  </div>;
}
const GREEN = "#1a4d2e";
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, border: `1px solid ${GREEN}`, background: GREEN, color: "white", borderRadius: 9, padding: "10px 16px", minHeight: 48, boxSizing: "border-box", fontSize: 16, fontWeight: 700, textDecoration: "none", cursor: "pointer" };
