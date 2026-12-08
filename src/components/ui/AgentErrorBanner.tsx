import React, { useState } from 'react';
import { AlertTriangle, ClipboardCopy, Settings } from 'lucide-react';
import type { AgentErrorDiagnostics } from '../../types/bornomotion';

const CATEGORY_BN: Record<string, string> = {
  network: 'নেটওয়ার্ক বা সার্ভারে সংযোগ হয়নি',
  invalid_json: 'এজেন্টের উত্তর ভাঙা/কাটা JSON ছিল (সংযোগ ঠিক আছে)',
  '401_403_auth': 'API কী ভুল বা অনুমতি নেই',
  '429_rate_limit': 'অনুরোধের সীমা শেষ, একটু পরে চেষ্টা করুন',
  '402_quota': 'কোটা বা বিলিং শেষ',
  '5xx_server': 'প্রোভাইডারের সার্ভার ত্রুটি',
  timeout: 'সময় শেষ',
  model_unavailable: 'এই মডেল এখন পাওয়া যায় না',
  no_active_provider: 'কোনো চালু প্রোভাইডার/কী নেই। সেটিংসে কী দিন',
};

interface AgentErrorBannerProps {
  message?: string | null;
  diagnostics?: AgentErrorDiagnostics | null;
  className?: string;
  onNavigateSettings?: () => void;
}

export const AgentErrorBanner: React.FC<AgentErrorBannerProps> = ({
  message,
  diagnostics,
  className = '',
  onNavigateSettings,
}) => {
  const [copied, setCopied] = useState(false);
  const safeMessage = diagnostics?.message || message;
  if (!safeMessage) return null;

  const categoryBn = diagnostics
    ? (CATEGORY_BN[diagnostics.errorCategory] ?? diagnostics.errorCategory)
    : null;
  const needsKey =
    diagnostics?.errorCategory === 'no_active_provider' ||
    diagnostics?.errorCategory === '401_403_auth';

  const copyProblem = async () => {
    const lines = [
      `এজেন্ট: ${diagnostics?.agentName || diagnostics?.agent || ''}`,
      `প্রোভাইডার: ${diagnostics?.providerName || diagnostics?.providerId || ''}`,
      `মডেল: ${diagnostics?.modelId || ''}`,
      `ত্রুটির ধরন: ${categoryBn || ''}${diagnostics?.httpStatus ? ` (HTTP ${diagnostics.httpStatus})` : ''}`,
      `বিকল্প প্রোভাইডারে চেষ্টা: ${diagnostics?.failoverAttempted ? 'হ্যাঁ' : 'না'}`,
      `উপযুক্ত প্রোভাইডার আছে কি: ${diagnostics?.compatibleProviderAvailable ? `হ্যাঁ (${diagnostics.compatibleProvidersCount})` : 'না'}`,
      ...(diagnostics?.attempts?.length
        ? [
            'চেষ্টাগুলো:',
            ...diagnostics.attempts.map(
              (a) =>
                `- ${a.providerName || a.providerId} / ${a.modelId || ''}${a.errorClass ? ` [${a.errorClass}]` : ''}${a.httpStatus ? ` HTTP ${a.httpStatus}` : ''}${a.message ? `: ${a.message}` : ''}`,
            ),
          ]
        : []),
      `বার্তা: ${safeMessage}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = lines;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      role="alert"
      className={`rounded-xl bg-red-950/50 border border-red-500/35 p-3.5 text-xs text-red-200 space-y-2 ${className}`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-semibold text-red-200 break-words">{safeMessage}</div>
          {diagnostics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1.5 border-t border-red-500/20 font-mono-tabular text-[11px] text-red-200/90">
              <div>
                <span className="text-red-300/75">এজেন্ট:</span>{' '}
                <span>{diagnostics.agentName || diagnostics.agent}</span>
              </div>
              <div>
                <span className="text-red-300/75">প্রোভাইডার:</span>{' '}
                <span>
                  {diagnostics.providerName || diagnostics.providerId || 'none'}
                </span>
              </div>
              <div>
                <span className="text-red-300/75">মডেল:</span>{' '}
                <span>{diagnostics.modelId || 'none'}</span>
              </div>
              <div>
                <span className="text-red-300/75">ত্রুটির ধরন:</span>{' '}
                <span>
                  {categoryBn}
                  {diagnostics.httpStatus ? ` (HTTP ${diagnostics.httpStatus})` : ''}
                </span>
              </div>
              <div>
                <span className="text-red-300/75">বিকল্প প্রোভাইডারে চেষ্টা:</span>{' '}
                <span>{diagnostics.failoverAttempted ? 'হ্যাঁ' : 'না'}</span>
              </div>
              <div>
                <span className="text-red-300/75">উপযুক্ত প্রোভাইডার আছে কি:</span>{' '}
                <span>
                  {diagnostics.compatibleProviderAvailable
                    ? `হ্যাঁ (${diagnostics.compatibleProvidersCount})`
                    : 'না'}
                </span>
              </div>
            </div>
          )}
          {diagnostics && diagnostics.attempts && diagnostics.attempts.length > 0 && (
            <div className="pt-1.5 border-t border-red-500/20 font-mono-tabular text-[11px] text-red-200/90 space-y-1">
              <div className="text-red-300/75">চেষ্টাগুলো (কোন প্রোভাইডারে কী হলো):</div>
              <ul className="space-y-1">
                {diagnostics.attempts.map((a, i) => (
                  <li key={`${a.providerId}-${a.modelId}-${i}`} className="break-words">
                    <span className="text-red-300/75">{i + 1}.</span>{' '}
                    <span>{a.providerName || a.providerId}</span>
                    {' / '}
                    <span>{a.modelId || 'none'}</span>
                    {a.errorClass ? (
                      <>
                        {' '}
                        <span>[{a.errorClass}]</span>
                      </>
                    ) : null}
                    {a.httpStatus ? <span> HTTP {a.httpStatus}</span> : null}
                    {a.message ? (
                      <>
                        {': '}
                        <span>{a.message}</span>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {diagnostics?.errorCategory === 'no_active_provider' && (
            <ul className="list-disc ps-4 pt-1 text-[11px] text-red-200/90 space-y-0.5">
              <li>Render-এ bornomotion-backend-এর Environment-এ GEMINI_API_KEY বসান।</li>
              <li>অ্যাপের সেটিংসে প্রোভাইডারের API কী পেস্ট করে সংযোগ যাচাই করুন।</li>
              <li>FreeModel ব্যর্থ হলে Gemini-কে দ্বিতীয় প্রোভাইডার রাখুন।</li>
            </ul>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={copyProblem}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-100 hover:bg-red-500/20 cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              {copied ? 'কপি হয়েছে' : 'সমস্যা কপি করুন'}
            </button>
            {needsKey && onNavigateSettings && (
              <button
                type="button"
                onClick={onNavigateSettings}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                সেটিংসে গিয়ে কী দিন
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
