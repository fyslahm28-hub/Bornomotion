import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { UILanguage } from '../types/bornomotion';
import { t } from '../i18n/translations';
import { AdminLicensePanel, type VerifiedAdminSession } from './AdminLicensePanel';
import { OFFICIAL_LOGO_SRC } from './BrandLogo';

interface OwnerAuthModalProps {
  lang: UILanguage;
  session: VerifiedAdminSession | null;
  onSessionChange: (session: VerifiedAdminSession | null) => void;
  onClose: () => void;
}

export const OwnerAuthModal: React.FC<OwnerAuthModalProps> = ({
  lang,
  session,
  onSessionChange,
  onClose,
}) => {
  const [closing, setClosing] = useState(false);
  const copy = t(lang);

  const handleClose = () => {
    setClosing(true);
    if (window.location.hash === '#owner-auth') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#04100C]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8 ${
        closing ? 'opacity-0' : 'opacity-100'
      } transition-opacity`}
    >
      <div className="max-w-5xl mx-auto rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/25 p-5 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-emerald-500/15 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={OFFICIAL_LOGO_SRC}
              alt="BornoMotion"
              className="w-9 h-9 rounded-xl border border-[#E5B84B]/40 object-cover shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#ECFDF5] truncate">{copy.owner.portalTitle}</h2>
              <p className="text-xs text-[#93B8AA] mt-0.5 truncate">{copy.owner.portalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={copy.owner.closePortalBtn}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#06140F] border border-emerald-500/20 text-xs text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>{copy.owner.closePortalBtn}</span>
          </button>
        </div>

        <AdminLicensePanel
          lang={lang}
          session={session}
          onSessionChange={onSessionChange}
        />
      </div>
    </div>
  );
};
