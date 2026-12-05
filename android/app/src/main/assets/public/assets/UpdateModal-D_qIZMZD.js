import { $t as __toESM, At as TriangleAlert, Et as X, Ft as Play, Gt as CircleCheck, Ht as Download, Jt as createLucideIcon, Lt as LoaderCircle, Nt as ShieldAlert, Ot as WifiOff, Pt as Settings, Qt as require_react, Tt as t, c as openPlayStoreForUpdate, d as refreshInstallPermissionOnResume, f as startOrResumeUpdateDownload, i as formatBytes, j as isNativeAndroid, jt as Sparkles, o as installUpdateNow, r as closeOrMinimizeUpdateModal, s as openInstallPermissionSettings, t as cancelUpdateDownload, u as pauseUpdateDownload, wt as require_jsx_runtime, zt as HardDriveDownload } from "./index-CQIIer_c.js";
import { t as ExternalLink } from "./external-link-C7NheTaC.js";
import { t as Pause } from "./pause-BcZUv37A.js";
import { t as RefreshCw } from "./refresh-cw-BhYkn3xo.js";
import { t as ShieldCheck } from "./shield-check-L5wbcW9R.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Minimize2 = createLucideIcon("minimize-2", [
	["path", {
		d: "m14 10 7-7",
		key: "oa77jy"
	}],
	["path", {
		d: "M20 10h-6V4",
		key: "mjg0md"
	}],
	["path", {
		d: "m3 21 7-7",
		key: "tjx5ai"
	}],
	["path", {
		d: "M4 14h6v6",
		key: "rmj7iw"
	}]
]);
// src/components/UpdateModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var UpdateModal = ({ lang, updateState }) => {
	const copy = t(lang);
	const { manifest, checkResult, modalOpen, progress, verification, environment, lastErrorCode } = updateState;
	const isMandatory = Boolean(checkResult?.mandatoryEffective);
	const belowMin = Boolean(checkResult?.belowMinSupported);
	const status = progress.status;
	const nativeAndroid = isNativeAndroid();
	import_react.useEffect(() => {
		if (!modalOpen || !manifest || !checkResult) return;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const onKeyDown = (e) => {
			if (e.key === "Escape" && !isMandatory) {
				e.preventDefault();
				closeOrMinimizeUpdateModal(false);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [
		modalOpen,
		manifest,
		checkResult,
		isMandatory
	]);
	if (!modalOpen || !manifest || !checkResult) return null;
	const resolveErrorText = () => {
		if (!lastErrorCode && status !== "error") return null;
		switch (lastErrorCode) {
			case "offline": return copy.updates.errorOffline;
			case "sha256_mismatch": return copy.updates.errorSha256Mismatch;
			case "cert_mismatch": return copy.updates.errorCertMismatch;
			case "downgrade_blocked": return copy.updates.errorDowngradeBlocked;
			case "invalid_apk": return copy.updates.errorInvalidApk;
			default: return `${copy.updates.errorDownloadFailed}${updateState.lastErrorMessage ? ` (${updateState.lastErrorMessage})` : ""}`;
		}
	};
	const errorText = resolveErrorText();
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		role: "dialog",
		"aria-modal": "true",
		"aria-labelledby": "bm-update-dialog-title",
		className: "fixed inset-0 z-40 bg-[#04100C]/92 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto pt-safe pb-safe",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-lg rounded-2xl bg-[#0B1F18] border border-emerald-500/30 shadow-2xl overflow-hidden my-auto",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-5 border-b border-emerald-500/15 flex items-start justify-between gap-3 bg-[#06140F]/70",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isMandatory ? "bg-[#E5B84B]/15 text-[#E5B84B]" : "bg-emerald-500/15 text-emerald-400"}`,
							children: isMandatory ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-5 h-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${isMandatory ? "bg-[#E5B84B] text-[#06140F]" : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"}`,
								children: isMandatory ? copy.updates.mandatoryBadge : copy.updates.availableBadge
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] font-mono-tabular text-[#7FA697] uppercase",
								children: manifest.channel
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							id: "bm-update-dialog-title",
							className: "text-base font-bold text-[#ECFDF5] mt-1",
							children: isMandatory ? copy.updates.mandatoryTitle : copy.updates.dialogTitle
						})] })]
					}), !isMandatory && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => closeOrMinimizeUpdateModal(false),
						"aria-label": copy.common.close,
						className: "min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-5 space-y-4 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#7FA697]",
										children: copy.updates.currentVersion
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular font-semibold text-[#ECFDF5] mt-0.5",
										children: [
											"v",
											environment.versionName,
											" (",
											environment.versionCode,
											")"
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#06140F] border border-emerald-500/30 p-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-emerald-300",
										children: copy.updates.latestVersion
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular font-bold text-[#E5B84B] mt-0.5",
										children: [
											"v",
											manifest.versionName,
											" (",
											manifest.versionCode,
											")"
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#7FA697]",
										children: copy.updates.fileSize
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-mono-tabular font-medium text-[#ECFDF5] mt-0.5",
										children: formatBytes(manifest.apkSizeBytes)
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#7FA697]",
										children: copy.updates.releaseDate
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-mono-tabular font-medium text-[#ECFDF5] mt-0.5",
										children: new Date(manifest.releaseDate).toLocaleDateString()
									})]
								})
							]
						}),
						isMandatory && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-xl bg-[#E5B84B]/10 border border-[#E5B84B]/30 p-3 text-[#FDE68A] space-y-1",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "leading-relaxed",
								children: belowMin ? copy.updates.belowMinVersionNotice : copy.updates.mandatoryDataSafeNote
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3.5 space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-semibold text-emerald-300",
								children: copy.updates.changelogTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "max-h-36 overflow-y-auto whitespace-pre-wrap text-[#D1FAE5] leading-relaxed text-xs pe-1",
								children: manifest.changelog
							})]
						}),
						environment.isPlayStoreInstall && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-emerald-950/40 border border-emerald-500/25 p-3 space-y-2 text-emerald-200",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: copy.updates.playStoreInstallNote }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void openPlayStoreForUpdate(),
								className: "w-full min-h-[38px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.openPlayStoreBtn })]
							})]
						}),
						(status === "downloading" || status === "paused" || status === "verifying" || status === "ready_to_install" || status === "installing") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-[#06140F] border border-emerald-500/20 p-3.5 space-y-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[11px] font-mono-tabular",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#ECFDF5] flex items-center gap-1.5",
										children: [status === "verifying" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin text-[#E5B84B]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HardDriveDownload, { className: "w-3.5 h-3.5 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: status === "verifying" ? copy.updates.verifyingIntegrity : status === "ready_to_install" ? copy.updates.readyToInstall : status === "installing" ? copy.updates.installingNotice : copy.updates.backgroundDownloading })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-emerald-300 font-semibold",
										children: [progress.percent, "%"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-2 w-full rounded-full bg-[#102A21] overflow-hidden",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-full bg-gradient-to-r from-emerald-500 to-[#E5B84B] transition-all duration-200",
										style: { width: `${Math.min(100, Math.max(0, progress.percent))}%` }
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[11px] font-mono-tabular text-[#93B8AA]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										formatBytes(progress.downloadedBytes),
										" / ",
										formatBytes(progress.totalBytes || manifest.apkSizeBytes)
									] }), manifest.sha256 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										"SHA-256: ",
										manifest.sha256.slice(0, 12),
										"…"
									] })]
								})
							]
						}),
						verification?.valid && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-emerald-950/45 border border-emerald-500/30 p-3 space-y-1 text-emerald-200",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4 text-emerald-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.sha256Verified })]
							}), nativeAndroid && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-4 h-4 text-emerald-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.certVerified })]
							})]
						}),
						status === "needs_permission" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-[#E5B84B]/10 border border-[#E5B84B]/35 p-3.5 space-y-2.5 text-[#FDE68A]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 font-semibold",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.permissionTitle })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "leading-relaxed opacity-90",
									children: copy.updates.permissionGuide
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void openInstallPermissionSettings(),
										className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#E5B84B] text-[#06140F] font-semibold cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.openPermissionSettings })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void refreshInstallPermissionOnResume(),
										className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] text-emerald-300 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.recheckPermissionBtn })]
									})]
								})
							]
						}),
						errorText && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-red-950/45 border border-red-500/35 p-3 text-red-200 flex items-start gap-2",
							children: [lastErrorCode === "offline" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WifiOff, { className: "w-4 h-4 shrink-0 mt-0.5 text-red-300" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-red-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "leading-relaxed",
								children: errorText
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-5 pt-0 flex flex-wrap items-center justify-end gap-2",
					children: [
						(status === "available" || status === "up_to_date" || status === "idle") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void startOrResumeUpdateDownload(false),
							className: "min-h-[42px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-bold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.downloadNow })]
						}),
						status === "downloading" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void pauseUpdateDownload(),
							className: "min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#102A21] border border-emerald-500/25 text-[#E5B84B] font-semibold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.pauseBtn })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void cancelUpdateDownload(),
							className: "min-h-[40px] px-3.5 rounded-xl bg-red-950/60 text-red-300 text-xs cursor-pointer",
							children: copy.updates.cancelBtn
						})] }),
						status === "paused" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void startOrResumeUpdateDownload(true),
							className: "min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.resumeBtn })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void cancelUpdateDownload(),
							className: "min-h-[40px] px-3.5 rounded-xl bg-red-950/60 text-red-300 text-xs cursor-pointer",
							children: copy.updates.cancelBtn
						})] }),
						status === "error" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void startOrResumeUpdateDownload(progress.downloadedBytes > 0),
							className: "min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.retryBtn })]
						}),
						(status === "ready_to_install" || status === "installing") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: status === "installing",
							onClick: () => void installUpdateNow(),
							className: "min-h-[42px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-bold text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.installNow })]
						}),
						!isMandatory && status === "downloading" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => closeOrMinimizeUpdateModal(true),
							className: "min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#06140F] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] text-xs cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimize2, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.updates.minimizeBtn })]
						}),
						!isMandatory && status !== "downloading" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => closeOrMinimizeUpdateModal(false),
							className: "min-h-[40px] px-3.5 rounded-xl bg-[#06140F] border border-emerald-500/20 text-[#93B8AA] hover:text-[#ECFDF5] text-xs cursor-pointer",
							children: copy.updates.laterBtn
						})
					]
				})
			]
		})
	});
};
export { UpdateModal };
