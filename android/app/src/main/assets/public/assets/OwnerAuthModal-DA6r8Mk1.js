import { Dt as X, Et as t, Xt as __toESM, Yt as require_react, p as OFFICIAL_LOGO_SRC, wt as require_jsx_runtime } from "./index-Cwhd7ZDh.js";
import { t as AdminLicensePanel } from "./AdminLicensePanel-CZCtYfVW.js";
// src/components/OwnerAuthModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var OwnerAuthModal = ({ lang, session, onSessionChange, onClose }) => {
	const [closing, setClosing] = (0, import_react.useState)(false);
	const copy = t(lang);
	const handleClose = () => {
		setClosing(true);
		if (window.location.hash === "#owner-auth") window.history.replaceState(null, "", window.location.pathname + window.location.search);
		onClose();
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `fixed inset-0 z-50 bg-[#04100C]/95 backdrop-blur-md overflow-y-auto p-4 sm:p-8 ${closing ? "opacity-0" : "opacity-100"} transition-opacity`,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-5xl mx-auto rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/25 p-5 sm:p-7 space-y-5 shadow-2xl",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3 border-b border-emerald-500/15 pb-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: OFFICIAL_LOGO_SRC,
						alt: "BornoMotion",
						className: "w-9 h-9 rounded-xl border border-[#E5B84B]/40 object-cover shrink-0"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "text-base font-bold text-[#ECFDF5] truncate",
							children: copy.owner.portalTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#93B8AA] mt-0.5 truncate",
							children: copy.owner.portalSubtitle
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: handleClose,
					"aria-label": copy.owner.closePortalBtn,
					className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#06140F] border border-emerald-500/20 text-xs text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.owner.closePortalBtn })]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminLicensePanel, {
				lang,
				session,
				onSessionChange
			})]
		})
	});
};
export { OwnerAuthModal };
