// GOV-03/09: owners type their social pages as free text. Only links to known social sites become buttons.
const SITES: Array<[string, RegExp]> = [["Facebook", /(^|\.)(facebook|fb)\.com$/], ["YouTube", /(^|\.)youtube\.com$|^youtu\.be$/], ["Instagram", /(^|\.)instagram\.com$/], ["X / Twitter", /(^|\.)(twitter|x)\.com$/], ["LinkedIn", /(^|\.)linkedin\.com$/], ["TikTok", /(^|\.)tiktok\.com$/], ["WhatsApp Channel", /(^|\.)whatsapp\.com$/], ["Telegram", /^t\.me$/], ["Threads", /(^|\.)threads\.(net|com)$/], ["Pinterest", /(^|\.)pinterest\.com$/]];
export function readBusinessSocial(text?: string): Array<{ site: string; url: string }> {
  const out: Array<{ site: string; url: string }> = [];
  for (const word of String(text || "").split(/[\s,;|]+/)) {
    if (!/[a-z]\.[a-z]+\/\S/i.test(word)) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(word) ? word : `https://${word}`), site = SITES.find(([, host]) => host.test(url.hostname.toLowerCase()))?.[0];
      if (site && !out.some((x) => x.url === url.href)) out.push({ site, url: url.href });
    } catch { /* not a link */ }
  }
  return out.slice(0, 8);
}
