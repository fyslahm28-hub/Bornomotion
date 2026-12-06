import { Clipboard } from '@capacitor/clipboard';

/**
 * Fix 7: কপি/পেস্ট — ফোনে navigator.clipboard প্রায়ই ব্যর্থ হয়, তাই প্রথমে
 * Capacitor Clipboard প্লাগইন, তারপর ওয়েব clipboard, শেষে textarea ফলব্যাক।
 * সব ইনপুটে নেটিভ long-press পেস্ট আগের মতোই থাকবে।
 */
export async function copyText(t: string): Promise<boolean> {
  if (!t) return false;
  try {
    await Clipboard.write({ string: t });
    return true;
  } catch {
    /* নিচে ফলব্যাক */
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(t);
      return true;
    }
  } catch {
    /* নিচে ফলব্যাক */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** পেস্ট করা না গেলে null ফেরে — তখন "আঙুল চেপে ধরে পেস্ট করুন" টোস্ট দেখাতে হবে। */
export async function pasteText(): Promise<string | null> {
  try {
    const result = await Clipboard.read();
    const value = result?.value;
    if (typeof value === 'string' && value.length > 0) return value;
    return null;
  } catch {
    /* নিচে ফলব্যাক */
  }
  try {
    if (navigator.clipboard?.readText) {
      const value = await navigator.clipboard.readText();
      return typeof value === 'string' && value.length > 0 ? value : null;
    }
  } catch {
    /* পড়া যায়নি */
  }
  return null;
}
