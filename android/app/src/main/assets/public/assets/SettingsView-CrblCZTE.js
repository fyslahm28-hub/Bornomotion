import { $t as __toESM, A as getLocalDiagnostics, F as resolveApiUrl, Gt as CircleCheck, Jt as createLucideIcon, Kt as ChevronDown, L as setCustomApiBaseUrl, Lt as LoaderCircle, M as isPwaStandalone, Mt as Smartphone, O as getAndroidDeviceDiagnostics, Qt as require_react, Rt as KeyRound, S as getAppCheckHeaders, Tt as t, Ut as Copy, g as getOrCreateDeviceInfo, i as formatBytes, j as isNativeAndroid, k as getApiBaseUrl, l as openUpdateModal, m as SelectDropdown, n as checkAppUpdates, p as LanguageSelector, qt as Check, v as revalidateLicenseWithServer, w as clearLocalDiagnostics, wt as require_jsx_runtime, y as saveStoredLicenseState } from "./index-CQIIer_c.js";
import { t as ExternalLink } from "./external-link-C7NheTaC.js";
import { t as Plus } from "./plus-CcgH_Nbm.js";
import { t as RefreshCw } from "./refresh-cw-BhYkn3xo.js";
import { t as RotateCcw } from "./rotate-ccw-DIIKy0sX.js";
import { t as Save } from "./save-KarQ1Pze.js";
import { t as ShieldCheck } from "./shield-check-L5wbcW9R.js";
import { t as Trash2 } from "./trash-2-DSDf0B_p.js";
import { t as AdminLicensePanel } from "./AdminLicensePanel-BcPV3dpk.js";
import { t as ProviderSelector } from "./ProviderSelector-C65S13rr.js";
import { t as SecretInput } from "./SecretInput-DaaH-_fg.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var CircleQuestionMark = createLucideIcon("circle-question-mark", [
	["circle", {
		cx: "12",
		cy: "12",
		r: "10",
		key: "1mglay"
	}],
	["path", {
		d: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3",
		key: "1u773s"
	}],
	["path", {
		d: "M12 17h.01",
		key: "p32p05"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var SlidersVertical = createLucideIcon("sliders-vertical", [
	["path", {
		d: "M10 8h4",
		key: "1sr2af"
	}],
	["path", {
		d: "M12 21v-9",
		key: "17s77i"
	}],
	["path", {
		d: "M12 8V3",
		key: "13r4qs"
	}],
	["path", {
		d: "M17 16h4",
		key: "h1uq16"
	}],
	["path", {
		d: "M19 12V3",
		key: "o1uvq1"
	}],
	["path", {
		d: "M19 21v-5",
		key: "qua636"
	}],
	["path", {
		d: "M3 14h4",
		key: "bcjad9"
	}],
	["path", {
		d: "M5 10V3",
		key: "cb8scm"
	}],
	["path", {
		d: "M5 21v-7",
		key: "1w1uti"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Volume2 = createLucideIcon("volume-2", [
	["path", {
		d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
		key: "uqj9uw"
	}],
	["path", {
		d: "M16 9a5 5 0 0 1 0 6",
		key: "1q6k2b"
	}],
	["path", {
		d: "M19.364 18.364a9 9 0 0 0 0-12.728",
		key: "ijwkga"
	}]
]);
// src/components/SettingsView.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var SettingsView = ({ lang, settings, providers, narrationCredentials, licenseState, updateState, verifiedAdminSession, onAdminSessionChange, onLanguageChanged, onSettingsUpdated, onProvidersUpdated, onNarrationUpdated, onLicenseUpdated }) => {
	const copy = t(lang);
	const [tab, setTab] = (0, import_react.useState)("providers");
	const [expandedProviderId, setExpandedProviderId] = (0, import_react.useState)("gemini-server");
	const [providerDrafts, setProviderDrafts] = (0, import_react.useState)({});
	const [savingProviderId, setSavingProviderId] = (0, import_react.useState)(null);
	const [newKeyInput, setNewKeyInput] = (0, import_react.useState)({});
	const [newKeyLabel, setNewKeyLabel] = (0, import_react.useState)({});
	const [providerMsg, setProviderMsg] = (0, import_react.useState)({});
	const [testingId, setTestingId] = (0, import_react.useState)(null);
	const [discoveringId, setDiscoveringId] = (0, import_react.useState)(null);
	const [showAddCustom, setShowAddCustom] = (0, import_react.useState)(false);
	const [customName, setCustomName] = (0, import_react.useState)("");
	const [customProtocol, setCustomProtocol] = (0, import_react.useState)("openai-compatible");
	const [customBaseUrl, setCustomBaseUrl] = (0, import_react.useState)("");
	const [customModelId, setCustomModelId] = (0, import_react.useState)("");
	const [customApiKey, setCustomApiKey] = (0, import_react.useState)("");
	const [elKey, setElKey] = (0, import_react.useState)("");
	const [elVoice, setElVoice] = (0, import_react.useState)(narrationCredentials.elevenlabs.defaultVoiceId);
	const [elModel, setElModel] = (0, import_react.useState)(narrationCredentials.elevenlabs.defaultModelId);
	const [ctKey, setCtKey] = (0, import_react.useState)("");
	const [ctVoice, setCtVoice] = (0, import_react.useState)(narrationCredentials.cartesia.defaultVoiceId);
	const [ctModel, setCtModel] = (0, import_react.useState)(narrationCredentials.cartesia.defaultModelId);
	const [narrationVoices, setNarrationVoices] = (0, import_react.useState)({});
	const [narrationMsg, setNarrationMsg] = (0, import_react.useState)(null);
	const [licenseSubView, setLicenseSubView] = (0, import_react.useState)("user");
	const [copiedLicKey, setCopiedLicKey] = (0, import_react.useState)(false);
	const [renewalMsg, setRenewalMsg] = (0, import_react.useState)(null);
	const [checkingUpdates, setCheckingUpdates] = (0, import_react.useState)(false);
	const [serverUrlInput, setServerUrlInput] = (0, import_react.useState)(() => getApiBaseUrl());
	const [serverUrlSavedMsg, setServerUrlSavedMsg] = (0, import_react.useState)(null);
	const [diagEntries, setDiagEntries] = (0, import_react.useState)(() => getLocalDiagnostics());
	const [androidDeviceInfo, setAndroidDeviceInfo] = (0, import_react.useState)(null);
	import_react.useEffect(() => {
		if (isNativeAndroid()) getAndroidDeviceDiagnostics().then((info) => {
			if (info) setAndroidDeviceInfo(info);
		});
	}, []);
	const { deviceId } = getOrCreateDeviceInfo();
	const hasVerifiedAdmin = Boolean(verifiedAdminSession?.token);
	const updateGlobalSettings = async (patch) => {
		if (patch.uiLanguage && onLanguageChanged) {
			onLanguageChanged(patch.uiLanguage);
			return;
		}
		const res = await fetch("/api/settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(patch)
		});
		const data = await res.json();
		if (res.ok && data.settings) onSettingsUpdated(data.settings);
	};
	const updateProvider = async (id, patch) => {
		const res = await fetch(`/api/providers/${id}`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(patch)
		});
		const data = await res.json();
		if (res.ok && data.providers) onProvidersUpdated(data.providers);
		else if (data.error) setProviderMsg((m) => ({
			...m,
			[id]: data.error
		}));
	};
	const saveProviderDraft = async (provider) => {
		const draft = providerDrafts[provider.id];
		if (!draft) return;
		setSavingProviderId(provider.id);
		try {
			await updateProvider(provider.id, {
				...draft.baseUrl !== void 0 ? { baseUrl: draft.baseUrl } : {},
				...draft.modelId !== void 0 ? { modelId: draft.modelId } : {},
				...draft.priority !== void 0 ? { priority: draft.priority } : {}
			});
			setProviderDrafts((prev) => {
				const next = { ...prev };
				delete next[provider.id];
				return next;
			});
			setProviderMsg((m) => ({
				...m,
				[provider.id]: copy.editor.savedNotice
			}));
		} finally {
			setSavingProviderId(null);
		}
	};
	const addProviderKey = async (id) => {
		const keyVal = newKeyInput[id]?.trim();
		if (!keyVal) return;
		const res = await fetch(`/api/providers/${id}/keys`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				label: newKeyLabel[id] || "API Key",
				apiKey: keyVal
			})
		});
		const data = await res.json();
		if (res.ok && data.providers) {
			onProvidersUpdated(data.providers);
			setNewKeyInput((m) => ({
				...m,
				[id]: ""
			}));
			setNewKeyLabel((m) => ({
				...m,
				[id]: ""
			}));
			setProviderMsg((m) => ({
				...m,
				[id]: "OK"
			}));
		}
	};
	const deleteProviderKey = async (providerId, keyId) => {
		const res = await fetch(`/api/providers/${providerId}/keys/${keyId}`, { method: "DELETE" });
		const data = await res.json();
		if (res.ok && data.providers) onProvidersUpdated(data.providers);
	};
	const handleTestProvider = async (id) => {
		setTestingId(id);
		setProviderMsg((m) => ({
			...m,
			[id]: ""
		}));
		try {
			const res = await fetch(`/api/providers/${id}/test`, { method: "POST" });
			const data = await res.json();
			if (data.providers) onProvidersUpdated(data.providers);
			setProviderMsg((m) => ({
				...m,
				[id]: res.ok ? `OK (${data.latencyMs}ms): ${data.reply}` : data.error || "Provider test failed."
			}));
		} finally {
			setTestingId(null);
		}
	};
	const handleDiscoverModels = async (id) => {
		setDiscoveringId(id);
		try {
			const res = await fetch(`/api/providers/${id}/models/discover`, { method: "POST" });
			const data = await res.json();
			if (data.providers) onProvidersUpdated(data.providers);
			setProviderMsg((m) => ({
				...m,
				[id]: res.ok ? `${data.models?.length || 0} models` : data.error || "Model discovery failed."
			}));
		} finally {
			setDiscoveringId(null);
		}
	};
	const handleAddCustomProvider = async (e) => {
		e.preventDefault();
		const res = await fetch("/api/providers", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: customName,
				protocol: customProtocol,
				baseUrl: customBaseUrl,
				modelId: customModelId,
				apiKey: customApiKey
			})
		});
		const data = await res.json();
		if (res.ok && data.providers) {
			onProvidersUpdated(data.providers);
			setShowAddCustom(false);
			setCustomName("");
			setCustomBaseUrl("");
			setCustomModelId("");
			setCustomApiKey("");
		} else setProviderMsg((m) => ({
			...m,
			custom: data.error || "Failed to add provider."
		}));
	};
	const saveNarrationCreds = async (provider) => {
		setNarrationMsg(null);
		const res = await fetch("/api/narration/credentials", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(provider === "elevenlabs" ? {
				provider,
				apiKey: elKey || void 0,
				defaultVoiceId: elVoice,
				defaultModelId: elModel
			} : {
				provider,
				apiKey: ctKey || void 0,
				defaultVoiceId: ctVoice,
				defaultModelId: ctModel
			})
		});
		const data = await res.json();
		if (res.ok) {
			onNarrationUpdated(data.narrationCredentials);
			if (provider === "elevenlabs") setElKey("");
			else setCtKey("");
			setNarrationMsg(`${provider}: ${copy.common.save}`);
		}
	};
	const testNarrationProvider = async (provider) => {
		setNarrationMsg(null);
		const res = await fetch("/api/narration/test", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ provider })
		});
		const data = await res.json();
		if (data.narrationCredentials) onNarrationUpdated(data.narrationCredentials);
		if (res.ok) {
			setNarrationVoices((v) => ({
				...v,
				[provider]: data.voices || []
			}));
			setNarrationMsg(`${provider}: ${data.voices?.length || 0} voices`);
		} else setNarrationMsg(data.error || `${provider} verification failed.`);
	};
	const handleDeactivateDevice = async () => {
		const appCheckHeaders = await getAppCheckHeaders();
		await fetch(resolveApiUrl("/api/license/deactivate"), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...appCheckHeaders
			},
			body: JSON.stringify({
				licenseKey: licenseState.licenseKey,
				deviceId
			})
		});
		saveStoredLicenseState(null);
		onLicenseUpdated({
			activated: false,
			licenseKey: ""
		});
	};
	const handleRequestRenewal = async () => {
		const appCheckHeaders = await getAppCheckHeaders();
		if ((await fetch(resolveApiUrl("/api/license/request-renewal"), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...appCheckHeaders
			},
			body: JSON.stringify({
				licenseKey: licenseState.licenseKey,
				deviceId,
				requestedPlan: "30d",
				message: "Renewal requested from User License Dashboard"
			})
		})).ok) setRenewalMsg(copy.license.renewalSentAdmin);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 sm:space-y-6 max-w-5xl mx-auto",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "text-xl font-bold text-[#ECFDF5]",
					children: copy.settings.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "text-xs font-mono-tabular text-[#7FA697]",
					children: [
						copy.settings.lastUsedAi,
						": ",
						settings.lastUsedProviderId
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15",
				children: [
					{
						id: "providers",
						label: copy.settings.providersTab,
						icon: KeyRound
					},
					{
						id: "narration",
						label: copy.settings.narrationTab,
						icon: Volume2
					},
					{
						id: "global",
						label: copy.settings.globalTab,
						icon: SlidersVertical
					},
					{
						id: "license",
						label: copy.settings.licenseTab,
						icon: ShieldCheck
					}
				].map((tb) => {
					const Icon = tb.icon;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setTab(tb.id),
						className: `min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${tab === tb.id ? "bg-[#102A21] text-emerald-300 border border-emerald-500/30" : "text-[#93B8AA] hover:text-[#ECFDF5]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-3.5 h-3.5" }), tb.label]
					}, tb.id);
				})
			}),
			tab === "providers" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 flex flex-wrap items-end justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-end gap-4 flex-1 min-w-[260px]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderSelector, {
								label: copy.settings.primaryAiProvider,
								value: settings.primaryProviderId,
								providers,
								onChange: (providerId) => updateGlobalSettings({ primaryProviderId: providerId }),
								activeLabel: copy.settings.activeTag,
								configuredLabel: copy.settings.configuredTag,
								setupNeededLabel: copy.settings.setupNeededTag,
								disabledLabel: copy.create.disabledTag,
								className: "w-full sm:w-80"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "min-h-[44px] inline-flex items-center gap-2 text-xs text-[#ECFDF5] cursor-pointer px-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: settings.failoverEnabled,
									onChange: (e) => updateGlobalSettings({ failoverEnabled: e.target.checked }),
									className: "accent-emerald-500"
								}), copy.settings.autoFailoverLabel]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setShowAddCustom((v) => !v),
								className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5" }), copy.settings.addCustomBtn]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: async () => {
									const res = await fetch("/api/providers/reset", { method: "POST" });
									const data = await res.json();
									if (res.ok) {
										onProvidersUpdated(data.providers);
										onSettingsUpdated(data.settings);
									}
								},
								className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] text-xs text-[#E5B84B] cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-3.5 h-3.5" }), copy.settings.resetDefaultsBtn]
							})]
						})]
					}),
					showAddCustom && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: handleAddCustomProvider,
						className: "rounded-2xl bg-[#0B1F18] border border-emerald-400/35 p-5 space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-sm font-semibold text-[#ECFDF5]",
								children: copy.settings.addCustomTitle
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: customName,
										onChange: (e) => setCustomName(e.target.value),
										placeholder: copy.settings.providerNamePlaceholder,
										className: "min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
										value: customProtocol,
										onChange: (val) => setCustomProtocol(val),
										ariaLabel: "Protocol",
										options: [
											{
												value: "openai-compatible",
												label: "OpenAI-Compatible"
											},
											{
												value: "anthropic-compatible",
												label: "Anthropic-Compatible"
											},
											{
												value: "custom",
												label: "Custom"
											}
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "url",
										required: true,
										value: customBaseUrl,
										onChange: (e) => setCustomBaseUrl(e.target.value),
										placeholder: "https://api.example.com/v1",
										className: "min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										required: true,
										value: customModelId,
										onChange: (e) => setCustomModelId(e.target.value),
										placeholder: copy.settings.modelIdPlaceholder,
										className: "min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SecretInput, {
								value: customApiKey,
								onChange: (e) => setCustomApiKey(e.target.value),
								placeholder: copy.settings.apiKeyPlaceholder,
								showLabel: copy.settings.showKeyLabel,
								hideLabel: copy.settings.hideKeyLabel
							}),
							providerMsg.custom && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-red-400",
								children: providerMsg.custom
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								className: "min-h-[42px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
								children: copy.settings.saveProviderBtn
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-3",
						children: providers.map((p) => {
							const isOpen = expandedProviderId === p.id;
							const draft = providerDrafts[p.id];
							const currentBaseUrl = draft?.baseUrl ?? p.baseUrl;
							const currentModelId = draft?.modelId ?? p.modelId;
							const currentPriority = draft?.priority ?? p.priority;
							const hasDraftChanges = Boolean(draft) && (currentBaseUrl !== p.baseUrl || currentModelId !== p.modelId || currentPriority !== p.priority);
							const isConfigured = p.isServerManaged ? Boolean(p.serverKeyConfigured) : p.keyPool.some((k) => k.enabled && k.status !== "disabled");
							const monogram = p.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || p.name.slice(0, 2).toUpperCase();
							const statusLabel = !p.enabled ? copy.create.disabledTag : !isConfigured ? copy.settings.setupNeededTag : p.health === "error" ? "Error" : p.health === "healthy" ? copy.settings.activeTag : copy.settings.configuredTag;
							const statusBadgeClass = !p.enabled ? "bg-[#06140F] text-[#7FA697] border-emerald-500/15" : !isConfigured ? "bg-[#E5B84B]/12 text-[#FDE68A] border-[#E5B84B]/30" : p.health === "error" ? "bg-red-950/60 text-red-300 border-red-500/30" : "bg-emerald-500/12 text-emerald-300 border-emerald-500/30";
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-2xl bg-[#0B1F18] border transition-colors overflow-hidden ${isOpen ? "border-emerald-400/35" : "border-emerald-500/15"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									onClick: () => setExpandedProviderId(isOpen ? "" : p.id),
									role: "button",
									tabIndex: 0,
									onKeyDown: (e) => {
										if (e.key === "Enter" || e.key === " ") {
											e.preventDefault();
											setExpandedProviderId(isOpen ? "" : p.id);
										}
									},
									className: "p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-[#102A21]/55",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-0 flex-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-9 h-9 rounded-xl bg-[#06140F] border border-emerald-500/25 flex items-center justify-center shrink-0 text-xs font-bold font-mono-tabular text-[#E5B84B]",
											children: monogram
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 flex-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center gap-2",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "text-sm font-semibold text-[#ECFDF5] truncate",
														children: p.name
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: `px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass}`,
														children: statusLabel
													}),
													settings.primaryProviderId === p.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "px-2 py-0.5 rounded-md bg-[#E5B84B]/15 border border-[#E5B84B]/30 text-[10px] font-semibold text-[#E5B84B]",
														children: "Primary"
													})
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] font-mono-tabular text-[#93B8AA] truncate mt-0.5",
												children: [
													currentModelId,
													" · #",
													p.priority,
													p.lastLatencyMs ? ` · ${p.lastLatencyMs}ms` : ""
												]
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2.5 shrink-0",
										onClick: (e) => e.stopPropagation(),
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "min-h-[38px] inline-flex items-center gap-1.5 text-xs text-[#ECFDF5] cursor-pointer px-2 rounded-lg hover:bg-[#102A21]",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: p.enabled,
													onChange: (e) => updateProvider(p.id, { enabled: e.target.checked }),
													className: "accent-emerald-500"
												}), copy.settings.enabledLabel]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: testingId === p.id,
												onClick: () => handleTestProvider(p.id),
												className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#15362B] border border-emerald-500/25 text-xs text-emerald-300 cursor-pointer",
												children: [testingId === p.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }), copy.settings.testBtn]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												"aria-label": isOpen ? "Collapse provider" : "Expand provider",
												onClick: () => setExpandedProviderId(isOpen ? "" : p.id),
												className: "min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: `w-4 h-4 transition-transform duration-150 ${isOpen ? "rotate-180 text-[#E5B84B]" : ""}` })
											})
										]
									})]
								}), isOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-4 pt-3 border-t border-emerald-500/15 space-y-4 text-xs bg-[#091A14]/60",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2 text-[#93B8AA]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												copy.settings.capabilitiesLabel,
												":",
												" ",
												[
													p.capabilities.text && "Text",
													p.capabilities.vision && "Vision",
													p.capabilities.toolCalling && "Tools",
													p.capabilities.jsonOutput && "JSON",
													p.capabilities.reasoning && "Reasoning"
												].filter(Boolean).join(" · "),
												" ",
												"· ",
												(p.capabilities.contextLength / 1e3).toFixed(0),
												"K"
											] }), p.docsUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
												href: p.docsUrl,
												target: "_blank",
												rel: "noreferrer",
												className: "inline-flex items-center gap-1 text-emerald-400 hover:underline",
												children: [
													copy.settings.officialDocs,
													" ",
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "w-3 h-3" })
												]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "block text-[11px] text-[#93B8AA] mb-1",
													children: copy.settings.baseUrl
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "url",
													disabled: p.isServerManaged,
													value: currentBaseUrl,
													onChange: (e) => setProviderDrafts((prev) => ({
														...prev,
														[p.id]: {
															...prev[p.id],
															baseUrl: e.target.value
														}
													})),
													className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5] disabled:opacity-60"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "block text-[11px] text-[#93B8AA] mb-1",
													children: copy.settings.activeModelId
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: currentModelId,
													onChange: (e) => setProviderDrafts((prev) => ({
														...prev,
														[p.id]: {
															...prev[p.id],
															modelId: e.target.value
														}
													})),
													className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs font-mono-tabular text-[#ECFDF5]"
												})] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "block text-[11px] text-[#93B8AA] mb-1",
													children: copy.settings.failoverPriority
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 1,
													max: 50,
													value: currentPriority,
													onChange: (e) => setProviderDrafts((prev) => ({
														...prev,
														[p.id]: {
															...prev[p.id],
															priority: Number(e.target.value) || 1
														}
													})),
													className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs font-mono-tabular text-[#ECFDF5]"
												})] })
											]
										}),
										p.availableModels.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
											compact: true,
											label: copy.settings.selectDiscoveredModel,
											value: p.availableModels.includes(currentModelId) ? currentModelId : p.availableModels[0],
											onChange: (modelId) => {
												setProviderDrafts((prev) => ({
													...prev,
													[p.id]: {
														...prev[p.id],
														modelId
													}
												}));
												updateProvider(p.id, { modelId });
											},
											options: p.availableModels.map((m) => ({
												value: m,
												label: m
											}))
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-2 pt-1",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: savingProviderId === p.id || !hasDraftChanges,
													onClick: () => saveProviderDraft(p),
													className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#04120C] text-xs font-semibold cursor-pointer",
													children: [savingProviderId === p.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.settings.saveProviderChangesBtn })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: discoveringId === p.id,
													onClick: () => handleDiscoverModels(p.id),
													className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-emerald-300 cursor-pointer",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${discoveringId === p.id ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.settings.discoverModelsBtn })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: testingId === p.id,
													onClick: () => handleTestProvider(p.id),
													className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-[#E5B84B]/25 text-xs text-[#E5B84B] cursor-pointer",
													children: [testingId === p.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.settings.testBtn })]
												})
											]
										}),
										p.isServerManaged ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 text-xs text-[#93B8AA]",
											children: p.serverKeyConfigured ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-emerald-400",
												children: copy.settings.serverKeyConfigured
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#E5B84B]",
												children: copy.settings.serverKeyMissing
											})
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2.5 pt-2 border-t border-emerald-500/10",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-[11px] font-semibold text-[#ECFDF5]",
													children: [
														copy.settings.keyPoolTitle,
														" (",
														p.keyPool.length,
														")"
													]
												}),
												p.keyPool.map((k) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "font-mono-tabular text-[#ECFDF5] truncate",
														children: [
															k.label,
															": ",
															k.maskedKey,
															" ·",
															" ",
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: k.status === "active" ? "text-emerald-400" : "text-red-400",
																children: k.status
															})
														]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => deleteProviderKey(p.id, k.id),
														"aria-label": "Delete key",
														className: "min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#93B8AA] hover:text-red-400 hover:bg-red-950/40 cursor-pointer shrink-0",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
													})]
												}, k.id)),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex flex-col sm:flex-row gap-2",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
															type: "text",
															value: newKeyLabel[p.id] || "",
															onChange: (e) => setNewKeyLabel((m) => ({
																...m,
																[p.id]: e.target.value
															})),
															placeholder: copy.settings.keyLabelPlaceholder,
															className: "sm:w-36 min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SecretInput, {
															wrapperClassName: "flex-1",
															value: newKeyInput[p.id] || "",
															onChange: (e) => setNewKeyInput((m) => ({
																...m,
																[p.id]: e.target.value
															})),
															placeholder: copy.settings.pasteKeyPlaceholder,
															showLabel: copy.settings.showKeyLabel,
															hideLabel: copy.settings.hideKeyLabel
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
															type: "button",
															onClick: () => addProviderKey(p.id),
															className: "min-h-[42px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer whitespace-nowrap",
															children: copy.settings.saveEncryptedKeyBtn
														})
													]
												})
											]
										}),
										(providerMsg[p.id] || p.lastError) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "p-2.5 rounded-xl bg-[#06140F] text-xs font-mono-tabular text-emerald-300",
											children: providerMsg[p.id] || `${p.lastErrorClass}: ${p.lastError}`
										})
									]
								})]
							}, p.id);
						})
					})
				]
			}),
			tab === "narration" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 md:grid-cols-2 gap-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm font-semibold text-[#ECFDF5]",
									children: copy.settings.elevenLabsTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
									href: "https://elevenlabs.io/docs/overview/intro/",
									target: "_blank",
									rel: "noreferrer",
									className: "text-xs text-emerald-400 inline-flex items-center gap-1",
									children: [
										copy.settings.docsLabel,
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "w-3 h-3" })
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-xs text-[#93B8AA] font-mono-tabular",
								children: [
									copy.settings.statusLabel,
									": ",
									narrationCredentials.elevenlabs.status,
									" ",
									narrationCredentials.elevenlabs.maskedKey && `(${narrationCredentials.elevenlabs.maskedKey})`
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SecretInput, {
								value: elKey,
								onChange: (e) => setElKey(e.target.value),
								placeholder: "ElevenLabs API Key (xi-api-key)",
								showLabel: copy.settings.showKeyLabel,
								hideLabel: copy.settings.hideKeyLabel
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: elVoice,
								onChange: (e) => setElVoice(e.target.value),
								placeholder: copy.settings.voiceIdPlaceholder,
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: elModel,
								onChange: (e) => setElModel(e.target.value),
								placeholder: "Model ID (eleven_multilingual_v2)",
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => saveNarrationCreds("elevenlabs"),
									className: "min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
									children: copy.settings.saveKeyBtn
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => testNarrationProvider("elevenlabs"),
									className: "min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer",
									children: copy.settings.testFetchVoicesBtn
								})]
							}),
							narrationVoices.elevenlabs && narrationVoices.elevenlabs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								compact: true,
								ariaLabel: "ElevenLabs voice",
								value: elVoice,
								onChange: (val) => setElVoice(val),
								options: narrationVoices.elevenlabs.map((v) => ({
									value: v.id,
									label: v.name,
									sublabel: v.id
								}))
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "text-sm font-semibold text-[#ECFDF5]",
									children: copy.settings.cartesiaTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
									href: "https://docs.cartesia.ai/",
									target: "_blank",
									rel: "noreferrer",
									className: "text-xs text-emerald-400 inline-flex items-center gap-1",
									children: [
										copy.settings.docsLabel,
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "w-3 h-3" })
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-xs text-[#93B8AA] font-mono-tabular",
								children: [
									copy.settings.statusLabel,
									": ",
									narrationCredentials.cartesia.status,
									" ",
									narrationCredentials.cartesia.maskedKey && `(${narrationCredentials.cartesia.maskedKey})`
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SecretInput, {
								value: ctKey,
								onChange: (e) => setCtKey(e.target.value),
								placeholder: "Cartesia API Key",
								showLabel: copy.settings.showKeyLabel,
								hideLabel: copy.settings.hideKeyLabel
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: ctVoice,
								onChange: (e) => setCtVoice(e.target.value),
								placeholder: copy.settings.voiceIdPlaceholder,
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: ctModel,
								onChange: (e) => setCtModel(e.target.value),
								placeholder: "Model ID (sonic-2)",
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => saveNarrationCreds("cartesia"),
									className: "min-h-[40px] px-4 rounded-xl bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
									children: copy.settings.saveKeyBtn
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => testNarrationProvider("cartesia"),
									className: "min-h-[40px] px-4 rounded-xl bg-[#102A21] text-xs text-emerald-300 cursor-pointer",
									children: copy.settings.testFetchVoicesBtn
								})]
							}),
							narrationVoices.cartesia && narrationVoices.cartesia.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								compact: true,
								ariaLabel: "Cartesia voice",
								value: ctVoice,
								onChange: (val) => setCtVoice(val),
								options: narrationVoices.cartesia.map((v) => ({
									value: v.id,
									label: v.name,
									sublabel: v.id
								}))
							})
						]
					}),
					narrationMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "md:col-span-2 rounded-xl bg-[#0B1F18] border border-emerald-500/25 p-3 text-xs text-emerald-300",
						children: narrationMsg
					})
				]
			}),
			tab === "global" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-base font-semibold text-[#ECFDF5]",
						children: copy.settings.globalTab
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LanguageSelector, {
							label: copy.settings.interfaceLanguage,
							value: settings.uiLanguage,
							align: "start",
							onChange: (nextLang) => updateGlobalSettings({ uiLanguage: nextLang })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
							label: copy.settings.bengaliFont,
							value: settings.preferredBengaliFont,
							onChange: (font) => updateGlobalSettings({ preferredBengaliFont: font }),
							options: [
								{
									value: "Noto Sans Bengali",
									label: "Noto Sans Bengali",
									sublabel: "Clean standard Bengali UI & video font"
								},
								{
									value: "Hind Siliguri",
									label: "Hind Siliguri",
									sublabel: "Modern geometric headline face"
								},
								{
									value: "Anek Bangla",
									label: "Anek Bangla",
									sublabel: "Contemporary variable display typography"
								},
								{
									value: "Tiro Bangla",
									label: "Tiro Bangla",
									sublabel: "Classical editorial serif"
								}
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex items-center gap-2.5 text-sm text-[#ECFDF5] cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: settings.autoRepairOnImportError,
							onChange: (e) => updateGlobalSettings({ autoRepairOnImportError: e.target.checked }),
							className: "accent-emerald-500"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.settings.autoRepairLabel })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#06140F] border border-[#E5B84B]/18 p-4 space-y-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[11px] font-mono-tabular text-[#E5B84B]",
								children: [
									settings.preferredBengaliFont,
									" · ",
									lang.toUpperCase()
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-base sm:text-lg font-bold text-[#ECFDF5] bm-heading",
								children: copy.home.heroTitle
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs sm:text-sm text-[#93B8AA] leading-relaxed",
								children: [copy.tagline, " — বাংলা · English · हिन्दी · اردو · नेपाली"]
							})
						]
					})
				]
			}),
			tab === "license" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-5",
				children: [hasVerifiedAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 p-1 rounded-xl bg-[#0B1F18] border border-emerald-500/15 w-fit",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setLicenseSubView("user"),
						className: `min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer ${licenseSubView === "user" ? "bg-[#102A21] text-emerald-300" : "text-[#93B8AA]"}`,
						children: copy.license.dashboardTitle
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setLicenseSubView("admin"),
						className: `min-h-[36px] px-4 rounded-lg text-xs font-medium cursor-pointer ${licenseSubView === "admin" ? "bg-[#102A21] text-[#E5B84B]" : "text-[#93B8AA]"}`,
						children: copy.owner.portalTitle
					})]
				}), hasVerifiedAdmin && licenseSubView === "admin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminLicensePanel, {
						lang,
						session: verifiedAdminSession,
						onSessionChange: (next) => {
							onAdminSessionChange?.(next);
							if (!next) setLicenseSubView("user");
						}
					})
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
											className: "text-base font-semibold text-[#ECFDF5]",
											children: [
												copy.license.dashboardTitle,
												" · ",
												licenseState.plan?.toUpperCase()
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-xs text-[#93B8AA] mt-1 font-mono-tabular",
										children: [
											copy.license.expiresLabel,
											":",
											" ",
											licenseState.expiresAt ? new Date(licenseState.expiresAt).toLocaleString() : copy.common.lifetime,
											licenseState.offlineGraceMode && ` · ${copy.license.offlineLeaseLabel}`
										]
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: async () => {
												onLicenseUpdated(await revalidateLicenseWithServer());
											},
											className: "min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#102A21] text-xs text-emerald-300 cursor-pointer",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "w-3.5 h-3.5" }),
												" ",
												copy.license.revalidateBtn
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: handleDeactivateDevice,
											className: "min-h-[36px] px-3 rounded-lg bg-red-950/60 text-xs text-red-300 cursor-pointer",
											children: copy.license.deactivateBtn
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-xl bg-[#06140F] border border-emerald-500/15 flex items-center justify-between gap-2 text-xs font-mono-tabular",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#ECFDF5]",
										children: licenseState.licenseKey
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											navigator.clipboard.writeText(licenseState.licenseKey);
											setCopiedLicKey(true);
											setTimeout(() => setCopiedLicKey(false), 1500);
										},
										className: "inline-flex items-center gap-1 text-emerald-400 cursor-pointer",
										children: [copiedLicKey ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-3.5 h-3.5" }), copiedLicKey ? copy.common.copied : copy.license.copyKeyBtn]
									})]
								}),
								licenseState.permissions && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-[#ECFDF5] mb-2",
									children: copy.license.permittedModulesTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs",
									children: Object.entries(licenseState.permissions).map(([k, allowed]) => {
										const label = copy.common.featureLabels[k] || k;
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `p-2 rounded-lg bg-[#06140F] border ${allowed ? "border-emerald-500/20 text-emerald-300" : "border-red-500/20 text-red-400"}`,
											children: [
												allowed ? "✓" : "✕",
												" ",
												label
											]
										}, k);
									})
								})] }),
								licenseState.devices && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-xs font-semibold text-[#ECFDF5]",
										children: [
											copy.license.registeredDevicesTitle,
											" (",
											licenseState.devices.length,
											"/",
											licenseState.maxDevices,
											")"
										]
									}), licenseState.devices.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-xs font-mono-tabular text-[#93B8AA] flex justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											d.deviceLabel,
											" (",
											d.deviceId === deviceId ? copy.common.thisDevice : d.deviceId,
											")"
										] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: new Date(d.lastSeenAt).toLocaleDateString() })]
									}, d.deviceId))]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pt-3 border-t border-emerald-500/10 flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: handleRequestRenewal,
										className: "min-h-[38px] px-4 rounded-xl bg-[#E5B84B] text-[#06140F] text-xs font-semibold cursor-pointer",
										children: copy.license.requestRenewalAction
									}), renewalMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs text-emerald-300",
										children: renewalMsg
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-3 text-xs text-[#93B8AA]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 font-semibold text-[#ECFDF5]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleQuestionMark, { className: "w-4 h-4 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.license.aboutTitle })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [updateState?.checkResult?.updateAvailable && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => openUpdateModal(),
											className: "px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer",
											children: [
												"v",
												updateState.checkResult.latestVersionName,
												" (",
												updateState.progress.status === "downloading" ? `${updateState.progress.percent}%` : copy.updates.downloadNow,
												")"
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: checkingUpdates,
											onClick: async () => {
												setCheckingUpdates(true);
												try {
													await checkAppUpdates({
														silent: false,
														openModalIfAvailable: true
													});
												} finally {
													setCheckingUpdates(false);
												}
											},
											className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer disabled:opacity-60",
											children: [checkingUpdates && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.license.checkUpdatesBtn })]
										})]
									})]
								}),
								checkingUpdates && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-emerald-300",
									children: copy.updates.checkingStatus
								}),
								!checkingUpdates && updateState?.lastErrorCode === "offline" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-red-300",
									children: copy.updates.errorOffline
								}),
								!checkingUpdates && updateState?.checkResult && !updateState.checkResult.updateAvailable && !updateState.lastErrorCode && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-emerald-300",
									children: [
										copy.updates.upToDate,
										" (v",
										updateState.environment.versionName,
										" · Build ",
										updateState.environment.versionCode,
										")"
									]
								}),
								!checkingUpdates && updateState?.checkResult?.updateAvailable && updateState.manifest && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#06140F] border border-emerald-500/20 p-3 flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-semibold text-[#E5B84B]",
										children: [
											copy.updates.dialogTitle,
											": v",
											updateState.manifest.versionName,
											" (",
											formatBytes(updateState.manifest.apkSizeBytes),
											")"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] text-[#93B8AA] mt-0.5 line-clamp-2",
										children: updateState.manifest.changelog
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => openUpdateModal(),
										className: "px-3 py-1.5 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold cursor-pointer",
										children: copy.common.open
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: copy.license.aboutBody })
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4 text-xs text-[#93B8AA]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 font-semibold text-[#ECFDF5]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "w-4 h-4 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.mobile.diagnosticsTitle })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono-tabular text-[11px] text-emerald-300",
										children: [
											copy.mobile.appVersionLabel,
											": ",
											androidDeviceInfo?.versionName || "19.0.0",
											androidDeviceInfo?.versionCode ? ` (${androidDeviceInfo.versionCode})` : "",
											" ",
											"· ",
											isNativeAndroid() ? "Android APK" : isPwaStandalone() ? "PWA" : "Web"
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: copy.mobile.diagnosticsDesc }),
								androidDeviceInfo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/10 font-mono-tabular text-[11px] text-emerald-200",
									children: [
										androidDeviceInfo.manufacturer,
										" ",
										androidDeviceInfo.model,
										" · Android ",
										androidDeviceInfo.release,
										" (API ",
										androidDeviceInfo.sdkInt,
										")"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#93B8AA]",
											children: copy.mobile.serverUrlLabel
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "url",
												value: serverUrlInput,
												onChange: (e) => setServerUrlInput(e.target.value),
												placeholder: "https://studio.example.com",
												className: "flex-1 min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													setCustomApiBaseUrl(serverUrlInput);
													setServerUrlSavedMsg(copy.mobile.serverUrlSaved);
													setTimeout(() => setServerUrlSavedMsg(null), 2e3);
												},
												className: "min-h-[38px] px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold cursor-pointer",
												children: copy.common.save
											})]
										}),
										serverUrlSavedMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-emerald-300",
											children: serverUrlSavedMsg
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pt-2 border-t border-emerald-500/10 space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "font-mono-tabular text-[#ECFDF5]",
											children: [
												"Logs (",
												diagEntries.length,
												")"
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													navigator.clipboard.writeText(JSON.stringify(diagEntries, null, 2));
												},
												className: "px-2.5 py-1 rounded-lg bg-[#102A21] text-emerald-300 cursor-pointer",
												children: copy.mobile.copyLogsBtn
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													clearLocalDiagnostics();
													setDiagEntries([]);
												},
												className: "px-2.5 py-1 rounded-lg bg-[#102A21] text-red-300 cursor-pointer",
												children: copy.mobile.clearLogsBtn
											})]
										})]
									}), diagEntries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "p-2.5 rounded-xl bg-[#06140F] text-[#63887A]",
										children: copy.mobile.noLogsYet
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "max-h-40 overflow-y-auto space-y-1.5 font-mono-tabular text-[11px]",
										children: diagEntries.slice(0, 20).map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "p-2 rounded-lg bg-[#06140F] border border-emerald-500/10",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#E5B84B]",
													children: [
														"[",
														entry.level,
														"] ",
														entry.category
													]
												}),
												" ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#63887A]",
													children: new Date(entry.timestamp).toLocaleTimeString()
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[#ECFDF5] break-all mt-0.5",
													children: entry.message
												})
											]
										}, entry.id))
									})]
								})
							]
						})
					]
				})]
			})
		]
	});
};
export { SettingsView };
