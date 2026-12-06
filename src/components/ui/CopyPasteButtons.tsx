import React, { useState } from 'react';
import { Check, ClipboardPaste, Copy } from 'lucide-react';
import { copyText, pasteText } from '../../utils/clip';

function useOneSecondToast() {
  const [toast, setToast] = useState<string | null>(null);
  const show = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1000);
  };
  return { toast, show };
}

/** Fix 7: ছোট কপি বোতাম — ট্যাপে ১ সেকেন্ড "কপি হয়েছে" টোস্ট। */
export const CopyBtn: React.FC<{ value: string; label?: string }> = ({
  value,
  label = 'কপি',
}) => {
  const { toast, show } = useOneSecondToast();
  const [done, setDone] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => {
          void copyText(value).then((ok) => {
            show(ok ? 'কপি হয়েছে' : 'কপি করা গেল না');
            if (ok) {
              setDone(true);
              window.setTimeout(() => setDone(false), 1200);
            }
          });
        }}
        aria-label="কপি করুন"
        title="কপি করুন"
        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer shrink-0"
      >
        {done ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        <span className="hidden sm:inline">{done ? 'কপি হয়েছে' : label}</span>
      </button>
      {toast && (
        <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#E5B84B] text-[#06140F] text-[11px] font-semibold px-2 py-1 z-30">
          {toast}
        </span>
      )}
    </span>
  );
};

/** Fix 7: ছোট পেস্ট বোতাম — পেস্ট না গেলে long-press নির্দেশনা দেয়। */
export const PasteBtn: React.FC<{ onText: (text: string) => void; label?: string }> = ({
  onText,
  label = 'পেস্ট',
}) => {
  const { toast, show } = useOneSecondToast();
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => {
          void pasteText().then((text) => {
            if (text === null) {
              show('পেস্ট করা গেল না। বক্সে আঙুল চেপে ধরে পেস্ট করুন');
            } else {
              onText(text);
              show('পেস্ট হয়েছে');
            }
          });
        }}
        aria-label="পেস্ট করুন"
        title="পেস্ট করুন"
        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer shrink-0"
      >
        <ClipboardPaste className="w-4 h-4" />
        <span className="hidden sm:inline">{label}</span>
      </button>
      {toast && (
        <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#E5B84B] text-[#06140F] text-[11px] font-semibold px-2 py-1 z-30">
          {toast}
        </span>
      )}
    </span>
  );
};
