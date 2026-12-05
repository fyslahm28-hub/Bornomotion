import { $t as __toESM, Et as X, Qt as require_react, Tt as t, h as OFFICIAL_LOGO_SRC, wt as require_jsx_runtime } from "./index-CQIIer_c.js";
import { t as AdminLicensePanel } from "./AdminLicensePanel-BcPV3dpk.js";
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
	(0, import_react.useEffect)(() => {
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const onKeyDown = (e) => {
			if (e.key === "Escape") handleClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		role: "dialog",
		"aria-modal": "true",
		"aria-label": copy.owner.portalTitle,
		className: `fixed inset-0 z-50 bg-[#04100C]/95 backdrop-blur-md overflow-y-auto pt-safe pb-safe p-3 sm:p-8 ${closing ? "opacity-0" : "opacity-100"} transition-opacity`,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "max-w-5xl mx-auto rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/25 p-4 sm:p-7 space-y-5 shadow-2xl",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3 border-b border-emerald-500/15 pb-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "w-9 h-9 rounded-xl border border-[#E5B84B]/40 bg-[#06140F] aspect-square overflow-hidden flex items-center justify-center shrink-0",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: OFFICIAL_LOGO_SRC,
							alt: "BornoMotion",
							width: 36,
							height: 36,
							className: "w-full h-full object-contain block"
						})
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
					className: "min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#06140F] border border-emerald-500/20 text-xs text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "hidden sm:inline",
						children: copy.owner.closePortalBtn
					})]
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
