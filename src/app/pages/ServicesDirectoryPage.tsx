import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { useMember } from "../context/MemberContext";
import { fetchPublicServices, whatsappLink, type PublicService } from "../lib/serviceListingStore";
import { smartSearchMatch } from "../lib/smartSearch";
import "../../styles/member-self-service.css";

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));

export function ServicesDirectoryPage() {
  const { member } = useMember();
  const [services, setServices] = useState<PublicService[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");

  const load = () => { setFailed(false); setServices(null); fetchPublicServices().then(setServices).catch(() => setFailed(true)); };
  useEffect(load, []);
  const shown = useMemo(() => (services || []).filter((s) => (!category || s.category === category) && (!city || s.city === city)
    && (!search.trim() || smartSearchMatch([s.title, s.category, s.city, s.area, s.description, s.memberName], search))), [services, search, category, city]);

  return <div>
    <PageHeader title="Services Directory" subtitle="Services offered by approved members of the Anjuman" breadcrumb={["Home", "Services Directory"]} />
    <section className="aea-self" style={{ maxWidth: 1140, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div className="aea-self__card aea-self__head" style={{ background: "#f8f5ef" }}>
        <div style={{ maxWidth: 640 }}><h3>Do you offer a service?</h3><p>Approved members can list it from their member portal. The office reviews each listing before it appears here.</p></div>
        <Link className="aea-self__button" to={member ? "/member/portal?tab=services" : "/member/login"}>{member ? "Add my service" : "Sign in to add a service"}</Link>
      </div>
      {!!services?.length && <div className="aea-self__filters">
        <label>Search<input type="search" value={search} placeholder="Service, name or city" onChange={(e) => setSearch(e.target.value)} /></label>
        <label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{unique(services.map((s) => s.category)).map((v) => <option key={v}>{v}</option>)}</select></label>
        <label>City<select value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{unique(services.map((s) => s.city)).map((v) => <option key={v}>{v}</option>)}</select></label>
      </div>}
      {failed && <div role="alert" className="aea-self__notice aea-self__notice--error">The directory could not be loaded. <button type="button" className="aea-self__button aea-self__button--plain" onClick={load}>Try again</button></div>}
      {!services && !failed && <p>Loading services…</p>}
      {services && !shown.length && <p style={{ padding: "36px 0", textAlign: "center" }}>{services.length ? "No service matches your search. Try another word, category or city." : "No services are listed yet."}</p>}
      <div className="aea-self__directory">{shown.map((s) => { const wa = whatsappLink(s.whatsapp); return <article className="aea-self__card" key={s.id}>
        <h4>{s.title}</h4>
        <p><strong>{s.memberName}</strong></p>
        <p className="aea-self__muted">{s.category}</p>
        <p className="aea-self__muted">{s.area ? `${s.area}, ` : ""}{s.city}</p>
        <p style={{ whiteSpace: "pre-line" }}>{s.description}</p>
        {s.memberOffer && <p><strong>For members:</strong> {s.memberOffer}</p>}
        <div className="aea-self__actions"><a className="aea-self__button" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>Call</a>{wa && <a className="aea-self__button aea-self__button--whatsapp" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}</div>
      </article>; })}</div>
    </section>
  </div>;
}
