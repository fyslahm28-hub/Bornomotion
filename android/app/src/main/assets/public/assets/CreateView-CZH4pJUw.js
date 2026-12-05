import { $t as __toESM, At as TriangleAlert, Bt as Globe, D as fetchWithRetry, Dt as Wrench, E as extractReadableTextFromPdfBytes, Ft as Play, Gt as CircleCheck, Jt as createLucideIcon, Kt as ChevronDown, Lt as LoaderCircle, P as pickStudioFilesViaNativeSaf, Qt as require_react, Tt as t, V as require_jszip_min, Wt as CodeXml, _ as hasFeaturePermission, j as isNativeAndroid, jt as Sparkles, kt as Upload, m as SelectDropdown, wt as require_jsx_runtime } from "./index-CQIIer_c.js";
import { t as RotateCcw } from "./rotate-ccw-DIIKy0sX.js";
import { t as BUILTIN_TEMPLATES } from "./defaults-BkWs36rq.js";
import { t as ProviderSelector } from "./ProviderSelector-C65S13rr.js";
import { t as SecretInput } from "./SecretInput-DaaH-_fg.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var FileArchive = createLucideIcon("file-archive", [
	["path", {
		d: "M10 12v-1",
		key: "v7bkov"
	}],
	["path", {
		d: "M10 18v-2",
		key: "1cjy8d"
	}],
	["path", {
		d: "M10 7V6",
		key: "dljcrl"
	}],
	["path", {
		d: "M14 2v4a2 2 0 0 0 2 2h4",
		key: "tnqrlb"
	}],
	["path", {
		d: "M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01",
		key: "gkbcor"
	}],
	["circle", {
		cx: "10",
		cy: "20",
		r: "2",
		key: "1xzdoj"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var GitBranch = createLucideIcon("git-branch", [
	["line", {
		x1: "6",
		x2: "6",
		y1: "3",
		y2: "15",
		key: "17qcm7"
	}],
	["circle", {
		cx: "18",
		cy: "6",
		r: "3",
		key: "1h7g24"
	}],
	["circle", {
		cx: "6",
		cy: "18",
		r: "3",
		key: "fqmcym"
	}],
	["path", {
		d: "M18 9a9 9 0 0 1-9 9",
		key: "n2h4wq"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var SlidersHorizontal = createLucideIcon("sliders-horizontal", [
	["path", {
		d: "M10 5H3",
		key: "1qgfaw"
	}],
	["path", {
		d: "M12 19H3",
		key: "yhmn1j"
	}],
	["path", {
		d: "M14 3v4",
		key: "1sua03"
	}],
	["path", {
		d: "M16 17v4",
		key: "1q0r14"
	}],
	["path", {
		d: "M21 12h-9",
		key: "1o4lsq"
	}],
	["path", {
		d: "M21 19h-5",
		key: "1rlt1p"
	}],
	["path", {
		d: "M21 5h-7",
		key: "1oszz2"
	}],
	["path", {
		d: "M8 10v4",
		key: "tgpxqk"
	}],
	["path", {
		d: "M8 12H3",
		key: "a7s4jb"
	}]
]);
// src/components/CreateView.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jszip_min = /* @__PURE__ */ __toESM(require_jszip_min(), 1);
var import_jsx_runtime = require_jsx_runtime();
var SAMPLE_HTML_SNIPPET = `<!DOCTYPE html>
<html lang="bn">
<head>
<style>
  body { margin: 0; height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at 30% 30%, #0E3A2B, #05120D); color: #ECFDF5; font-family: 'Noto Sans Bengali', sans-serif; overflow: hidden; }
  .card { text-align: center; animation: floatIn 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  h1 { font-size: clamp(32px, 6vw, 72px); margin: 0; color: #E5B84B; }
  p { font-size: 22px; color: #A7F3D0; margin-top: 12px; }
  @keyframes floatIn { from { opacity: 0; transform: translateY(30px) scale(0.94); } to { opacity: 1; transform: translateY(0) scale(1); } }
</style>
</head>
<body>
  <div class="card">
    <h1>বর্ণমোশন স্টুডিও</h1>
    <p>কোনো প্রম্পট ছাড়াই সরাসরি কোড থেকে ভিডিও প্রিভিউ</p>
  </div>
</body>
</html>`;
var SAMPLE_REMOTION_SNIPPET = `import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';

export const VideoConfig = { id: 'QuickDemo', width: 1280, height: 720, fps: 30, durationInFrames: 150 };

export default function QuickDemo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12 } });
  const x = interpolate(frame, [0, 150], [-40, 40]);

  return (
    <AbsoluteFill style={{ background: '#06140F', color: '#ECFDF5', justifyContent: 'center', alignItems: 'center', fontFamily: "'Noto Sans Bengali', sans-serif" }}>
      <div style={{ transform: \`scale(\${pop}) translateX(\${x}px)\`, textAlign: 'center' }}>
        <div style={{ color: '#E5B84B', fontSize: 20, letterSpacing: 3 }}>REMOTION SANDBOX</div>
        <h1 style={{ fontSize: 62, margin: '12px 0' }}>স্বাধীন কোড অ্যানিমেশন</h1>
        <div style={{ color: '#34D399', fontSize: 24 }}>Frame {frame} / 150</div>
      </div>
    </AbsoluteFill>
  );
}`;
var DURATIONS = [
	"Auto",
	"15s",
	"30s",
	"45s",
	"60s",
	"90s",
	"2m",
	"3m",
	"5m",
	"10m"
];
var ASPECTS = [
	"Auto",
	"9:16",
	"16:9",
	"1:1",
	"4:5"
];
var LANGUAGES = [
	"Auto",
	"Bengali",
	"English",
	"Bengali+English",
	"Hindi",
	"Urdu",
	"Nepali"
];
var VISUAL_STYLES = [
	"Auto",
	"Cinematic",
	"Motion Graphics",
	"Documentary",
	"2D/3D Cartoon",
	"Explainer",
	"Typography Storytelling",
	"Stickman Story"
];
var THEMES = [
	"Auto",
	"Religious",
	"Tech",
	"Motivational",
	"Creative",
	"Emotional",
	"Food",
	"Education",
	"Story",
	"Health",
	"Advertisement"
];
var VOICE_MODES = [
	"Auto",
	"none",
	"elevenlabs",
	"cartesia"
];
var ASSET_MODES = [
	"Auto",
	"Vector & Kinetic",
	"Gradient & Typography",
	"Character & Scene"
];
var MUSIC_MODES = [
	"Auto",
	"ambient-pad",
	"cinematic-drone",
	"calm-strings-pad",
	"nature",
	"rain",
	"ocean",
	"deep-space",
	"soft-hum",
	"none"
];
var SUBTITLE_MODES = [
	"Auto",
	"enabled",
	"disabled"
];
var TRANSITION_MODES = [
	"Auto",
	"fade",
	"slide",
	"cut",
	"zoom"
];
var CreateView = ({ lang, initialMode, providers, skills = [], primaryProviderId, autoRepairEnabled, licenseState, onProjectCreatedAndPreview }) => {
	const canCodeImport = hasFeaturePermission(licenseState, "codeImportAutoPreview");
	const canAiStudio = hasFeaturePermission(licenseState, "aiVideoStudio");
	const copy = t(lang);
	const [mode, setMode] = (0, import_react.useState)(initialMode);
	const [importTab, setImportTab] = (0, import_react.useState)("paste");
	const [rawCode, setRawCode] = (0, import_react.useState)("");
	const [projectName, setProjectName] = (0, import_react.useState)("");
	const [uploadedFiles, setUploadedFiles] = (0, import_react.useState)([]);
	const [githubUrl, setGithubUrl] = (0, import_react.useState)("");
	const [githubBranch, setGithubBranch] = (0, import_react.useState)("");
	const [githubSubpath, setGithubSubpath] = (0, import_react.useState)("");
	const [githubToken, setGithubToken] = (0, import_react.useState)("");
	const [sourceUrl, setSourceUrl] = (0, import_react.useState)("");
	const [codeLoading, setCodeLoading] = (0, import_react.useState)(false);
	const [codeError, setCodeError] = (0, import_react.useState)(null);
	const [failedBundleInfo, setFailedBundleInfo] = (0, import_react.useState)(null);
	const fileInputRef = (0, import_react.useRef)(null);
	const [topic, setTopic] = (0, import_react.useState)("");
	const [srtNotes, setSrtNotes] = (0, import_react.useState)("");
	const [duration, setDuration] = (0, import_react.useState)("Auto");
	const [aspectRatio, setAspectRatio] = (0, import_react.useState)("Auto");
	const [visualStyle, setVisualStyle] = (0, import_react.useState)("Auto");
	const [contentLanguage, setContentLanguage] = (0, import_react.useState)("Auto");
	const [theme, setTheme] = (0, import_react.useState)("Auto");
	const [voiceMode, setVoiceMode] = (0, import_react.useState)("Auto");
	const [visualAssetsMode, setVisualAssetsMode] = (0, import_react.useState)("Auto");
	const [musicSfxMode, setMusicSfxMode] = (0, import_react.useState)("Auto");
	const [subtitlesMode, setSubtitlesMode] = (0, import_react.useState)("Auto");
	const [transitionsMode, setTransitionsMode] = (0, import_react.useState)("Auto");
	const [planFirst, setPlanFirst] = (0, import_react.useState)(true);
	const [selectedSkillId, setSelectedSkillId] = (0, import_react.useState)("auto");
	const [fallbackSkills, setFallbackSkills] = (0, import_react.useState)([]);
	const [selectedProviderId, setSelectedProviderId] = (0, import_react.useState)("auto");
	const [showManualOverrides, setShowManualOverrides] = (0, import_react.useState)(false);
	const [agentBusy, setAgentBusy] = (0, import_react.useState)(false);
	const [agentError, setAgentError] = (0, import_react.useState)(null);
	const [activePlan, setActivePlan] = (0, import_react.useState)(null);
	const availableSkills = skills.length > 0 ? skills : fallbackSkills;
	const selectedSkillObj = selectedSkillId === "auto" ? void 0 : availableSkills.find((s) => s.id === selectedSkillId);
	const manualOverrideCount = (0, import_react.useMemo)(() => {
		let count = 0;
		if (duration !== "Auto") count++;
		if (aspectRatio !== "Auto") count++;
		if (visualStyle !== "Auto") count++;
		if (contentLanguage !== "Auto") count++;
		if (theme !== "Auto") count++;
		if (selectedSkillId !== "auto") count++;
		if (selectedProviderId !== "auto") count++;
		if (voiceMode !== "Auto") count++;
		if (visualAssetsMode !== "Auto") count++;
		if (musicSfxMode !== "Auto") count++;
		if (subtitlesMode !== "Auto") count++;
		if (transitionsMode !== "Auto") count++;
		return count;
	}, [
		duration,
		aspectRatio,
		visualStyle,
		contentLanguage,
		theme,
		selectedSkillId,
		selectedProviderId,
		voiceMode,
		visualAssetsMode,
		musicSfxMode,
		subtitlesMode,
		transitionsMode
	]);
	const restoreAllAuto = () => {
		setDuration("Auto");
		setAspectRatio("Auto");
		setVisualStyle("Auto");
		setContentLanguage("Auto");
		setTheme("Auto");
		setSelectedSkillId("auto");
		setSelectedProviderId("auto");
		setVoiceMode("Auto");
		setVisualAssetsMode("Auto");
		setMusicSfxMode("Auto");
		setSubtitlesMode("Auto");
		setTransitionsMode("Auto");
	};
	const primaryProviderSummary = (0, import_react.useMemo)(() => {
		const target = providers.find((p) => p.id === primaryProviderId) || providers[0];
		return target ? `${target.name} · ${target.modelId}` : void 0;
	}, [providers, primaryProviderId]);
	(0, import_react.useEffect)(() => {
		if (skills.length > 0) return;
		let active = true;
		fetch("/api/skills").then((res) => res.ok ? res.json() : null).then((data) => {
			if (active && Array.isArray(data?.skills)) setFallbackSkills(data.skills);
		}).catch(() => {});
		return () => {
			active = false;
		};
	}, [skills.length]);
	const inferLang = (name) => {
		const l = name.toLowerCase();
		if (l.endsWith(".tsx")) return "tsx";
		if (l.endsWith(".jsx")) return "jsx";
		if (l.endsWith(".ts")) return "typescript";
		if (l.endsWith(".js") || l.endsWith(".mjs")) return "javascript";
		if (l.endsWith(".html") || l.endsWith(".htm")) return "html";
		if (l.endsWith(".css")) return "css";
		if (l.endsWith(".json")) return "json";
		if (l.endsWith(".svg")) return "svg";
		if (l.endsWith(".srt")) return "srt";
		if (l.endsWith(".md") || l.endsWith(".txt")) return "markdown";
		return "asset";
	};
	const handleNativeAndroidPick = async () => {
		setCodeError(null);
		try {
			const picked = await pickStudioFilesViaNativeSaf();
			if (picked && picked.length > 0) setUploadedFiles(picked);
		} catch (err) {
			setCodeError(err instanceof Error ? err.message : "Android file picker failed.");
		}
	};
	const handleFilesSelected = async (fileList) => {
		if (!fileList || fileList.length === 0) return;
		setCodeError(null);
		const collected = [];
		for (const file of Array.from(fileList)) if (file.name.toLowerCase().endsWith(".zip")) {
			const zip = await import_jszip_min.default.loadAsync(file);
			const entries = Object.values(zip.files).filter((z) => !z.dir);
			for (const entry of entries.slice(0, 60)) {
				if (entry.name.includes("node_modules/") || entry.name.startsWith("__MACOSX")) continue;
				if (/\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md|txt)$/i.test(entry.name)) {
					const txt = await entry.async("text");
					collected.push({
						path: entry.name,
						content: txt,
						language: inferLang(entry.name),
						sizeBytes: txt.length
					});
				} else if (/\.(png|jpe?g|webp|gif|mp3|wav|woff2?)$/i.test(entry.name)) {
					const b64 = await entry.async("base64");
					const ext = entry.name.split(".").pop()?.toLowerCase() || "octet-stream";
					const mime = ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "mp3" ? "audio/mpeg" : "application/octet-stream";
					collected.push({
						path: entry.name,
						content: `data:${mime};base64,${b64}`,
						language: "asset",
						isBinaryDataUrl: true,
						mimeType: mime
					});
				}
			}
		} else if (file.name.toLowerCase().endsWith(".pdf")) {
			const buf = new Uint8Array(await file.arrayBuffer());
			const extracted = extractReadableTextFromPdfBytes(buf);
			collected.push({
				path: `${file.name}.txt`,
				content: extracted,
				language: "markdown",
				sizeBytes: extracted.length
			});
		} else if (/\.(tsx|ts|jsx|js|mjs|html|htm|css|json|svg|srt|md|txt)$/i.test(file.name)) {
			const txt = await file.text();
			const rel = file.webkitRelativePath || file.name;
			collected.push({
				path: rel,
				content: txt,
				language: inferLang(file.name),
				sizeBytes: txt.length
			});
		} else {
			const dataUrl = await new Promise((resolve) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result || ""));
				reader.readAsDataURL(file);
			});
			collected.push({
				path: file.name,
				content: dataUrl,
				language: "asset",
				isBinaryDataUrl: true,
				mimeType: file.type
			});
		}
		setUploadedFiles(collected);
	};
	const handleRunCodeImport = async () => {
		if (!canCodeImport) {
			setCodeError(copy.common.permissionDeniedCodeImport);
			return;
		}
		setCodeLoading(true);
		setCodeError(null);
		setFailedBundleInfo(null);
		try {
			let res;
			if (importTab === "github") {
				if (!githubUrl.trim()) throw new Error(copy.create.enterGithubError);
				res = await fetchWithRetry("/api/import/github", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						repoUrl: githubUrl.trim(),
						branch: githubBranch.trim() || void 0,
						subPath: githubSubpath.trim() || void 0,
						token: githubToken.trim() || void 0
					})
				});
			} else if (importTab === "url") {
				if (!sourceUrl.trim()) throw new Error(copy.create.enterUrlError);
				res = await fetchWithRetry("/api/import/url", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ url: sourceUrl.trim() })
				});
			} else {
				const isFiles = importTab === "files" && uploadedFiles.length > 0;
				if (!isFiles && !rawCode.trim()) throw new Error(copy.create.pasteOrSelectError);
				res = await fetchWithRetry("/api/code/import-and-bundle", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						rawCode: isFiles ? void 0 : rawCode,
						files: isFiles ? uploadedFiles : void 0,
						projectName: projectName.trim() || void 0,
						sourceType: isFiles ? "zip" : "paste"
					})
				});
			}
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Import failed.");
			const bundle = data.bundle;
			const project = data.project;
			if (!bundle.ok && bundle.diagnostics.length > 0) {
				const errText = bundle.diagnostics.map((d) => `${d.file}${d.line ? `:${d.line}` : ""} — ${d.message}`).join("\n");
				if (autoRepairEnabled) {
					const repRes = await fetch("/api/agent/repair", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							projectId: project?.id,
							files: project?.files ?? uploadedFiles,
							entryFile: bundle.entryFile,
							errorLogs: errText
						})
					});
					if (repRes.ok) {
						const repData = await repRes.json();
						if (repData.bundle?.ok && repData.project) {
							onProjectCreatedAndPreview(repData.project, repData.bundle);
							return;
						}
					}
				}
				setFailedBundleInfo({
					files: project?.files ?? uploadedFiles,
					entryFile: bundle.entryFile,
					diagnostics: errText
				});
				setCodeError(errText);
				if (project) onProjectCreatedAndPreview(project, bundle);
				return;
			}
			onProjectCreatedAndPreview(project, bundle);
		} catch (err) {
			setCodeError(err instanceof Error ? err.message : "Code import failed.");
		} finally {
			setCodeLoading(false);
		}
	};
	const handleManualAiRepair = async () => {
		if (!failedBundleInfo) return;
		setCodeLoading(true);
		try {
			const repRes = await fetch("/api/agent/repair", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					files: failedBundleInfo.files,
					entryFile: failedBundleInfo.entryFile,
					errorLogs: failedBundleInfo.diagnostics
				})
			});
			const data = await repRes.json();
			if (!repRes.ok) throw new Error(data.error || "Repair failed.");
			if (data.files) {
				setUploadedFiles(data.files);
				setImportTab("files");
				setCodeError(null);
				setFailedBundleInfo(null);
			}
		} catch (err) {
			setCodeError(err instanceof Error ? err.message : "Repair failed.");
		} finally {
			setCodeLoading(false);
		}
	};
	const handleRunAgentOrchestrator = async () => {
		if (!canAiStudio) {
			setAgentError(copy.common.permissionDeniedAiStudio);
			return;
		}
		if (!topic.trim()) {
			setAgentError(copy.create.enterTopicError);
			return;
		}
		setAgentBusy(true);
		setAgentError(null);
		setActivePlan(null);
		try {
			const res = await fetch("/api/agent/plan", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					topic: topic.trim(),
					duration,
					aspectRatio,
					visualStyle,
					language: contentLanguage,
					uiLanguage: lang,
					theme,
					voiceMode,
					visualAssetsMode,
					musicSfxMode,
					subtitlesMode,
					transitionsMode,
					srtOrNotes: srtNotes.trim() || void 0,
					providerId: selectedProviderId,
					skillId: selectedSkillId
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Agent orchestration failed.");
			if (planFirst) setActivePlan({
				plan: data.plan,
				providerId: data.providerId,
				modelId: data.modelId
			});
			else await finalizePlanToProject(data.plan);
		} catch (err) {
			setAgentError(err instanceof Error ? err.message : "Agent failed.");
		} finally {
			setAgentBusy(false);
		}
	};
	const finalizePlanToProject = async (plan) => {
		setAgentBusy(true);
		try {
			const baseVisual = structuredClone(BUILTIN_TEMPLATES[0].visual);
			baseVisual.title = plan.topic.slice(0, 60);
			baseVisual.topic = plan.topic;
			baseVisual.aspectRatio = plan.aspectRatio;
			if (typeof plan.resolvedSubtitlesEnabled === "boolean") baseVisual.captionEnabled = plan.resolvedSubtitlesEnabled;
			const appliedSkill = availableSkills.find((s) => s.id === plan.skillId);
			if (appliedSkill?.styleDefaults) {
				const defaults = appliedSkill.styleDefaults;
				if (defaults.fps === 24 || defaults.fps === 30) baseVisual.fps = defaults.fps;
				if (defaults.fontFamily) baseVisual.fontFamily = defaults.fontFamily;
				if (defaults.backgroundColor) baseVisual.backgroundColor = defaults.backgroundColor;
				if (defaults.accentColor) baseVisual.accentColor = defaults.accentColor;
				if (defaults.brandBoxText) baseVisual.endCardText = defaults.brandBoxText;
			}
			const baseAudio = structuredClone(BUILTIN_TEMPLATES[0].audio);
			if (plan.resolvedMusicStyle) baseAudio.musicStyle = plan.resolvedMusicStyle;
			if (plan.resolvedNarrationProvider) baseAudio.narrationProvider = plan.resolvedNarrationProvider;
			const res = await fetch("/api/projects", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: plan.topic.slice(0, 60),
					description: plan.summary,
					projectType: "bornomotion-scenes",
					entryFile: "project.json",
					theme: plan.theme,
					language: plan.language,
					skillId: plan.skillId,
					visual: baseVisual,
					audio: baseAudio,
					scenes: plan.proposedScenes,
					files: []
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to save generated project.");
			onProjectCreatedAndPreview(data.project);
		} catch (err) {
			setAgentError(err instanceof Error ? err.message : "Failed to create project.");
		} finally {
			setAgentBusy(false);
		}
	};
	const handleAttachSrtFile = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const text = await file.text();
		setSrtNotes(text);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 sm:space-y-6 max-w-5xl mx-auto",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setMode("code"),
				className: `text-start p-4 rounded-2xl border transition-colors cursor-pointer ${mode === "code" ? "bg-[#102A21] border-emerald-400/50 text-[#ECFDF5]" : "bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:border-emerald-500/30"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 font-semibold text-sm",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CodeXml, { className: "w-4 h-4 text-emerald-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.modeCodeTitle })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1.5 text-xs text-[#93B8AA]",
					children: copy.create.modeCodeDesc
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setMode("prompt"),
				className: `text-start p-4 rounded-2xl border transition-colors cursor-pointer ${mode === "prompt" ? "bg-[#102A21] border-[#E5B84B]/50 text-[#ECFDF5]" : "bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:border-emerald-500/30"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 font-semibold text-sm",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4 text-[#E5B84B] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.modePromptTitle })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-1.5 text-xs text-[#93B8AA]",
					children: copy.create.modePromptDesc
				})]
			})]
		}), mode === "code" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#06140F] border border-emerald-500/10",
					children: [
						{
							id: "paste",
							label: copy.create.tabPaste,
							icon: CodeXml
						},
						{
							id: "files",
							label: copy.create.tabFiles,
							icon: FileArchive
						},
						{
							id: "github",
							label: copy.create.tabGithub,
							icon: GitBranch
						},
						{
							id: "url",
							label: copy.create.tabUrl,
							icon: Globe
						}
					].map((tab) => {
						const Icon = tab.icon;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								setImportTab(tab.id);
								setCodeError(null);
							},
							className: `min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${importTab === tab.id ? "bg-[#102A21] text-emerald-300 border border-emerald-500/30" : "text-[#93B8AA] hover:text-[#ECFDF5]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-3.5 h-3.5 shrink-0" }), tab.label]
						}, tab.id);
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
					className: "block text-xs text-[#93B8AA] mb-1.5",
					children: copy.create.projectNameLabel
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					type: "text",
					value: projectName,
					onChange: (e) => setProjectName(e.target.value),
					placeholder: copy.create.projectNamePlaceholder,
					className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
				})] }),
				importTab === "paste" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs text-[#93B8AA]",
							children: copy.create.pasteHelp
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setRawCode(SAMPLE_HTML_SNIPPET),
									className: "text-xs text-emerald-400 hover:underline whitespace-nowrap cursor-pointer",
									children: copy.create.sampleHtml
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#4B6E61]",
									children: "·"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setRawCode(SAMPLE_REMOTION_SNIPPET),
									className: "text-xs text-[#E5B84B] hover:underline whitespace-nowrap cursor-pointer",
									children: copy.create.sampleRemotion
								})
							]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
						value: rawCode,
						onChange: (e) => setRawCode(e.target.value),
						rows: 11,
						placeholder: copy.create.pastePlaceholder,
						className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-emerald-400 focus:outline-none p-4 text-xs font-mono-tabular text-emerald-100 placeholder:text-[#5B7E70]"
					})]
				}),
				importTab === "files" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						onClick: () => {
							if (isNativeAndroid()) handleNativeAndroidPick();
							else fileInputRef.current?.click();
						},
						className: "rounded-xl border border-dashed border-emerald-500/35 bg-[#06140F] hover:border-emerald-400 p-8 text-center cursor-pointer transition-colors",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-8 h-8 text-emerald-400 mx-auto mb-2" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm font-medium text-[#ECFDF5]",
								children: isNativeAndroid() ? copy.mobile.androidImportBtn : copy.create.uploadFilesOrZip
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-xs text-[#93B8AA]",
								children: [copy.create.uploadHint, " (.pdf, .txt)"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: fileInputRef,
								type: "file",
								multiple: true,
								accept: ".zip,.pdf,.txt,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.json,.svg,.srt,.png,.jpg,.jpeg,.webp,.mp3,.wav",
								onChange: (e) => handleFilesSelected(e.target.files),
								className: "hidden"
							})
						]
					}), uploadedFiles.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-3 max-h-44 overflow-y-auto",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-xs font-medium text-emerald-300 mb-2",
							children: [
								uploadedFiles.length,
								" ",
								copy.create.filesReady
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-1 text-xs font-mono-tabular text-[#93B8AA]",
							children: uploadedFiles.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: f.path
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: f.language })]
							}, f.path))
						})]
					})]
				}),
				importTab === "github" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.create.githubUrlLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "url",
							value: githubUrl,
							onChange: (e) => setGithubUrl(e.target.value),
							placeholder: "https://github.com/owner/repository",
							className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-xs text-[#93B8AA] mb-1",
								children: copy.create.githubBranchLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: githubBranch,
								onChange: (e) => setGithubBranch(e.target.value),
								placeholder: "main",
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5]"
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-xs text-[#93B8AA] mb-1",
								children: copy.create.githubSubpathLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: githubSubpath,
								onChange: (e) => setGithubSubpath(e.target.value),
								placeholder: "src/video",
								className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5]"
							})] })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SecretInput, {
							label: copy.create.githubTokenLabel,
							value: githubToken,
							onChange: (e) => setGithubToken(e.target.value),
							placeholder: "ghp_...",
							showLabel: copy.settings.showKeyLabel,
							hideLabel: copy.settings.hideKeyLabel
						}) })
					]
				}),
				importTab === "url" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA]",
							children: copy.create.websiteUrlLabel
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "url",
							value: sourceUrl,
							onChange: (e) => setSourceUrl(e.target.value),
							placeholder: "https://example.com/animation.html",
							className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#7FA697]",
							children: copy.create.websiteNote
						})
					]
				}),
				codeError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-red-950/40 border border-red-500/30 p-4 space-y-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 text-xs font-semibold text-red-300",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.buildErrorTitle })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
							className: "text-xs font-mono-tabular text-red-200 whitespace-pre-wrap",
							children: codeError
						}),
						failedBundleInfo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: handleManualAiRepair,
							className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-medium cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrench, { className: "w-3.5 h-3.5" }), copy.editor.repairWithAi]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: codeLoading,
					onClick: handleRunCodeImport,
					className: "w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-sm transition-colors cursor-pointer",
					children: [codeLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current" }), codeLoading ? copy.create.buildingPreview : copy.create.runInstantPreview]
				})
			]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#06140F] border border-[#E5B84B]/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-1 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4 text-[#E5B84B] shrink-0" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-xs sm:text-sm font-semibold text-[#ECFDF5]",
									children: copy.create.autoModeBanner
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${manualOverrideCount === 0 ? "bg-[#E5B84B]/20 text-[#FDE68A] border border-[#E5B84B]/40" : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"}`,
									children: manualOverrideCount === 0 ? copy.create.allAutoActive : `${manualOverrideCount} ${copy.create.manualOverridesCount}`
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#93B8AA] leading-relaxed",
							children: copy.create.autoModeDesc
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2 shrink-0",
						children: [manualOverrideCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: restoreAllAuto,
							className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-[#E5B84B]/35 text-xs font-semibold text-[#E5B84B] cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.restoreAutoBtn })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setShowManualOverrides((v) => !v),
							className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/25 text-xs font-medium text-[#ECFDF5] cursor-pointer",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SlidersHorizontal, { className: "w-3.5 h-3.5 text-emerald-400" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.customizeControlsBtn }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: `w-3.5 h-3.5 text-[#93B8AA] transition-transform ${showManualOverrides ? "rotate-180" : ""}` })
							]
						})]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
					className: "block text-sm font-medium text-[#ECFDF5] mb-2",
					children: copy.create.topicLabel
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
					value: topic,
					onChange: (e) => setTopic(e.target.value),
					rows: 4,
					placeholder: copy.create.topicPlaceholder,
					className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-[#E5B84B] focus:outline-none p-3.5 text-sm text-[#ECFDF5] placeholder:text-[#5B7E70]"
				})] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
							label: copy.create.duration,
							value: duration,
							onChange: setDuration,
							triggerBadge: duration === "Auto" ? copy.create.autoTag : copy.create.manualTag,
							triggerBadgeTone: duration === "Auto" ? "auto" : "emerald",
							options: DURATIONS.map((d) => ({
								value: d,
								label: d === "Auto" ? `${copy.create.autoTag} (Smart Pacing)` : d,
								badge: d === "Auto" ? copy.create.autoTag : void 0,
								badgeTone: d === "Auto" ? "auto" : "muted"
							}))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
							label: copy.create.aspectRatio,
							value: aspectRatio,
							onChange: setAspectRatio,
							triggerBadge: aspectRatio === "Auto" ? copy.create.autoTag : copy.create.manualTag,
							triggerBadgeTone: aspectRatio === "Auto" ? "auto" : "emerald",
							options: ASPECTS.map((ar) => ({
								value: ar,
								label: ar === "Auto" ? `${copy.create.autoTag} (Platform Fit)` : ar,
								sublabel: ar === "9:16" ? "Reels / Shorts / TikTok" : ar === "16:9" ? "YouTube / Widescreen" : ar === "1:1" ? "Square" : ar === "4:5" ? "Social Portrait" : void 0,
								badge: ar === "Auto" ? copy.create.autoTag : void 0,
								badgeTone: ar === "Auto" ? "auto" : "muted"
							}))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
							label: copy.create.language,
							value: contentLanguage,
							onChange: setContentLanguage,
							triggerBadge: contentLanguage === "Auto" ? copy.create.autoTag : copy.create.manualTag,
							triggerBadgeTone: contentLanguage === "Auto" ? "auto" : "emerald",
							options: LANGUAGES.map((l) => ({
								value: l,
								label: l === "Auto" ? copy.create.autoSmartLanguage : l,
								badge: l === "Auto" ? copy.create.autoTag : void 0,
								badgeTone: l === "Auto" ? "auto" : "muted"
							}))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
							label: copy.create.theme,
							value: theme,
							onChange: setTheme,
							triggerBadge: theme === "Auto" ? copy.create.autoTag : copy.create.manualTag,
							triggerBadgeTone: theme === "Auto" ? "auto" : "emerald",
							options: THEMES.map((th) => ({
								value: th,
								label: th === "Auto" ? `${copy.create.autoTag} (Topic Mood)` : th,
								badge: th === "Auto" ? copy.create.autoTag : void 0,
								badgeTone: th === "Auto" ? "auto" : "muted"
							}))
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderSelector, {
						label: copy.create.primaryProvider,
						value: selectedProviderId,
						providers,
						onChange: setSelectedProviderId,
						includeAutoOption: true,
						autoTitle: copy.create.autoProviderTitle,
						autoSubtitle: primaryProviderSummary,
						autoBadge: copy.create.autoTag,
						disabledLabel: copy.create.disabledTag,
						activeLabel: copy.settings.activeTag,
						configuredLabel: copy.settings.configuredTag,
						setupNeededLabel: copy.settings.setupNeededTag
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "block text-xs text-[#93B8AA] mb-1.5",
						children: copy.create.attachSrt
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "file",
						accept: ".srt,.txt,.md",
						onChange: handleAttachSrtFile,
						className: "w-full min-h-[44px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 py-2 text-xs text-[#93B8AA]"
					})] })]
				}),
				showManualOverrides && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs font-medium text-[#93B8AA]",
									children: copy.create.skillSelectorLabel
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#102A21] text-[#E5B84B]",
									children: selectedSkillId === "auto" ? copy.create.autoTag : copy.create.manualTag
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setSelectedSkillId("auto"),
									className: `min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${selectedSkillId === "auto" ? "bg-[#E5B84B] border-[#E5B84B] text-[#06140F] font-semibold" : "bg-[#0B1F18] border-emerald-500/20 text-[#93B8AA] hover:border-[#E5B84B]/40 hover:text-[#ECFDF5]"}`,
									children: copy.create.skillAutoLabel
								}), availableSkills.map((sk) => {
									const active = selectedSkillId === sk.id;
									return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setSelectedSkillId(sk.id),
										className: `min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${active ? "bg-[#102A21] border-[#E5B84B] text-[#ECFDF5] font-semibold" : "bg-[#0B1F18] border-emerald-500/20 text-[#93B8AA] hover:border-emerald-400/40 hover:text-[#ECFDF5]"}`,
										children: lang === "bn" ? sk.nameBn : sk.nameEn
									}, sk.id);
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-[#93B8AA] leading-relaxed",
								children: selectedSkillObj ? selectedSkillObj.descriptionBn : copy.create.skillAutoHint
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-emerald-500/15",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.visualStyleLabel,
								value: visualStyle,
								onChange: setVisualStyle,
								triggerBadge: visualStyle === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: visualStyle === "Auto" ? "auto" : "emerald",
								options: VISUAL_STYLES.map((vs) => ({
									value: vs,
									label: vs === "Auto" ? `${copy.create.autoTag} (Style Match)` : vs,
									badge: vs === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: vs === "Auto" ? "auto" : "muted"
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.voiceNarrationLabel,
								value: voiceMode,
								onChange: setVoiceMode,
								triggerBadge: voiceMode === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: voiceMode === "Auto" ? "auto" : "emerald",
								options: VOICE_MODES.map((vm) => ({
									value: vm,
									label: vm === "Auto" ? `${copy.create.autoTag} (Available Service)` : vm === "none" ? copy.editor.manualNone : vm === "elevenlabs" ? "ElevenLabs" : "Cartesia",
									badge: vm === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: vm === "Auto" ? "auto" : "muted"
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.visualAssetsLabel,
								value: visualAssetsMode,
								onChange: setVisualAssetsMode,
								triggerBadge: visualAssetsMode === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: visualAssetsMode === "Auto" ? "auto" : "emerald",
								options: ASSET_MODES.map((am) => ({
									value: am,
									label: am === "Auto" ? `${copy.create.autoTag} (Smart Mix)` : am,
									badge: am === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: am === "Auto" ? "auto" : "muted"
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.musicSfxLabel,
								value: musicSfxMode,
								onChange: setMusicSfxMode,
								triggerBadge: musicSfxMode === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: musicSfxMode === "Auto" ? "auto" : "emerald",
								options: MUSIC_MODES.map((mm) => ({
									value: mm,
									label: mm === "Auto" ? `${copy.create.autoTag} (Mood Ambience)` : mm,
									badge: mm === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: mm === "Auto" ? "auto" : "muted"
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.subtitlesLabel,
								value: subtitlesMode,
								onChange: setSubtitlesMode,
								triggerBadge: subtitlesMode === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: subtitlesMode === "Auto" ? "auto" : "emerald",
								options: SUBTITLE_MODES.map((sm) => ({
									value: sm,
									label: sm === "Auto" ? `${copy.create.autoTag} (Synced Captions)` : sm === "enabled" ? copy.settings.enabledLabel : copy.create.disabledTag,
									badge: sm === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: sm === "Auto" ? "auto" : "muted"
								}))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SelectDropdown, {
								label: copy.create.transitionsLabel,
								value: transitionsMode,
								onChange: setTransitionsMode,
								triggerBadge: transitionsMode === "Auto" ? copy.create.autoTag : copy.create.manualTag,
								triggerBadgeTone: transitionsMode === "Auto" ? "auto" : "emerald",
								options: TRANSITION_MODES.map((tm) => ({
									value: tm,
									label: tm === "Auto" ? `${copy.create.autoTag} (Pacing Match)` : tm,
									badge: tm === "Auto" ? copy.create.autoTag : void 0,
									badgeTone: tm === "Auto" ? "auto" : "muted"
								}))
							})
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					className: "flex items-center gap-2.5 text-sm text-[#ECFDF5] cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "checkbox",
						checked: planFirst,
						onChange: (e) => setPlanFirst(e.target.checked),
						className: "w-4 h-4 accent-emerald-500"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.create.planFirst })]
				}),
				agentError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-xl bg-red-950/40 border border-red-500/30 p-3 text-xs text-red-200",
					children: agentError
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: agentBusy,
					onClick: handleRunAgentOrchestrator,
					className: "w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm transition-colors cursor-pointer",
					children: [agentBusy ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4" }), agentBusy ? copy.create.orchestratorRunning : planFirst ? copy.create.generatePlan : copy.create.directGenerate]
				}),
				activePlan && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-4 rounded-xl bg-[#06140F] border border-emerald-500/25 p-4 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-start justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-sm font-semibold text-[#ECFDF5]",
								children: copy.create.planTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs text-[#93B8AA] mt-0.5 font-mono-tabular",
								children: [
									activePlan.providerId,
									" · ",
									activePlan.modelId,
									" · ",
									activePlan.plan.proposedScenes.length,
									" scenes · ",
									activePlan.plan.estimatedDurationSec,
									"s · ",
									activePlan.plan.aspectRatio
								]
							})] }), activePlan.plan.skillId && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center px-2.5 py-1 rounded-lg bg-[#102A21] border border-[#E5B84B]/35 text-xs font-medium text-[#E5B84B]",
								children: [
									copy.create.skillUsedLabel,
									": ",
									activePlan.plan.skillName || activePlan.plan.skillId
								]
							})]
						}),
						activePlan.plan.skillReason && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-lg bg-[#0B1F18] border border-emerald-500/15 px-3 py-2 text-xs text-emerald-100",
							children: activePlan.plan.skillReason
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-emerald-100",
							children: activePlan.plan.summary
						}),
						activePlan.plan.autoDecisions && activePlan.plan.autoDecisions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-semibold text-[#E5B84B]",
								children: copy.create.autoDecisionsTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2",
								children: activePlan.plan.autoDecisions.map((dec) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-semibold text-[#ECFDF5] uppercase text-[11px]",
												children: dec.key
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${dec.mode === "auto" ? "bg-[#E5B84B]/20 text-[#FDE68A]" : "bg-emerald-500/20 text-emerald-300"}`,
												children: dec.mode === "auto" ? copy.create.autoTag : copy.create.manualTag
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-emerald-300 font-medium truncate",
											children: dec.resolvedValue
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] text-[#93B8AA] leading-snug",
											children: dec.reason
										})
									]
								}, dec.key))
							})]
						}),
						activePlan.plan.characterBible && activePlan.plan.characterBible.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-semibold text-[#E5B84B]",
								children: copy.create.characterBibleTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
								children: activePlan.plan.characterBible.map((ch, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-semibold text-[#ECFDF5]",
											children: [
												ch.name,
												" ",
												ch.role ? `(${ch.role})` : ""
											]
										}),
										ch.silhouette && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#93B8AA]",
											children: ch.silhouette
										}),
										ch.garmentAndPalette && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#A7F3D0]",
											children: ch.garmentAndPalette
										}),
										ch.signatureExpressions && ch.signatureExpressions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] text-[#7FA697]",
											children: ch.signatureExpressions.join(" · ")
										})
									]
								}, `${ch.name}-${idx}`))
							})]
						}),
						activePlan.plan.beats && activePlan.plan.beats.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-semibold text-[#E5B84B]",
								children: copy.create.beatsTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
								children: activePlan.plan.beats.map((bt, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-semibold text-[#ECFDF5]",
												children: bt.title
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "font-mono-tabular text-emerald-400",
												children: [bt.durationSec, "s"]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-emerald-200",
											children: bt.kineticText
										}),
										bt.highlightKeyword && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11px] text-[#E5B84B]",
											children: ["Keyword: ", bt.highlightKeyword]
										}),
										bt.visualConcept && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] text-[#93B8AA]",
											children: bt.visualConcept
										})
									]
								}, `${bt.id || idx}`))
							})]
						}),
						activePlan.plan.posePlan && activePlan.plan.posePlan.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-semibold text-[#E5B84B]",
								children: copy.create.posePlanTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-2",
								children: activePlan.plan.posePlan.map((pp, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/15 text-xs space-y-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-semibold text-[#ECFDF5]",
										children: [
											pp.sceneId,
											" — ",
											pp.setName
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "flex flex-wrap gap-2 text-[11px] text-[#93B8AA]",
										children: pp.characters.map((c, cIdx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											c.name,
											": ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-emerald-300",
												children: c.pose
											}),
											" (",
											c.movement,
											")"
										] }, `${c.name}-${cIdx}`))
									})]
								}, `${pp.sceneId || idx}`))
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
							children: activePlan.plan.steps.map((st) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-2.5 rounded-lg bg-[#0B1F18] border border-emerald-500/10 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-semibold text-[#E5B84B]",
									children: [
										st.agent,
										" · ",
										st.title
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[#93B8AA] mt-0.5",
									children: st.description
								})]
							}, st.id))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2",
							children: activePlan.plan.proposedScenes.map((sc, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-lg bg-[#0B1F18] border border-emerald-500/10 text-xs flex justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1 min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-semibold text-[#ECFDF5]",
											children: [
												i + 1,
												". ",
												sc.title
											]
										}),
										sc.onScreenText && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-emerald-200 font-medium",
											children: sc.onScreenText
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#93B8AA]",
											children: sc.narration
										}),
										(sc.highlightedKeyword || sc.pose) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap gap-2 text-[11px] text-[#E5B84B]",
											children: [sc.highlightedKeyword && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["#", sc.highlightedKeyword] }), sc.pose && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Pose: ", sc.pose] })]
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono-tabular text-emerald-400 shrink-0",
									children: [
										sc.durationSec,
										"s · ",
										sc.camera
									]
								})]
							}, sc.id))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "pt-2 border-t border-emerald-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm font-medium text-[#ECFDF5]",
								children: copy.create.confirmProjectQuestion
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: agentBusy,
									onClick: () => setActivePlan(null),
									className: "min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F18] hover:bg-[#102A21] border border-emerald-500/25 text-[#93B8AA] hover:text-[#ECFDF5] font-medium text-xs transition-colors cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-3.5 h-3.5" }), copy.create.replanBtn]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: agentBusy,
									onClick: () => finalizePlanToProject(activePlan.plan),
									className: "min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#04120C] font-semibold text-xs transition-colors cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "w-4 h-4" }), copy.create.confirmCreateBtn]
								})]
							})]
						})
					]
				})
			]
		})]
	});
};
export { CreateView };
