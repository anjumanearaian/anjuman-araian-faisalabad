// GOV-02/03: tap to choose up to five interests. Stored in the existing comma-separated field.
const ITEMS: [string, string, string][] = [["Reading", "📚", "مطالعہ"], ["Travel", "✈️", "سفر"], ["Cricket", "🏏", "کرکٹ"], ["Sports", "⚽", "کھیل"], ["Fitness / Gym", "💪", "ورزش"], ["Walking / Hiking", "🥾", "سیر"], ["Cooking / Baking", "🍳", "کھانا پکانا"], ["Gardening", "🌱", "باغبانی"], ["Photography", "📷", "فوٹوگرافی"], ["Arts / Crafts", "🎨", "دستکاری"], ["Technology", "💻", "ٹیکنالوجی"], ["Volunteering / Social Work", "🤝", "خدمتِ خلق"], ["Religious / Community Activities", "🕌", "دینی سرگرمیاں"], ["Family Activities", "👨‍👩‍👧", "خاندان کے ساتھ وقت"]];
export const MAX_INTERESTS = 5;
export function InterestChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const chosen = value.split(",").map(x => x.trim()).filter(Boolean), full = chosen.length >= MAX_INTERESTS;
  const extra = chosen.filter(c => !ITEMS.some(([n]) => n === c));
  const toggle = (n: string) => onChange((chosen.includes(n) ? chosen.filter(c => c !== n) : [...chosen, n]).join(", "));
  return <div role="group" aria-label="Interests, choose up to 5">
    <p aria-live="polite" style={{ margin: "0 0 8px", fontSize: 16, color: "#2f3d35" }}>{chosen.length} of {MAX_INTERESTS} chosen{full ? ". Tap one to remove it." : ""}</p>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {[...ITEMS, ...extra.map(e => [e, "", ""] as [string, string, string])].map(([n, icon, ur]) => { const on = chosen.includes(n); return <button key={n} type="button" aria-pressed={on} disabled={!on && full} onClick={() => toggle(n)}
        style={{ display: "inline-flex", alignItems: "center", gap: 7, minHeight: 46, padding: "8px 14px", borderRadius: 999, border: `1px solid ${on ? "#1a4d2e" : "#8fa698"}`, background: on ? "#1a4d2e" : "white", color: on ? "white" : "#1f2b24", fontSize: 16, fontWeight: 600, cursor: "pointer", opacity: !on && full ? .5 : 1 }}>{icon && <span aria-hidden="true">{icon}</span>}{n}{ur && <span lang="ur">{ur}</span>}</button>; })}
    </div>
  </div>;
}
