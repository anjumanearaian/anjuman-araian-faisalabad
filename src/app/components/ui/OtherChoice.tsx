// GOV-03/09/11: store actual text in the existing canonical field.
const input={width:"100%",minHeight:44,border:"1px solid #cbd7ce",borderRadius:7,padding:10,boxSizing:"border-box" as const,fontSize:14,background:"white"};
export function unresolvedOther(value:unknown){return typeof value==="string"&&/^(other|others|other\s*\/\s*add new)$/i.test(value.trim())}
export function OtherChoice({label,value,options,onChange,maxLength=120}:{label:string;value:string;options:readonly string[];onChange:(value:string)=>void;maxLength?:number}){
 const known=options.filter(x=>!unresolvedOther(x));const custom=!!value&&!known.includes(value);
 return <div style={{display:"grid",gap:7}}><select aria-label={label} style={input} value={custom?"Other":value} onChange={e=>onChange(e.target.value)}><option value="">Select</option>{known.map(x=><option key={x}>{x}</option>)}<option value="Other">Other / Add new · دیگر</option></select>{custom&&<input aria-label={label+" - specify other"} style={input} maxLength={maxLength} placeholder="Please specify · وضاحت لکھیں" value={unresolvedOther(value)?"":value} onChange={e=>onChange(e.target.value||"Other")}/>}</div>;
}
export function HeightFeetInches({value,onChange,label="Height in feet and inches",placeholder="Select / optional"}:{value:string;onChange:(value:string)=>void;label?:string;placeholder?:string}){
 const inches=value?Math.round(Number(value)/2.54):"";
 return <select aria-label={label} style={input} value={inches} onChange={e=>onChange(e.target.value?String(Math.round(Number(e.target.value)*2.54)):"")}><option value="">{placeholder}</option>{Array.from({length:44},(_,i)=>i+47).filter(n=>Math.round(n*2.54)>=120).map(n=><option key={n} value={n}>{Math.floor(n/12)} ft {n%12} in</option>)}</select>;
}
