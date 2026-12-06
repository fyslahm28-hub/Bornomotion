import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { AgentErrorDiagnostics } from '../../types/bornomotion';

interface AgentErrorBannerProps {
  message?: string | null;
  diagnostics?: AgentErrorDiagnostics | null;
  className?: string;
}

export const AgentErrorBanner: React.FC<AgentErrorBannerProps> = ({
  message,
  diagnostics,
  className = '',
}) => {
  const safeMessage = diagnostics?.message || message;
  if (!safeMessage) return null;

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
                <span className="text-red-300/75">Agent:</span>{' '}
                <span>{diagnostics.agentName || diagnostics.agent}</span>
              </div>
              <div>
                <span className="text-red-300/75">Provider:</span>{' '}
                <span>
                  {diagnostics.providerName || diagnostics.providerId || 'none'}
                </span>
              </div>
              <div>
                <span className="text-red-300/75">Model:</span>{' '}
                <span>{diagnostics.modelId || 'none'}</span>
              </div>
              <div>
                <span className="text-red-300/75">Error Category:</span>{' '}
                <span>
                  {diagnostics.errorCategory}
                  {diagnostics.httpStatus ? ` (HTTP ${diagnostics.httpStatus})` : ''}
                </span>
              </div>
              <div>
                <span className="text-red-300/75">Failover Attempted:</span>{' '}
                <span>{diagnostics.failoverAttempted ? 'Yes' : 'No'}</span>
              </div>
              <div>
                <span className="text-red-300/75">Compatible Provider Available:</span>{' '}
                <span>
                  {diagnostics.compatibleProviderAvailable
                    ? `Yes (${diagnostics.compatibleProvidersCount})`
                    : 'No (0)'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
