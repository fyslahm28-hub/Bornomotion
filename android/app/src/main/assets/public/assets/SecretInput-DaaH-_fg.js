import { $t as __toESM, Jt as createLucideIcon, Qt as require_react, wt as require_jsx_runtime } from "./index-CQIIer_c.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var EyeOff = createLucideIcon("eye-off", [
	["path", {
		d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
		key: "ct8e1f"
	}],
	["path", {
		d: "M14.084 14.158a3 3 0 0 1-4.242-4.242",
		key: "151rxh"
	}],
	["path", {
		d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
		key: "13bj9a"
	}],
	["path", {
		d: "m2 2 20 20",
		key: "1ooewy"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Eye = createLucideIcon("eye", [["path", {
	d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
	key: "1nclc0"
}], ["circle", {
	cx: "12",
	cy: "12",
	r: "3",
	key: "1v7zrd"
}]]);
// src/components/ui/SecretInput.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var SecretInput = ({ label, wrapperClassName = "", className = "", showLabel = "Show key", hideLabel = "Hide key", ...rest }) => {
	const [revealed, setRevealed] = (0, import_react.useState)(false);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `min-w-0 ${wrapperClassName}`,
		children: [label && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
			className: "block text-[11px] text-[#93B8AA] mb-1 truncate",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative flex items-center",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				...rest,
				type: revealed ? "text" : "password",
				autoComplete: "off",
				spellCheck: false,
				className: `w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-[#E5B84B] focus:outline-none ps-3 pe-11 text-xs text-[#ECFDF5] font-mono-tabular ${className}`
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: () => setRevealed((v) => !v),
				"aria-label": revealed ? hideLabel : showLabel,
				title: revealed ? hideLabel : showLabel,
				className: "absolute end-1 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer",
				children: revealed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EyeOff, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-4 h-4" })
			})]
		})]
	});
};
export { SecretInput as t };
