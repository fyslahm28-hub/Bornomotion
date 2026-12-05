import { $t as __toESM, Ht as Download, Jt as createLucideIcon, Qt as require_react, Tt as t, Ut as Copy, Vt as Film, qt as Check, wt as require_jsx_runtime } from "./index-CQIIer_c.js";
import { t as Search } from "./search-BkbRI4UH.js";
import { t as Trash2 } from "./trash-2-DSDf0B_p.js";
import { t as exportProjectBundleZip } from "./videoExporter--ksUIRMD.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var BookmarkPlus = createLucideIcon("bookmark-plus", [
	["path", {
		d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z",
		key: "1fy3hk"
	}],
	["line", {
		x1: "12",
		x2: "12",
		y1: "7",
		y2: "13",
		key: "1cppfj"
	}],
	["line", {
		x1: "15",
		x2: "9",
		y1: "10",
		y2: "10",
		key: "1gty7f"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var PenLine = createLucideIcon("pen-line", [["path", {
	d: "M13 21h8",
	key: "1jsn5i"
}], ["path", {
	d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
	key: "1a8usu"
}]]);
// src/components/ProjectsView.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ProjectsView = ({ lang, projects, onOpenProject, onRenameProject, onDuplicateProject, onDeleteProject }) => {
	const copy = t(lang);
	const [query, setQuery] = (0, import_react.useState)("");
	const [filter, setFilter] = (0, import_react.useState)("all");
	const [editingId, setEditingId] = (0, import_react.useState)(null);
	const [renameVal, setRenameVal] = (0, import_react.useState)("");
	const [confirmDeleteId, setConfirmDeleteId] = (0, import_react.useState)(null);
	const [copiedId, setCopiedId] = (0, import_react.useState)(null);
	const filtered = projects.filter((p) => {
		if (!(!query.trim() || p.name.toLowerCase().includes(query.toLowerCase()) || p.id.toLowerCase().includes(query.toLowerCase()) || p.description.toLowerCase().includes(query.toLowerCase()))) return false;
		if (filter === "code") return p.projectType !== "bornomotion-scenes";
		if (filter === "scenes") return p.projectType === "bornomotion-scenes" && !p.isUserTemplate;
		if (filter === "templates") return Boolean(p.isUserTemplate);
		return true;
	});
	const handleExportZip = async (proj) => {
		const blob = await exportProjectBundleZip(proj);
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${proj.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_bundle.zip`;
		a.click();
		URL.revokeObjectURL(url);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 sm:space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col sm:flex-row sm:items-center justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "text-xl font-bold text-[#ECFDF5]",
					children: copy.projects.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs text-[#93B8AA] mt-0.5 tabular-nums",
					children: [
						projects.length,
						" ",
						copy.projects.savedCount
					]
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative w-full sm:w-72",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-[#7FA697] absolute start-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "search",
						value: query,
						onChange: (e) => setQuery(e.target.value),
						placeholder: copy.projects.searchPlaceholder,
						className: "w-full min-h-[42px] rounded-xl bg-[#0B1F18] border border-emerald-500/20 ps-9 pe-3 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15 w-fit",
				children: [
					{
						id: "all",
						label: copy.projects.all
					},
					{
						id: "code",
						label: copy.projects.codeProjects
					},
					{
						id: "scenes",
						label: copy.projects.sceneStories
					},
					{
						id: "templates",
						label: copy.projects.userTemplates
					}
				].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setFilter(f.id),
					className: `min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${filter === f.id ? "bg-[#102A21] text-emerald-300 border border-emerald-500/30" : "text-[#93B8AA] hover:text-[#ECFDF5]"}`,
					children: f.label
				}, f.id))
			}),
			filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-10 text-center text-sm text-[#93B8AA]",
				children: copy.projects.emptySearch
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
				children: filtered.map((proj) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 flex flex-col justify-between gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
						editingId === proj.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: renameVal,
								onChange: (e) => setRenameVal(e.target.value),
								className: "flex-1 min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-400 px-2.5 text-sm text-[#ECFDF5]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: async () => {
									if (renameVal.trim()) await onRenameProject(proj.id, renameVal.trim());
									setEditingId(null);
								},
								className: "px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
								children: copy.common.save
							})]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-base font-semibold text-[#ECFDF5] line-clamp-1",
								children: proj.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									setEditingId(proj.id);
									setRenameVal(proj.name);
								},
								title: "Rename",
								className: "p-1.5 rounded-lg text-[#93B8AA] hover:text-emerald-300 cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "w-3.5 h-3.5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-1 flex items-center gap-2 text-xs font-mono-tabular text-[#7FA697]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "truncate",
								children: proj.id
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									navigator.clipboard.writeText(proj.id);
									setCopiedId(proj.id);
									setTimeout(() => setCopiedId(null), 1500);
								},
								className: "text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0",
								title: "Copy Project ID",
								children: copiedId === proj.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-3.5 h-3.5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-xs text-[#93B8AA] line-clamp-2",
							children: proj.description || proj.visual.topic
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 text-xs text-[#7FA697] font-mono-tabular",
							children: [
								proj.projectType,
								" · ",
								proj.visual.aspectRatio,
								" · ",
								proj.visual.fps,
								"fps ·",
								" ",
								new Date(proj.updatedAt).toLocaleDateString()
							]
						})
					] }), confirmDeleteId === proj.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-red-950/40 border border-red-500/30 p-3 flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs text-red-200",
							children: copy.projects.deleteConfirm
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setConfirmDeleteId(null),
								className: "px-2.5 py-1 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
								children: copy.projects.cancelDelete
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: async () => {
									await onDeleteProject(proj.id);
									setConfirmDeleteId(null);
								},
								className: "px-2.5 py-1 rounded-lg bg-red-500 text-white text-xs font-semibold cursor-pointer",
								children: copy.projects.yesDelete
							})]
						})]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pt-3 border-t border-emerald-500/10 flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onOpenProject(proj),
							className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-3.5 h-3.5" }), copy.projects.openStudio]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => onDuplicateProject(proj.id, false),
									title: "Duplicate Project",
									"aria-label": "Duplicate Project",
									className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-4 h-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => onDuplicateProject(proj.id, true),
									title: "Save as User Template",
									"aria-label": "Save as User Template",
									className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-[#E5B84B] cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BookmarkPlus, { className: "w-4 h-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => handleExportZip(proj),
									title: "Export Project ZIP",
									"aria-label": "Export Project ZIP",
									className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#93B8AA] hover:text-emerald-300 cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setConfirmDeleteId(proj.id),
									title: "Delete Project",
									"aria-label": "Delete Project",
									className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-red-950/60 text-[#93B8AA] hover:text-red-400 cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" })
								})
							]
						})]
					})]
				}, proj.id))
			})
		]
	});
};
export { ProjectsView };
