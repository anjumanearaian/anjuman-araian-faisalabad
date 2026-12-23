// GOV-06/09: a drawing in place of the photo, which stays private until both sides agree.
import { Lock } from "lucide-react";
export function CandidateAvatar({ gender, size = 84, locked = true }: { gender?: string; size?: number; locked?: boolean }) {
  const female = gender === "female";
  return <span role="img" aria-label={`${female ? "Girl" : "Boy"}, photo is private`} style={{ position: "relative", display: "inline-block", width: size, height: size, flexShrink: 0 }}>
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ borderRadius: 16, display: "block" }}>
      <rect width="100" height="100" fill={female ? "#f3e9d6" : "#dfeae3"}/>
      {female ? <>
        <path d="M50 14C29 14 22 32 22 50c0 20-6 34-10 50h76c-4-16-10-30-10-50 0-18-7-36-28-36Z" fill="#2f7a52"/>
        <ellipse cx="50" cy="47" rx="17" ry="20" fill="#e7bf98"/>
        <path d="M33 43c2-13 9-18 17-18s15 5 17 18c-6-6-12-9-17-9s-11 3-17 9Z" fill="#3a2a22"/>
        <path d="M30 40c-1 26 8 38 20 44 12-6 21-18 20-44 9 22 6 44-2 60H32c-8-16-11-38-2-60Z" fill="#256644"/>
      </> : <>
        <path d="M12 100c2-22 16-31 38-31s36 9 38 31Z" fill="#256644"/>
        <path d="M42 60h16v13l-8 9-8-9Z" fill="#cf9f78"/>
        <ellipse cx="50" cy="45" rx="17" ry="20" fill="#e0b48c"/>
        <path d="M32 44c-3-17 6-27 18-27s21 10 18 27c-3-8-6-11-9-13-7 2-14 2-20 0-3 3-5 6-7 13Z" fill="#33261f"/>
        <path d="M36 52c2 12 8 15 14 15s12-3 14-15c-4 5-8 6-14 6s-10-1-14-6Z" fill="#33261f"/>
      </>}
    </svg>
    {locked && <span style={{ position: "absolute", right: -5, bottom: -5, width: 28, height: 28, borderRadius: "50%", background: "white", border: "1px solid #b9cfc1", display: "grid", placeItems: "center", color: "#1a4d2e" }}><Lock size={15} aria-hidden="true"/></span>}
  </span>;
}
