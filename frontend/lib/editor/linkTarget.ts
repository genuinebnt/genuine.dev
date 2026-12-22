/** A domain typed without its scheme: "example.com/path". Only endings that are not also file names or page names. */
const BARE_DOMAIN = /^(www\.[^\s/@]+|([a-z0-9-]+\.)+(com|org|net|io|dev|edu|gov|app|ai))(:\d+)?([/?#]\S*)?$/i;

/** The address the link box's text stands for, or null when it names a page to look up instead. */
export function linkAddress(value: string): string | null {
    const text = value.trim();
    if (!text || /\s/.test(text)) return null;
    if (/^(https?:\/\/|mailto:|\/|#)/i.test(text)) return text;
    return BARE_DOMAIN.test(text) ? `https://${text}` : null;
}
