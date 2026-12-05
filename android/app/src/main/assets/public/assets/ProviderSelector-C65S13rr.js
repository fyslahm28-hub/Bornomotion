import { $t as __toESM, Et as X, Jt as createLucideIcon, Kt as ChevronDown, Qt as require_react, Zt as require_react_dom, jt as Sparkles, qt as Check, wt as require_jsx_runtime } from "./index-CQIIer_c.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Cpu = createLucideIcon("cpu", [
	["path", {
		d: "M12 20v2",
		key: "1lh1kg"
	}],
	["path", {
		d: "M12 2v2",
		key: "tus03m"
	}],
	["path", {
		d: "M17 20v2",
		key: "1rnc9c"
	}],
	["path", {
		d: "M17 2v2",
		key: "11trls"
	}],
	["path", {
		d: "M2 12h2",
		key: "1t8f8n"
	}],
	["path", {
		d: "M2 17h2",
		key: "7oei6x"
	}],
	["path", {
		d: "M2 7h2",
		key: "asdhe0"
	}],
	["path", {
		d: "M20 12h2",
		key: "1q8mjw"
	}],
	["path", {
		d: "M20 17h2",
		key: "1fpfkl"
	}],
	["path", {
		d: "M20 7h2",
		key: "1o8tra"
	}],
	["path", {
		d: "M7 20v2",
		key: "4gnj0m"
	}],
	["path", {
		d: "M7 2v2",
		key: "1i4yhu"
	}],
	["rect", {
		x: "4",
		y: "4",
		width: "16",
		height: "16",
		rx: "2",
		key: "1vbyd7"
	}],
	["rect", {
		x: "8",
		y: "8",
		width: "8",
		height: "8",
		rx: "1",
		key: "z9xiuo"
	}]
]);
// src/components/ui/ProviderSelector.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_react_dom = require_react_dom();
var import_jsx_runtime = require_jsx_runtime();
function getProviderMonogram(p) {
	const words = p.name.trim().split(/\s+/);
	if (words.length >= 2) return `${words[0][0] || ""}${words[1][0] || ""}`.toUpperCase();
	return p.name.slice(0, 2).toUpperCase();
}
function isProviderConfigured(p) {
	if (p.isServerManaged) return Boolean(p.serverKeyConfigured);
	return p.keyPool.some((k) => k.enabled && k.status !== "disabled");
}
function getProviderStatusMeta(p, labels) {
	if (!p.enabled) return {
		text: labels.disabled,
		dotClass: "bg-[#63887A]",
		textClass: "text-[#7FA697]"
	};
	if (!isProviderConfigured(p)) return {
		text: labels.setup,
		dotClass: "bg-[#E5B84B]",
		textClass: "text-[#FDE68A]"
	};
	if (p.health === "error") return {
		text: "Error",
		dotClass: "bg-red-400",
		textClass: "text-red-300"
	};
	if (p.health === "degraded") return {
		text: "Degraded",
		dotClass: "bg-[#E5B84B]",
		textClass: "text-[#FDE68A]"
	};
	return {
		text: p.health === "healthy" ? labels.active : labels.configured,
		dotClass: "bg-emerald-400",
		textClass: "text-emerald-300"
	};
}
var ProviderSelector = ({ value, providers, onChange, label, includeAutoOption = false, autoTitle = "AUTO — Smart Provider Routing", autoSubtitle, autoBadge = "AUTO", disabledLabel = "Disabled", configuredLabel = "Ready", setupNeededLabel = "Key Needed", activeLabel = "Active", compact = false, className = "" }) => {
	const [open, setOpen] = (0, import_react.useState)(false);
	const [isMobileSheet, setIsMobileSheet] = (0, import_react.useState)(false);
	const [menuStyle, setMenuStyle] = (0, import_react.useState)({});
	const triggerRef = (0, import_react.useRef)(null);
	const menuRef = (0, import_react.useRef)(null);
	const listId = (0, import_react.useId)();
	const sortedProviders = (0, import_react.useMemo)(() => providers.slice().sort((a, b) => a.priority - b.priority), [providers]);
	const autoBestProvider = (0, import_react.useMemo)(() => {
		const ready = sortedProviders.filter((p) => p.enabled && isProviderConfigured(p));
		return ready.find((p) => p.health === "healthy") || ready[0] || sortedProviders.find((p) => p.enabled) || sortedProviders[0] || null;
	}, [sortedProviders]);
	const isAuto = includeAutoOption && value === "auto";
	const selectedProvider = isAuto ? null : sortedProviders.find((p) => p.id === value) || sortedProviders[0] || null;
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const updatePosition = () => {
			const mobile = window.innerWidth < 640;
			setIsMobileSheet(mobile);
			if (mobile || !triggerRef.current) return;
			const rect = triggerRef.current.getBoundingClientRect();
			const viewportW = window.innerWidth;
			const viewportH = window.innerHeight;
			const width = Math.min(viewportW - 24, Math.max(rect.width, 320, 380));
			const spaceBelow = viewportH - rect.bottom - 12;
			const spaceAbove = rect.top - 12;
			const openUpward = spaceBelow < 250 && spaceAbove > spaceBelow;
			const left = Math.max(12, Math.min(rect.left, viewportW - width - 12));
			setMenuStyle({
				position: "fixed",
				left,
				width,
				maxHeight: Math.max(200, Math.min(380, openUpward ? spaceAbove : spaceBelow)),
				...openUpward ? { bottom: viewportH - rect.top + 6 } : { top: rect.bottom + 6 },
				zIndex: 80
			});
		};
		updatePosition();
		window.addEventListener("resize", updatePosition);
		window.addEventListener("scroll", updatePosition, true);
		return () => {
			window.removeEventListener("resize", updatePosition);
			window.removeEventListener("scroll", updatePosition, true);
		};
	}, [open]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const prevOverflow = document.body.style.overflow;
		if (window.innerWidth < 640) document.body.style.overflow = "hidden";
		const onKeyDown = (e) => {
			if (e.key === "Escape") {
				e.preventDefault();
				setOpen(false);
				triggerRef.current?.focus();
			}
		};
		const onMouseDown = (e) => {
			const target = e.target;
			if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
			setOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		document.addEventListener("mousedown", onMouseDown);
		return () => {
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
			document.removeEventListener("mousedown", onMouseDown);
		};
	}, [open]);
	const statusLabels = {
		active: activeLabel,
		configured: configuredLabel,
		setup: setupNeededLabel,
		disabled: disabledLabel
	};
	const renderOptions = () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		id: listId,
		role: "listbox",
		"aria-label": label || "AI Provider",
		className: "overflow-y-auto overscroll-contain p-1.5 space-y-1",
		style: { maxHeight: isMobileSheet ? "64dvh" : void 0 },
		children: [includeAutoOption && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			role: "option",
			"aria-selected": isAuto,
			onClick: () => {
				onChange("auto");
				setOpen(false);
				triggerRef.current?.focus();
			},
			className: `w-full min-h-[54px] px-3 py-2 rounded-xl text-start flex items-center gap-3 transition-colors cursor-pointer ${isAuto ? "bg-[#102A21] border border-[#E5B84B]/50 text-[#ECFDF5]" : "border border-emerald-500/10 hover:bg-[#102A21]/70 text-[#ECFDF5]"}`,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "w-8 h-8 rounded-lg bg-[#E5B84B]/15 border border-[#E5B84B]/35 text-[#E5B84B] flex items-center justify-center shrink-0",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0 flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate",
							children: autoTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#E5B84B] text-[#06140F]",
							children: autoBadge
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] text-[#93B8AA] truncate mt-0.5",
						children: autoSubtitle || (autoBestProvider ? `${autoBestProvider.name} · ${autoBestProvider.modelId}` : "Selects best configured provider")
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: `w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isAuto ? "border-[#E5B84B] bg-[#E5B84B] text-[#06140F]" : "border-emerald-500/35"}`,
					children: isAuto && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3 h-3 stroke-[3]" })
				})
			]
		}), sortedProviders.map((p) => {
			const isSelected = !isAuto && selectedProvider?.id === p.id;
			const status = getProviderStatusMeta(p, statusLabels);
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				role: "option",
				"aria-selected": isSelected,
				onClick: () => {
					onChange(p.id);
					setOpen(false);
					triggerRef.current?.focus();
				},
				className: `w-full min-h-[54px] px-3 py-2 rounded-xl text-start flex items-center gap-3 transition-colors cursor-pointer ${isSelected ? "bg-[#102A21] border border-[#E5B84B]/45 text-[#ECFDF5]" : "border border-transparent hover:bg-[#102A21]/70 text-[#ECFDF5]"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-bold font-mono-tabular border ${p.enabled ? "bg-[#06140F] border-emerald-500/30 text-emerald-300" : "bg-[#06140F]/60 border-emerald-500/10 text-[#63887A]"}`,
						children: getProviderMonogram(p)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0 flex-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate",
								children: p.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: `inline-flex items-center gap-1.5 text-[10px] font-medium shrink-0 ${status.textClass}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `w-1.5 h-1.5 rounded-full ${status.dotClass}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: status.text })]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] font-mono-tabular text-[#93B8AA] truncate mt-0.5",
							children: [
								p.modelId,
								" · #",
								p.priority
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${isSelected ? "border-[#E5B84B] bg-[#E5B84B] text-[#06140F]" : "border-emerald-500/35"}`,
						children: isSelected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3 h-3 stroke-[3]" })
					})
				]
			}, p.id);
		})]
	});
	const selectedMeta = selectedProvider ? getProviderStatusMeta(selectedProvider, statusLabels) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `min-w-0 ${className}`,
		children: [
			label && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
				className: "block text-xs text-[#93B8AA] mb-1.5 truncate",
				children: label
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				ref: triggerRef,
				type: "button",
				"aria-haspopup": "listbox",
				"aria-expanded": open,
				"aria-controls": open ? listId : void 0,
				onClick: () => setOpen((v) => !v),
				className: `w-full ${compact ? "min-h-[40px] px-3 py-1.5" : "min-h-[44px] px-3 py-2"} rounded-xl bg-[#06140F] hover:bg-[#081C15] border ${open ? "border-[#E5B84B]" : "border-emerald-500/20 hover:border-[#E5B84B]/40"} text-start flex items-center justify-between gap-2.5 transition-colors cursor-pointer`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 min-w-0 flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "w-7 h-7 rounded-lg bg-[#102A21] border border-emerald-500/25 flex items-center justify-center shrink-0 text-[10px] font-bold font-mono-tabular text-[#E5B84B]",
						children: isAuto ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-3.5 h-3.5" }) : selectedProvider ? getProviderMonogram(selectedProvider) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "w-3.5 h-3.5" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "min-w-0 flex-1",
						children: isAuto ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs sm:text-sm font-medium text-[#ECFDF5] truncate",
								children: autoTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E5B84B]/20 text-[#FDE68A] border border-[#E5B84B]/35",
								children: autoBadge
							})]
						}) : selectedProvider ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs sm:text-sm font-medium text-[#ECFDF5] truncate",
								children: selectedProvider.name
							}), selectedMeta && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `w-1.5 h-1.5 rounded-full shrink-0 ${selectedMeta.dotClass}` })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] font-mono-tabular text-[#93B8AA] truncate",
							children: selectedProvider.modelId
						})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs text-[#93B8AA]",
							children: "Select AI Provider"
						})
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: `w-4 h-4 text-[#93B8AA] shrink-0 transition-transform duration-150 ${open ? "rotate-180 text-[#E5B84B]" : ""}` })]
			}),
			open && typeof document !== "undefined" && (0, import_react_dom.createPortal)(isMobileSheet ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-[80] flex flex-col justify-end bg-black/70 backdrop-blur-xs",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex-1",
					onClick: () => setOpen(false),
					"aria-hidden": "true"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					ref: menuRef,
					className: "w-full rounded-t-2xl bg-[#0B1F18] border-t border-emerald-500/25 shadow-2xl pb-safe overflow-hidden",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3 border-b border-emerald-500/15 flex items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-sm font-semibold text-[#ECFDF5] truncate",
							children: label || "AI Provider"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setOpen(false),
							"aria-label": "Close",
							className: "min-w-[44px] min-h-[44px] -me-2 flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
						})]
					}), renderOptions()]
				})]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: menuRef,
				style: menuStyle,
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/30 shadow-2xl overflow-hidden flex flex-col",
				children: renderOptions()
			}), document.body)
		]
	});
};
export { ProviderSelector as t };
