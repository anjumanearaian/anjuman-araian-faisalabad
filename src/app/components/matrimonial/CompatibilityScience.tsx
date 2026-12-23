import { VALUE_ITEMS, EMOTIONAL_ITEMS, PERSONALITY_ITEMS, TRAIT_LABELS, traitScores, type Scale } from "../../lib/matrimonialScience";

// AEA-MAT-05: optional, private, research-based compatibility questions. Large touch targets, Urdu + English.
const GREEN = "#1a4a2e", GOLD = "#c9a84c";
export type ValueAnswers = Record<string, { v?: number; dealBreaker?: boolean }>;
export type ScaleAnswers = Record<string, number | undefined>;

function Likert({ value, onChange, label }: { value?: number; onChange: (v: number | undefined) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} style={{ display: "flex", gap: 6 }}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(value === n ? undefined : n)} style={{ flex: "0 1 44px", minWidth: 0, padding: 0, height: 44, borderRadius: 10, border: `2px solid ${value === n ? GREEN : "#d5ded8"}`, background: value === n ? GREEN : "white", color: value === n ? "white" : GREEN, fontWeight: 800, fontSize: 17, cursor: "pointer" }}>{n}</button>)}</div>;
}
function ScaleRow({ q, value, onChange, children }: { q: Scale; value?: number; onChange: (v: number | undefined) => void; children?: React.ReactNode }) {
  return <div style={{ border: "1px solid #e8ece9", borderRadius: 12, padding: 12 }}>
    <div style={{ color: GREEN, fontWeight: 800, fontSize: 16 }}>{q.label}</div>
    <div lang="ur" dir="rtl" style={{ color: "#3d4c44", fontSize: 16, lineHeight: 1.8 }}>{q.urdu}</div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8, alignItems: "center", marginTop: 8 }} className="sci-row">
      <span style={{ fontSize: 16, color: "#3d4c44" }}>{q.low}</span><div style={{ gridColumn: "1 / -1", gridRow: 2 }}><Likert value={value} onChange={onChange} label={q.label} /></div><span style={{ fontSize: 16, color: "#3d4c44", textAlign: "right" }}>{q.high}</span>
    </div>
    {children}
  </div>;
}
function Group({ title, urdu, note, done, total, children }: { title: string; urdu: string; note: string; done: number; total: number; children: React.ReactNode }) {
  return <details style={{ border: "1px solid #e3e8e4", borderRadius: 14, background: "white", marginTop: 12 }}>
    <summary style={{ cursor: "pointer", padding: 14, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
      <span><strong style={{ color: GREEN, fontSize: 17 }}>{title}</strong><span lang="ur" dir="rtl" style={{ display: "block", color: "#3d4c44", fontSize: 15 }}>{urdu}</span></span>
      <span style={{ background: done === total ? "#dcfce7" : "#f3f4f6", color: done === total ? "#166534" : "#555", borderRadius: 20, padding: "5px 10px", fontWeight: 800, fontSize: 15, whiteSpace: "nowrap" }}>{done}/{total}</span>
    </summary>
    <div style={{ padding: "0 14px 14px", display: "grid", gap: 10 }}><p style={{ fontSize: 15, color: "#3d4c44", lineHeight: 1.7, margin: 0 }}>{note}</p>{children}</div>
  </details>;
}
export function CompatibilityScience({ values, emotional, personality, onValues, onEmotional, onPersonality }: {
  values: ValueAnswers; emotional: ScaleAnswers; personality: ScaleAnswers;
  onValues: (v: ValueAnswers) => void; onEmotional: (v: ScaleAnswers) => void; onPersonality: (v: ScaleAnswers) => void;
}) {
  const vDone = VALUE_ITEMS.filter(q => values[q.key]?.v).length, eDone = EMOTIONAL_ITEMS.filter(q => emotional[q.key]).length, pDone = PERSONALITY_ITEMS.filter(q => personality[q.key]).length;
  const traits = traitScores(personality);
  return <section aria-label="Compatibility questions" style={{ marginTop: 16, background: "#fbfaf6", border: `1px solid ${GOLD}55`, borderRadius: 16, padding: 14 }}>
    <h3 style={{ color: GREEN, margin: 0, fontSize: 19 }}>Deeper compatibility (optional) · گہری ہم آہنگی</h3>
    <p style={{ fontSize: 15, color: "#3d4c44", lineHeight: 1.7 }}>Based on marriage research: shared life expectations, similar ways of handling disagreements, and personality. Your answers are private. Other families only see an overall percentage, never your answers. These are not medical or mental-health questions.</p>
    <Group title="Values & life expectations" urdu="اقدار اور زندگی کی توقعات" done={vDone} total={VALUE_ITEMS.length} note="Choose where you stand. Tick “Deal-breaker” only for points you cannot compromise on; profiles far apart on those points are ranked much lower.">
      {VALUE_ITEMS.map(q => <ScaleRow key={q.key} q={q} value={values[q.key]?.v} onChange={v => onValues({ ...values, [q.key]: { ...values[q.key], v } })}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 15, cursor: "pointer" }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={!!values[q.key]?.dealBreaker} onChange={e => onValues({ ...values, [q.key]: { ...values[q.key], dealBreaker: e.target.checked } })} />Deal-breaker for me · یہ میرے لیے لازمی ہے</label>
      </ScaleRow>)}
    </Group>
    <Group title="Conflict, communication & emotional style" urdu="اختلاف، گفتگو اور جذباتی انداز" done={eDone} total={EMOTIONAL_ITEMS.length} note="There are no right or wrong answers. Couples with similar styles usually find it easier to resolve disagreements.">
      {EMOTIONAL_ITEMS.map(q => <ScaleRow key={q.key} q={q} value={emotional[q.key]} onChange={v => onEmotional({ ...emotional, [q.key]: v })} />)}
    </Group>
    <Group title="Personality (20 short statements)" urdu="شخصیت (۲۰ مختصر جملے)" done={pDone} total={PERSONALITY_ITEMS.length} note="1 = not like me at all, 5 = very much like me. Public-domain Mini-IPIP questionnaire. Your trait summary below is shown only to you.">
      {PERSONALITY_ITEMS.map(q => <div key={q.key} style={{ border: "1px solid #e8ece9", borderRadius: 12, padding: 12, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px" }}><div style={{ fontSize: 16, color: "#26352d", fontWeight: 700 }}>{q.en}</div><div lang="ur" dir="rtl" style={{ fontSize: 16, color: "#3d4c44", lineHeight: 1.8 }}>{q.ur}</div></div>
        <Likert value={personality[q.key]} onChange={v => onPersonality({ ...personality, [q.key]: v })} label={q.en} />
      </div>)}
      {Object.values(traits).some(v => v != null) && <div style={{ background: "white", border: "1px solid #e3e8e4", borderRadius: 12, padding: 12 }}>
        <strong style={{ color: GREEN, fontSize: 16 }}>Your private summary · صرف آپ کے لیے</strong>
        {Object.entries(traits).map(([t, v]) => v == null ? null : <div key={t} style={{ display: "grid", gridTemplateColumns: "150px 1fr 40px", gap: 8, alignItems: "center", marginTop: 8, fontSize: 15 }}>
          <span>{TRAIT_LABELS[t].en} · {TRAIT_LABELS[t].ur}</span>
          <div style={{ height: 10, background: "#edf1ee", borderRadius: 6 }}><div style={{ width: `${((v - 1) / 4) * 100}%`, height: 10, background: GREEN, borderRadius: 6 }} /></div><b>{v}</b>
        </div>)}
        <p style={{ fontSize: 15, color: "#3d4c44", marginBottom: 0 }}>Both ends of each scale are normal; this is self-description, not a test result.</p>
      </div>}
    </Group>
    <style>{`@media(max-width:600px){.sci-row{grid-template-columns:1fr!important;justify-items:start}.sci-row span:last-child{text-align:left!important}}`}</style>
  </section>;
}
