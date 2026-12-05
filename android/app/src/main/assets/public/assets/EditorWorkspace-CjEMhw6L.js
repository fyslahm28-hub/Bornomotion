import { At as Upload, Et as t, Gt as CodeXml, Ht as Film, I as setKeepScreenOn, It as Play, Jt as createLucideIcon, L as shareExportedFile, Mt as Sparkles, N as resolveApiUrl, Ot as Wrench, P as saveExportedFileToDevice, R as uploadBlobInChunks, Rt as LoaderCircle, T as fetchWithRetry, Ut as Download, Wt as Copy, Xt as __toESM, Yt as require_react, h as hasFeaturePermission, j as logClientDiagnostic, jt as TriangleAlert, k as isNativeAndroid, qt as Check, wt as require_jsx_runtime } from "./index-Cwhd7ZDh.js";
import { t as Captions } from "./captions-BmNDVKXs.js";
import { n as History, t as Plus } from "./plus-C68evrP3.js";
import { t as Pause } from "./pause-D4MvWJLO.js";
import { t as RefreshCw } from "./refresh-cw-CG78Td4L.js";
import { t as RotateCcw } from "./rotate-ccw-B64J14FW.js";
import { t as Trash2 } from "./trash-2-CN1DRUqZ.js";
import { a as generateSrtFromScenes, i as AmbientAudioController, n as exportScenesVideoFile, o as getAspectDimensions, r as renderSceneFrameToCanvas, t as exportProjectBundleZip } from "./videoExporter-Cl-_Qr6t.js";
import { t as BUILTIN_TEMPLATES } from "./defaults-BkWs36rq.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ArrowLeft = createLucideIcon("arrow-left", [["path", {
	d: "m12 19-7-7 7-7",
	key: "1l729n"
}], ["path", {
	d: "M19 12H5",
	key: "x3x0zl"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Bot = createLucideIcon("bot", [
	["path", {
		d: "M12 8V4H8",
		key: "hb8ula"
	}],
	["rect", {
		width: "16",
		height: "12",
		x: "4",
		y: "8",
		rx: "2",
		key: "enze0r"
	}],
	["path", {
		d: "M2 14h2",
		key: "vft8re"
	}],
	["path", {
		d: "M20 14h2",
		key: "4cs60a"
	}],
	["path", {
		d: "M15 13v2",
		key: "1xurst"
	}],
	["path", {
		d: "M9 13v2",
		key: "rq6x2g"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var FileCode2 = createLucideIcon("file-code-2", [
	["path", {
		d: "M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4",
		key: "1pf5j1"
	}],
	["path", {
		d: "M14 2v4a2 2 0 0 0 2 2h4",
		key: "tnqrlb"
	}],
	["path", {
		d: "m5 12-3 3 3 3",
		key: "oke12k"
	}],
	["path", {
		d: "m9 18 3-3-3-3",
		key: "112psh"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Layers = createLucideIcon("layers", [
	["path", {
		d: "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z",
		key: "zw3jo"
	}],
	["path", {
		d: "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12",
		key: "1wduqc"
	}],
	["path", {
		d: "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17",
		key: "kqbvx6"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Maximize2 = createLucideIcon("maximize-2", [
	["path", {
		d: "M15 3h6v6",
		key: "1q9fwt"
	}],
	["path", {
		d: "m21 3-7 7",
		key: "1l2asr"
	}],
	["path", {
		d: "m3 21 7-7",
		key: "tjx5ai"
	}],
	["path", {
		d: "M9 21H3v-6",
		key: "wtvkvv"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Music = createLucideIcon("music", [
	["path", {
		d: "M9 18V5l12-2v13",
		key: "1jmyc2"
	}],
	["circle", {
		cx: "6",
		cy: "18",
		r: "3",
		key: "fqmcym"
	}],
	["circle", {
		cx: "18",
		cy: "16",
		r: "3",
		key: "1hluhg"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Palette = createLucideIcon("palette", [
	["path", {
		d: "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z",
		key: "e79jfc"
	}],
	["circle", {
		cx: "13.5",
		cy: "6.5",
		r: ".5",
		fill: "currentColor",
		key: "1okk4w"
	}],
	["circle", {
		cx: "17.5",
		cy: "10.5",
		r: ".5",
		fill: "currentColor",
		key: "f64h9f"
	}],
	["circle", {
		cx: "6.5",
		cy: "12.5",
		r: ".5",
		fill: "currentColor",
		key: "qy21gx"
	}],
	["circle", {
		cx: "8.5",
		cy: "7.5",
		r: ".5",
		fill: "currentColor",
		key: "fotxhn"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Save = createLucideIcon("save", [
	["path", {
		d: "M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
		key: "1c8476"
	}],
	["path", {
		d: "M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7",
		key: "1ydtos"
	}],
	["path", {
		d: "M7 3v4a1 1 0 0 0 1 1h7",
		key: "t51u73"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Share2 = createLucideIcon("share-2", [
	["circle", {
		cx: "18",
		cy: "5",
		r: "3",
		key: "gq8acd"
	}],
	["circle", {
		cx: "6",
		cy: "12",
		r: "3",
		key: "w7nqdw"
	}],
	["circle", {
		cx: "18",
		cy: "19",
		r: "3",
		key: "1xt0gg"
	}],
	["line", {
		x1: "8.59",
		x2: "15.42",
		y1: "13.51",
		y2: "17.49",
		key: "47mynk"
	}],
	["line", {
		x1: "15.41",
		x2: "8.59",
		y1: "6.51",
		y2: "10.49",
		key: "1n3mei"
	}]
]);
// src/components/EditorWorkspace.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var MUSIC_STYLES = [
	"none",
	"nature",
	"ambient-pad",
	"cinematic-drone",
	"rain",
	"night-crickets",
	"ocean",
	"forest",
	"soft-hum",
	"deep-space",
	"calm-strings-pad"
];
var CAMERA_MOTIONS = [
	"static",
	"zoom-in",
	"zoom-out",
	"pan-left",
	"pan-right",
	"drift-up",
	"kinetic-pulse"
];
var EditorWorkspace = ({ lang, project: initialProject, initialBundle, initialTab = "preview", providers, narrationCredentials, licenseState, onBack, onProjectSaved }) => {
	const canAiAgents = hasFeaturePermission(licenseState, "aiAgents");
	const canHighResExport = hasFeaturePermission(licenseState, "exportQuality");
	const canVoiceover = hasFeaturePermission(licenseState, "voiceoverStudio");
	const copy = t(lang);
	const [project, setProject] = (0, import_react.useState)(initialProject);
	const [activeTab, setActiveTab] = (0, import_react.useState)(initialTab);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [saveNotice, setSaveNotice] = (0, import_react.useState)(null);
	const [copiedId, setCopiedId] = (0, import_react.useState)(false);
	const [showCheckpoints, setShowCheckpoints] = (0, import_react.useState)(false);
	const [playing, setPlaying] = (0, import_react.useState)(true);
	const [currentTime, setCurrentTime] = (0, import_react.useState)(0);
	const [sandboxBundle, setSandboxBundle] = (0, import_react.useState)(initialBundle || null);
	const [sandboxError, setSandboxError] = (0, import_react.useState)(null);
	const [zoomScale, setZoomScale] = (0, import_react.useState)("fit");
	const previewContainerRef = (0, import_react.useRef)(null);
	const canvasRef = (0, import_react.useRef)(null);
	const iframeRef = (0, import_react.useRef)(null);
	const logoImgRef = (0, import_react.useRef)(null);
	const audioControllerRef = (0, import_react.useRef)(null);
	const voiceAudioRef = (0, import_react.useRef)(null);
	const [exportQuality, setExportQuality] = (0, import_react.useState)(canHighResExport ? "1080p" : "720p");
	const [exporting, setExporting] = (0, import_react.useState)(false);
	const [exportProgress, setExportProgress] = (0, import_react.useState)(0);
	const [exportStage, setExportStage] = (0, import_react.useState)(null);
	const [exportResult, setExportResult] = (0, import_react.useState)(null);
	const [copiedSrt, setCopiedSrt] = (0, import_react.useState)(false);
	const [agentPrompt, setAgentPrompt] = (0, import_react.useState)("");
	const [agentProviderId, setAgentProviderId] = (0, import_react.useState)(providers.find((p) => p.enabled)?.id || "gemini-server");
	const [agentBusy, setAgentBusy] = (0, import_react.useState)(false);
	const [agentLogs, setAgentLogs] = (0, import_react.useState)([]);
	const [selectedFilePath, setSelectedFilePath] = (0, import_react.useState)(initialProject.entryFile || initialProject.files[0]?.path || "");
	const [bundling, setBundling] = (0, import_react.useState)(false);
	const [newFileName, setNewFileName] = (0, import_react.useState)("");
	const [ttsBusy, setTtsBusy] = (0, import_react.useState)(false);
	const [audioMsg, setAudioMsg] = (0, import_react.useState)(null);
	const [jsonText, setJsonText] = (0, import_react.useState)(() => JSON.stringify(initialProject, null, 2));
	const [jsonStatus, setJsonStatus] = (0, import_react.useState)({
		ok: true,
		msg: copy.editor.validJson
	});
	const isCodeRuntime = project.projectType !== "bornomotion-scenes";
	const totalDurationSec = (0, import_react.useMemo)(() => {
		if (isCodeRuntime) return sandboxBundle?.durationSec ?? 8;
		const scenesDur = project.scenes.reduce((a, s) => a + Math.max(1, s.durationSec), 0);
		const endDur = project.visual.endCardEnabled ? project.visual.endCardDurationSec || 2 : 0;
		return Math.max(2, scenesDur + endDur);
	}, [
		isCodeRuntime,
		project.scenes,
		project.visual,
		sandboxBundle
	]);
	(0, import_react.useEffect)(() => {
		if (!project.visual.logoDataUrl) {
			logoImgRef.current = null;
			return;
		}
		const img = new Image();
		img.onload = () => {
			logoImgRef.current = img;
		};
		img.src = project.visual.logoDataUrl;
	}, [project.visual.logoDataUrl]);
	(0, import_react.useEffect)(() => {
		if (isCodeRuntime && !sandboxBundle && project.files.length > 0) rebuildSandbox(project.files);
	}, [project.id]);
	(0, import_react.useEffect)(() => {
		const onMsg = (ev) => {
			if (!ev.data || ev.data.source !== "bornomotion-sandbox") return;
			if (ev.data.type === "tick" && typeof ev.data.timeSec === "number") setCurrentTime(ev.data.timeSec);
			else if (ev.data.type === "error") setSandboxError(`${ev.data.message}${ev.data.line ? ` (Line ${ev.data.line})` : ""}`);
		};
		window.addEventListener("message", onMsg);
		return () => window.removeEventListener("message", onMsg);
	}, []);
	(0, import_react.useEffect)(() => {
		if (isCodeRuntime || activeTab !== "preview") return;
		let raf = 0;
		let last = performance.now();
		const drawLoop = (now) => {
			const dt = (now - last) / 1e3;
			last = now;
			setCurrentTime((prev) => {
				const next = playing ? (prev + dt) % totalDurationSec : prev;
				const canvas = canvasRef.current;
				if (canvas) {
					const ctx = canvas.getContext("2d");
					if (ctx) renderSceneFrameToCanvas(ctx, project, next, canvas.width, canvas.height, logoImgRef.current);
				}
				return next;
			});
			raf = requestAnimationFrame(drawLoop);
		};
		raf = requestAnimationFrame(drawLoop);
		return () => cancelAnimationFrame(raf);
	}, [
		isCodeRuntime,
		activeTab,
		playing,
		project,
		totalDurationSec
	]);
	(0, import_react.useEffect)(() => {
		return () => {
			audioControllerRef.current?.stop();
		};
	}, []);
	const syncPlayStateToAudioAndSandbox = (shouldPlay) => {
		setPlaying(shouldPlay);
		if (isCodeRuntime) iframeRef.current?.contentWindow?.postMessage({
			source: "bornomotion-host",
			type: shouldPlay ? "play" : "pause"
		}, "*");
		if (shouldPlay) {
			if (project.audio.musicStyle !== "none") {
				if (!audioControllerRef.current) audioControllerRef.current = new AmbientAudioController();
				audioControllerRef.current.start(project.audio.musicStyle, project.audio.musicVolume);
			}
			if (voiceAudioRef.current && project.audio.voiceoverDataUrl) voiceAudioRef.current.play().catch(() => {});
		} else {
			audioControllerRef.current?.stop();
			voiceAudioRef.current?.pause();
		}
	};
	const handleRestart = () => {
		setCurrentTime(0);
		if (isCodeRuntime) iframeRef.current?.contentWindow?.postMessage({
			source: "bornomotion-host",
			type: "restart"
		}, "*");
		if (voiceAudioRef.current) voiceAudioRef.current.currentTime = 0;
		syncPlayStateToAudioAndSandbox(true);
	};
	const handleSeek = (sec) => {
		setCurrentTime(sec);
		if (isCodeRuntime) iframeRef.current?.contentWindow?.postMessage({
			source: "bornomotion-host",
			type: "seek",
			timeSec: sec
		}, "*");
		else if (canvasRef.current) {
			const ctx = canvasRef.current.getContext("2d");
			if (ctx) renderSceneFrameToCanvas(ctx, project, sec, canvasRef.current.width, canvasRef.current.height, logoImgRef.current);
		}
		if (voiceAudioRef.current) voiceAudioRef.current.currentTime = sec;
	};
	const rebuildSandbox = async (filesToBundle) => {
		setBundling(true);
		setSandboxError(null);
		try {
			const dims = getAspectDimensions(project.visual.aspectRatio, "720p");
			const res = await fetch("/api/code/bundle", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					files: filesToBundle,
					width: dims.width,
					height: dims.height,
					fps: project.visual.fps
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Bundle failed.");
			const bundle = data.bundle;
			setSandboxBundle(bundle);
			if (!bundle.ok && bundle.diagnostics.length > 0) setSandboxError(bundle.diagnostics.map((d) => `${d.file}:${d.line ?? "?"} — ${d.message}`).join("\n"));
		} catch (err) {
			setSandboxError(err instanceof Error ? err.message : "Build error");
		} finally {
			setBundling(false);
		}
	};
	const persistProject = async (nextProj, notice = copy.editor.savedNotice) => {
		setSaving(true);
		try {
			const res = await fetch(`/api/projects/${nextProj.id}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(nextProj)
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Save failed.");
			setProject(data.project);
			setJsonText(JSON.stringify(data.project, null, 2));
			onProjectSaved(data.project);
			setSaveNotice(notice);
			setTimeout(() => setSaveNotice(null), 1800);
		} finally {
			setSaving(false);
		}
	};
	const handleCreateCheckpoint = async () => {
		const label = `Snapshot ${(/* @__PURE__ */ new Date()).toLocaleTimeString()}`;
		const res = await fetch(`/api/projects/${project.id}/checkpoint`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				label,
				author: "user",
				summary: `Manual checkpoint (${project.scenes.length} scenes, ${project.files.length} files)`
			})
		});
		const data = await res.json();
		if (res.ok && data.project) {
			setProject(data.project);
			onProjectSaved(data.project);
			setSaveNotice(copy.editor.checkpointCreated);
			setTimeout(() => setSaveNotice(null), 1800);
		}
	};
	const handleRestoreCheckpoint = async (checkpointId) => {
		const res = await fetch(`/api/projects/${project.id}/restore/${checkpointId}`, { method: "POST" });
		const data = await res.json();
		if (res.ok && data.project) {
			setProject(data.project);
			onProjectSaved(data.project);
			setJsonText(JSON.stringify(data.project, null, 2));
			if (data.project.projectType !== "bornomotion-scenes") await rebuildSandbox(data.project.files);
			setShowCheckpoints(false);
			setSaveNotice(copy.editor.restoredSnapshot);
			setTimeout(() => setSaveNotice(null), 2e3);
		}
	};
	const handleAgentEdit = async () => {
		if (!canAiAgents) {
			setAgentLogs((prev) => [{
				id: `log-perm-${Date.now()}`,
				timestamp: (/* @__PURE__ */ new Date()).toISOString(),
				agent: "orchestrator",
				providerId: agentProviderId,
				modelId: "",
				status: "failed",
				message: copy.common.permissionDeniedAiAgents
			}, ...prev]);
			return;
		}
		if (!agentPrompt.trim()) return;
		setAgentBusy(true);
		const logId = `log-${Date.now()}`;
		setAgentLogs((prev) => [{
			id: logId,
			timestamp: (/* @__PURE__ */ new Date()).toISOString(),
			agent: "orchestrator",
			tool: "inspect_project",
			providerId: agentProviderId,
			modelId: providers.find((p) => p.id === agentProviderId)?.modelId || "",
			status: "running",
			message: agentPrompt.trim()
		}, ...prev]);
		try {
			const res = await fetch("/api/agent/edit", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					projectId: project.id,
					instruction: agentPrompt.trim(),
					providerId: agentProviderId
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Agent edit failed.");
			const updated = data.project;
			setProject(updated);
			setJsonText(JSON.stringify(updated, null, 2));
			onProjectSaved(updated);
			if (updated.projectType !== "bornomotion-scenes") await rebuildSandbox(updated.files);
			setAgentPrompt("");
			setAgentLogs((prev) => [{
				id: `${logId}-done`,
				timestamp: (/* @__PURE__ */ new Date()).toISOString(),
				agent: updated.projectType === "bornomotion-scenes" ? "design" : "coding",
				tool: "patch_file",
				providerId: data.providerId,
				modelId: data.modelId,
				status: "completed",
				message: data.explanation,
				diffPreview: data.diffSummary
			}, ...prev]);
		} catch (err) {
			setAgentLogs((prev) => [{
				id: `${logId}-err`,
				timestamp: (/* @__PURE__ */ new Date()).toISOString(),
				agent: "debugging",
				providerId: agentProviderId,
				modelId: "",
				status: "failed",
				message: err instanceof Error ? err.message : "Agent error"
			}, ...prev]);
		} finally {
			setAgentBusy(false);
		}
	};
	const handleAiRepairSandbox = async () => {
		if (!sandboxError) return;
		setBundling(true);
		try {
			const res = await fetch("/api/agent/repair", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					projectId: project.id,
					files: project.files,
					entryFile: project.entryFile,
					errorLogs: sandboxError
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Auto-repair failed.");
			if (data.project) {
				setProject(data.project);
				onProjectSaved(data.project);
			}
			if (data.bundle) {
				setSandboxBundle(data.bundle);
				setSandboxError(null);
			}
		} catch (err) {
			setSandboxError(err instanceof Error ? err.message : "Repair failed.");
		} finally {
			setBundling(false);
		}
	};
	const handleExportVideo = async () => {
		setExporting(true);
		setExportProgress(0);
		setExportStage(copy.editor.renderingPct);
		setExportResult(null);
		await setKeepScreenOn(true);
		try {
			if (!isCodeRuntime) {
				const res = await exportScenesVideoFile(project, exportQuality, (p) => setExportProgress(Math.round(p * .45)));
				let finalBlob = res.blob;
				let finalFileName = res.fileName;
				let finalMime = res.report.mimeType;
				let finalSize = res.report.fileSizeBytes;
				try {
					setExportStage(copy.mobile.mp4EncodingStage);
					const uploadId = await uploadBlobInChunks({
						blob: res.blob,
						fileName: res.fileName,
						mimeType: res.report.mimeType,
						onProgress: (upPct) => setExportProgress(45 + Math.round(upPct * .45))
					});
					const startRes = await fetchWithRetry(resolveApiUrl("/api/render/mp4"), {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							projectId: project.id,
							title: `${project.name}_${exportQuality}`,
							uploadId,
							audioBase64: project.audio.voiceoverDataUrl || void 0,
							srtText: project.scenes.length > 0 ? generateSrtFromScenes(project.scenes) : void 0,
							width: res.report.width,
							height: res.report.height,
							fps: res.report.fps,
							durationSec: res.report.durationSec
						})
					});
					if (startRes.ok) {
						const jobId = (await startRes.json()).job?.jobId;
						if (jobId) for (let poll = 0; poll < 90; poll++) {
							await new Promise((r) => setTimeout(r, 700));
							const pollRes = await fetch(resolveApiUrl(`/api/render/${encodeURIComponent(jobId)}`));
							if (!pollRes.ok) break;
							const job = (await pollRes.json()).job;
							if (typeof job?.progress === "number") setExportProgress(Math.max(65, Math.min(98, 65 + Math.round(job.progress * .33))));
							if (job?.status === "completed" && job.downloadUrl) {
								const mp4Res = await fetchWithRetry(resolveApiUrl(job.downloadUrl));
								if (mp4Res.ok) {
									const mp4Blob = await mp4Res.blob();
									if (mp4Blob.size > 1024) {
										finalBlob = mp4Blob;
										finalFileName = job.outputFileName || `${res.fileName.replace(/\.webm$/i, "")}.mp4`;
										finalMime = "video/mp4";
										finalSize = mp4Blob.size;
									}
								}
								break;
							}
							if (job?.status === "failed") throw new Error(job.error || "Server FFmpeg transcode failed.");
						}
					}
				} catch (mp4Err) {
					logClientDiagnostic("warn", "export.mp4_fallback", mp4Err instanceof Error ? mp4Err.message : "MP4 server fallback to WebM");
				}
				setExportProgress(100);
				const url = URL.createObjectURL(finalBlob);
				let savedPath;
				if (isNativeAndroid()) savedPath = (await saveExportedFileToDevice({
					blob: finalBlob,
					fileName: finalFileName,
					mimeType: finalMime
				})).displayPath;
				setExportResult({
					url,
					fileName: finalFileName,
					blob: finalBlob,
					savedPath,
					report: {
						...res.report,
						fileSizeBytes: finalSize,
						mimeType: finalMime
					}
				});
			} else {
				const zipBlob = await exportProjectBundleZip(project);
				const fileName = `${project.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_code_bundle.zip`;
				const url = URL.createObjectURL(zipBlob);
				setExportProgress(100);
				let savedPath;
				if (isNativeAndroid()) savedPath = (await saveExportedFileToDevice({
					blob: zipBlob,
					fileName,
					mimeType: "application/zip"
				})).displayPath;
				setExportResult({
					url,
					fileName,
					blob: zipBlob,
					savedPath,
					report: {
						durationSec: totalDurationSec,
						width: sandboxBundle?.width ?? 1280,
						height: sandboxBundle?.height ?? 720,
						fps: project.visual.fps,
						fileSizeBytes: zipBlob.size,
						mimeType: "application/zip",
						verifiedPlayable: true
					}
				});
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Export failed.";
			logClientDiagnostic("error", "export.video", msg);
			setSandboxError(msg);
		} finally {
			setExportStage(null);
			await setKeepScreenOn(false);
			setExporting(false);
		}
	};
	const handleGenerateNarration = async () => {
		if (!canVoiceover) {
			setAudioMsg(copy.common.permissionDeniedVoiceover);
			return;
		}
		if (project.audio.narrationProvider === "none") {
			setAudioMsg("Select ElevenLabs or Cartesia first.");
			return;
		}
		const scriptText = project.scenes.map((s) => s.narration).filter(Boolean).join(" ");
		if (!scriptText.trim()) {
			setAudioMsg("Add narration text in Scenes first.");
			return;
		}
		setTtsBusy(true);
		setAudioMsg(null);
		try {
			const res = await fetch("/api/narration/tts", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					provider: project.audio.narrationProvider,
					text: scriptText,
					voiceId: project.audio.voiceId || void 0,
					modelId: project.audio.voiceModel || void 0
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "TTS failed.");
			const nextProj = {
				...project,
				audio: {
					...project.audio,
					voiceoverDataUrl: data.dataUrl,
					voiceoverFileName: `${project.audio.narrationProvider}_narration`
				}
			};
			await persistProject(nextProj, "Narration audio generated");
			setAudioMsg("Voiceover synthesized and attached.");
		} catch (err) {
			setAudioMsg(err instanceof Error ? err.message : "Narration failed.");
		} finally {
			setTtsBusy(false);
		}
	};
	const handleCopySrt = () => {
		const srt = project.files.find((f) => f.path.endsWith(".srt"))?.content || generateSrtFromScenes(project.scenes);
		navigator.clipboard.writeText(srt);
		setCopiedSrt(true);
		setTimeout(() => setCopiedSrt(false), 1600);
	};
	const handleShare = async () => {
		if (await shareExportedFile({
			blob: exportResult?.blob,
			fileName: exportResult?.fileName,
			title: project.name,
			text: `${project.name} — Created in BornoMotion Studio`
		})) return;
		navigator.clipboard.writeText(JSON.stringify({
			id: project.id,
			name: project.name,
			scenes: project.scenes.length
		}));
		setSaveNotice("Project summary copied");
		setTimeout(() => setSaveNotice(null), 1600);
	};
	const previewDims = getAspectDimensions(project.visual.aspectRatio, "720p");
	const activeFile = project.files.find((f) => f.path === selectedFilePath) || project.files[0];
	const formatTime = (sec) => {
		const m = Math.floor(sec / 60);
		const s = (sec % 60).toFixed(1).padStart(4, "0");
		return `${String(m).padStart(2, "0")}:${s}`;
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-50 bg-[#06140F] flex flex-col overflow-hidden pb-safe",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "min-h-14 pt-safe shrink-0 px-3 sm:px-5 border-b border-emerald-500/15 bg-[#0B1F18] flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onBack,
						className: "min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#102A21] text-[#ECFDF5] cursor-pointer shrink-0",
						title: copy.editor.back,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-5 h-5 rtl-flip" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "text-sm sm:text-base font-semibold text-[#ECFDF5] truncate",
							children: project.name
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#7FA697]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate max-w-[140px]",
									children: project.id
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										navigator.clipboard.writeText(project.id);
										setCopiedId(true);
										setTimeout(() => setCopiedId(false), 1500);
									},
									className: "text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0",
									title: "Copy Project ID",
									children: copiedId ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3 h-3" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-3 h-3" })
								}),
								saveNotice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-emerald-300 ms-1",
									children: ["· ", saveNotice]
								})
							]
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setShowCheckpoints((v) => !v),
						className: "min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#102A21] hover:bg-[#16382C] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer whitespace-nowrap",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "w-3.5 h-3.5 text-[#E5B84B]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hidden sm:inline",
							children: copy.editor.checkpoint
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: saving,
						onClick: () => persistProject(project),
						className: "min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer whitespace-nowrap",
						children: [saving ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.editor.save })]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
				className: "shrink-0 px-3 sm:px-5 py-2 border-b border-emerald-500/10 bg-[#081913] flex items-center gap-1.5 overflow-x-auto",
				children: [
					{
						id: "preview",
						label: copy.editor.tabs.preview,
						icon: Film
					},
					{
						id: "ai",
						label: copy.editor.tabs.ai,
						icon: Bot
					},
					{
						id: "scenes",
						label: copy.editor.tabs.scenes,
						icon: Layers
					},
					{
						id: "code",
						label: copy.editor.tabs.code,
						icon: CodeXml
					},
					{
						id: "project",
						label: copy.editor.tabs.project,
						icon: Palette
					},
					{
						id: "audio",
						label: copy.editor.tabs.audio,
						icon: Music
					},
					{
						id: "json",
						label: copy.editor.tabs.json,
						icon: FileCode2
					}
				].map((tab) => {
					const Icon = tab.icon;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setActiveTab(tab.id),
						className: `min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTab === tab.id ? "bg-[#102A21] text-emerald-300 border border-emerald-500/35" : "text-[#93B8AA] hover:text-[#ECFDF5]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-3.5 h-3.5" }), tab.label]
					}, tab.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex-1 overflow-y-auto p-3 sm:p-5",
				children: [
					showCheckpoints && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-5 rounded-2xl bg-[#0B1F18] border border-[#E5B84B]/30 p-4 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-sm font-semibold text-[#ECFDF5]",
								children: copy.editor.versionHistoryTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: handleCreateCheckpoint,
								className: "min-h-[34px] px-3 py-1 rounded-lg bg-[#E5B84B] text-[#06140F] text-xs font-semibold cursor-pointer",
								children: ["+ ", copy.editor.newCheckpointBtn]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2 max-h-52 overflow-y-auto",
							children: project.checkpoints.map((chk) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-2.5 rounded-xl bg-[#06140F] border border-emerald-500/15 flex items-center justify-between gap-3 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-semibold text-[#ECFDF5]",
										children: [
											chk.label,
											" · ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#E5B84B]",
												children: chk.author
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[#93B8AA] mt-0.5",
										children: chk.summary
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[#63887A] font-mono-tabular mt-0.5",
										children: new Date(chk.createdAt).toLocaleString()
									})
								] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => handleRestoreCheckpoint(chk.id),
									className: "min-h-[34px] px-3 rounded-lg bg-[#102A21] hover:bg-emerald-500 hover:text-[#04120C] text-emerald-300 font-medium shrink-0 cursor-pointer",
									children: copy.editor.restoreBtn
								})]
							}, chk.id))
						})]
					}),
					activeTab === "preview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "lg:col-span-8 space-y-4",
							children: [
								project.importMeta?.isStaticContent && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-[#1A2414] border border-[#E5B84B]/35 p-3 text-xs text-[#FDE68A] flex items-center justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.editor.staticHtmlNotice }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											setActiveTab("ai");
											setAgentPrompt("Add smooth kinetic entrance animations and motion graphics to this page.");
										},
										className: "px-3 py-1.5 rounded-lg bg-[#E5B84B] text-[#06140F] font-semibold shrink-0 cursor-pointer",
										children: copy.editor.animateWithAiBtn
									})]
								}),
								sandboxError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-red-950/50 border border-red-500/35 p-3.5 space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 text-xs font-semibold text-red-300",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.editor.runtimeErrorTitle })]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: bundling,
											onClick: handleAiRepairSandbox,
											className: "inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-semibold cursor-pointer",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrench, { className: "w-3.5 h-3.5" }), copy.editor.repairWithAi]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
										className: "text-xs font-mono-tabular text-red-200 whitespace-pre-wrap",
										children: sandboxError
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									ref: previewContainerRef,
									className: "rounded-2xl bg-[#030A07] border border-emerald-500/20 p-3 sm:p-4 flex items-center justify-center min-h-[320px] sm:min-h-[440px]",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										style: {
											aspectRatio: `${previewDims.width} / ${previewDims.height}`,
											width: zoomScale === "fit" ? previewDims.height > previewDims.width ? "min(100%, 340px)" : "100%" : zoomScale === "75" ? "75%" : "100%"
										},
										className: "relative rounded-xl overflow-hidden bg-black border border-emerald-500/15 shadow-2xl",
										children: isCodeRuntime ? sandboxBundle?.sandboxHtml ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("iframe", {
											ref: iframeRef,
											title: "BornoMotion Isolated Video Sandbox",
											sandbox: "allow-scripts",
											srcDoc: sandboxBundle.sandboxHtml,
											className: "w-full h-full border-0 bg-[#06140F]"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "w-full h-full flex flex-col items-center justify-center gap-2 text-xs text-[#93B8AA]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-6 h-6 animate-spin text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: bundling ? copy.editor.preparingSandbox : copy.editor.readyPreview })]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
											ref: canvasRef,
											width: previewDims.width,
											height: previewDims.height,
											className: "w-full h-full block"
										})
									})
								}),
								project.audio.voiceoverDataUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
									ref: voiceAudioRef,
									src: project.audio.voiceoverDataUrl,
									className: "hidden"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "range",
											min: 0,
											max: totalDurationSec,
											step: .05,
											value: Math.min(currentTime, totalDurationSec),
											onChange: (e) => handleSeek(Number(e.target.value)),
											className: "flex-1 accent-emerald-400 cursor-pointer"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs font-mono-tabular text-emerald-300 shrink-0",
											children: [
												formatTime(currentTime),
												" / ",
												formatTime(totalDurationSec)
											]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => syncPlayStateToAudioAndSandbox(!playing),
												className: "min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer",
												children: [playing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current" }), playing ? copy.editor.pause : copy.editor.play]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: handleRestart,
												className: "min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#102A21] hover:bg-[#16382C] text-xs text-[#ECFDF5] cursor-pointer",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "w-3.5 h-3.5" }), copy.editor.restart]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
												value: zoomScale,
												onChange: (e) => setZoomScale(e.target.value),
												className: "min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-2.5 text-xs text-[#ECFDF5]",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "fit",
														children: "Fit"
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "75",
														children: "75%"
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "100",
														children: "100%"
													})
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => previewContainerRef.current?.requestFullscreen?.(),
												className: "min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-[#102A21] text-[#ECFDF5] cursor-pointer",
												title: "Fullscreen",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Maximize2, { className: "w-4 h-4" })
											})]
										})]
									})]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "lg:col-span-4 space-y-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "text-sm font-semibold text-[#ECFDF5]",
										children: copy.editor.renderExportTitle
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.outputQuality
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-3 gap-2",
										children: [
											"720p",
											"1080p",
											"4K"
										].map((q) => {
											const locked = q !== "720p" && !canHighResExport;
											return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: locked,
												onClick: () => setExportQuality(q),
												title: locked ? copy.common.featureLabels.exportQuality : void 0,
												className: `min-h-[38px] rounded-xl text-xs font-mono-tabular font-medium border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${exportQuality === q ? "bg-[#102A21] border-emerald-400 text-emerald-300" : "bg-[#06140F] border-emerald-500/15 text-[#93B8AA]"}`,
												children: [q, locked ? " 🔒" : ""]
											}, q);
										})
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: exporting,
										onClick: handleExportVideo,
										className: "w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer",
										children: [exporting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4" }), exporting ? `${exportStage || copy.editor.renderingPct} ${exportProgress}%` : isCodeRuntime ? copy.editor.exportZipBtn : copy.mobile.exportMp4Btn]
									}),
									exportResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl bg-[#06140F] border border-emerald-500/25 p-3.5 space-y-2 text-xs",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "font-semibold text-emerald-300",
												children: [
													copy.editor.outputVerified,
													" (",
													exportResult.report.width,
													"×",
													exportResult.report.height,
													" · ",
													exportResult.report.fps,
													"fps · ",
													exportResult.report.mimeType,
													")"
												]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[#93B8AA] font-mono-tabular",
												children: [
													(exportResult.report.fileSizeBytes / 1024).toFixed(1),
													" KB · ",
													exportResult.report.durationSec.toFixed(1),
													"s"
												]
											}),
											exportResult.savedPath && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] font-mono-tabular text-emerald-400",
												children: [
													copy.mobile.savedToDevice,
													": ",
													exportResult.savedPath
												]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => {
													if (exportResult.blob) saveExportedFileToDevice({
														blob: exportResult.blob,
														fileName: exportResult.fileName,
														mimeType: exportResult.report.mimeType
													}).then((saved) => {
														if (saved.displayPath) setExportResult((prev) => prev ? {
															...prev,
															savedPath: saved.displayPath
														} : null);
													});
												},
												className: "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 text-[#04120C] font-semibold cursor-pointer",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }),
													copy.editor.downloadBtn,
													" ",
													exportResult.fileName
												]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "pt-3 border-t border-emerald-500/10 grid grid-cols-2 gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: handleCopySrt,
											className: "min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
											children: [copiedSrt ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Captions, { className: "w-3.5 h-3.5" }), copy.editor.copySrtBtn]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: handleShare,
											className: "min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "w-3.5 h-3.5" }), copy.editor.shareBtn]
										})]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-2 text-xs text-[#93B8AA]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-semibold text-[#ECFDF5]",
										children: copy.editor.compositionInfo
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular",
										children: [
											"Engine: ",
											project.projectType,
											" · ",
											project.visual.aspectRatio,
											" · ",
											project.visual.fps,
											"fps"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular",
										children: [
											"Entry: ",
											project.entryFile,
											" · Checkpoints: ",
											project.checkpoints.length
										]
									})
								]
							})]
						})]
					}),
					activeTab === "ai" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-4xl mx-auto space-y-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "text-base font-semibold text-[#ECFDF5]",
										children: copy.editor.aiAgentTitle
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs text-[#93B8AA]",
										children: copy.editor.aiAgentDesc
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										value: agentProviderId,
										onChange: (e) => setAgentProviderId(e.target.value),
										className: "min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]",
										children: providers.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
											value: p.id,
											children: [
												p.name,
												" (",
												p.modelId,
												")"
											]
										}, p.id))
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									value: agentPrompt,
									onChange: (e) => setAgentPrompt(e.target.value),
									rows: 3,
									placeholder: copy.editor.aiPromptPlaceholder,
									className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-3.5 text-sm text-[#ECFDF5] focus:border-emerald-400 focus:outline-none"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: agentBusy || !agentPrompt.trim(),
									onClick: handleAgentEdit,
									className: "min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer",
									children: [agentBusy ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4" }), copy.editor.applyAiEditBtn]
								})
							]
						}), agentLogs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-3",
							children: agentLogs.map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl bg-[#0B1F18] border border-emerald-500/15 p-4 text-xs space-y-1.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between font-mono-tabular text-[#E5B84B]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											log.agent,
											" · ",
											log.providerId,
											" (",
											log.modelId,
											")"
										] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: log.status })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[#ECFDF5]",
										children: log.message
									}),
									log.diffPreview && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-emerald-300 font-mono-tabular",
										children: log.diffPreview
									})
								]
							}, log.id))
						})]
					}),
					activeTab === "scenes" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-4xl mx-auto space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-base font-semibold text-[#ECFDF5]",
								children: copy.editor.scenesTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const newSc = {
										id: `sc-${Date.now().toString(36)}`,
										title: `Scene ${project.scenes.length + 1}`,
										durationSec: 5,
										narration: "",
										onScreenText: "নতুন দৃশ্য",
										subtitleText: "",
										camera: "zoom-in",
										visualPrompt: "",
										backgroundType: "gradient",
										backgroundColor: "#062018",
										accentColor: "#34D399",
										transition: "fade"
									};
									setProject({
										...project,
										projectType: "bornomotion-scenes",
										scenes: [...project.scenes, newSc]
									});
								},
								className: "min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-4 h-4" }), copy.editor.addSceneBtn]
							})]
						}), project.scenes.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-8 text-center text-xs text-[#93B8AA]",
							children: copy.editor.noScenesNotice
						}) : project.scenes.map((sc, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: sc.title,
										onChange: (e) => {
											const next = [...project.scenes];
											next[idx] = {
												...sc,
												title: e.target.value
											};
											setProject({
												...project,
												scenes: next
											});
										},
										className: "font-semibold text-sm bg-transparent border-b border-emerald-500/20 focus:border-emerald-400 focus:outline-none text-[#ECFDF5] pb-1 flex-1"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setProject({
											...project,
											scenes: project.scenes.filter((s) => s.id !== sc.id)
										}),
										className: "p-2 text-[#93B8AA] hover:text-red-400 cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" })
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#93B8AA] mb-1",
											children: copy.editor.durationSec
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: 1,
											max: 120,
											value: sc.durationSec,
											onChange: (e) => {
												const next = [...project.scenes];
												next[idx] = {
													...sc,
													durationSec: Math.max(1, Number(e.target.value) || 3)
												};
												setProject({
													...project,
													scenes: next
												});
											},
											className: "w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#93B8AA] mb-1",
											children: copy.editor.camera
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
											value: sc.camera,
											onChange: (e) => {
												const next = [...project.scenes];
												next[idx] = {
													...sc,
													camera: e.target.value
												};
												setProject({
													...project,
													scenes: next
												});
											},
											className: "w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]",
											children: CAMERA_MOTIONS.map((cm) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: cm,
												children: cm
											}, cm))
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#93B8AA] mb-1",
											children: copy.editor.bgColor
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "color",
											value: sc.backgroundColor,
											onChange: (e) => {
												const next = [...project.scenes];
												next[idx] = {
													...sc,
													backgroundColor: e.target.value
												};
												setProject({
													...project,
													scenes: next
												});
											},
											className: "w-full h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 p-1"
										})] })
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] text-[#93B8AA] mb-1",
										children: copy.editor.onScreenText
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
										rows: 2,
										value: sc.onScreenText,
										onChange: (e) => {
											const next = [...project.scenes];
											next[idx] = {
												...sc,
												onScreenText: e.target.value
											};
											setProject({
												...project,
												scenes: next
											});
										},
										className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-2.5 text-xs text-[#ECFDF5]"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] text-[#93B8AA] mb-1",
										children: copy.editor.narrationSubtitle
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
										rows: 2,
										value: sc.narration,
										onChange: (e) => {
											const next = [...project.scenes];
											next[idx] = {
												...sc,
												narration: e.target.value,
												subtitleText: e.target.value
											};
											setProject({
												...project,
												scenes: next
											});
										},
										className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-2.5 text-xs text-[#ECFDF5]"
									})] })]
								})
							]
						}, sc.id))]
					}),
					activeTab === "code" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "lg:col-span-4 rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "text-sm font-semibold text-[#ECFDF5]",
										children: copy.editor.projectFilesTitle
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: bundling,
										onClick: async () => {
											await rebuildSandbox(project.files);
											setActiveTab("preview");
										},
										className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `w-3.5 h-3.5 ${bundling ? "animate-spin" : ""}` }), copy.editor.runAndPreviewBtn]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: newFileName,
										onChange: (e) => setNewFileName(e.target.value),
										placeholder: copy.editor.newFilePlaceholder,
										className: "flex-1 min-h-[36px] rounded-lg bg-[#06140F] border border-emerald-500/20 px-2.5 text-xs text-[#ECFDF5]"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											if (!newFileName.trim()) return;
											const created = {
												path: newFileName.trim(),
												content: "// New BornoMotion file\n",
												language: "typescript"
											};
											setProject({
												...project,
												projectType: project.projectType === "bornomotion-scenes" ? "html-css-js" : project.projectType,
												files: [...project.files, created]
											});
											setSelectedFilePath(created.path);
											setNewFileName("");
										},
										className: "px-3 rounded-lg bg-[#102A21] text-xs text-emerald-300 cursor-pointer",
										children: copy.editor.addFileBtn
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "space-y-1 max-h-[420px] overflow-y-auto",
									children: project.files.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setSelectedFilePath(f.path),
										className: `w-full text-start px-3 py-2 rounded-lg text-xs font-mono-tabular flex items-center justify-between cursor-pointer ${activeFile?.path === f.path ? "bg-[#102A21] text-emerald-300 border border-emerald-500/25" : "text-[#93B8AA] hover:bg-[#06140F]"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "truncate",
											children: f.path
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] opacity-70",
											children: f.language
										})]
									}, f.path))
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "lg:col-span-8 rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-4 space-y-3",
							children: activeFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-xs font-mono-tabular text-[#93B8AA]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeFile.path }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeFile.language })]
							}), activeFile.isBinaryDataUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-6 rounded-xl bg-[#06140F] text-center text-xs text-[#93B8AA]",
								children: [
									copy.editor.binaryAsset,
									" (",
									activeFile.mimeType || "asset",
									")"
								]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: activeFile.content,
								onChange: (e) => {
									const nextFiles = project.files.map((f) => f.path === activeFile.path ? {
										...f,
										content: e.target.value
									} : f);
									setProject({
										...project,
										files: nextFiles
									});
								},
								rows: 20,
								className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 text-xs font-mono-tabular text-emerald-100 focus:border-emerald-400 focus:outline-none"
							})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "p-10 text-center text-xs text-[#93B8AA]",
								children: copy.editor.noCodeFiles
							})
						})]
					}),
					activeTab === "project" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-4xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-6",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-base font-semibold text-[#ECFDF5]",
								children: copy.editor.visualSettingsTitle
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.videoTitleLabel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: project.visual.title,
										onChange: (e) => setProject({
											...project,
											name: e.target.value,
											visual: {
												...project.visual,
												title: e.target.value
											}
										}),
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.fontFamilyLabel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: project.visual.fontFamily,
										onChange: (e) => setProject({
											...project,
											visual: {
												...project.visual,
												fontFamily: e.target.value
											}
										}),
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Noto Sans Bengali",
												children: "Noto Sans Bengali"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Hind Siliguri",
												children: "Hind Siliguri"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Anek Bangla",
												children: "Anek Bangla"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Tiro Bangla",
												children: "Tiro Bangla"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Amiri",
												children: "Amiri (Arabic / Calligraphy)"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "Plus Jakarta Sans",
												children: "Plus Jakarta Sans"
											})
										]
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.aspectRatioLabel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: project.visual.aspectRatio,
										onChange: (e) => setProject({
											...project,
											visual: {
												...project.visual,
												aspectRatio: e.target.value
											}
										}),
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "9:16",
												children: "9:16"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "16:9",
												children: "16:9"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "1:1",
												children: "1:1"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "4:5",
												children: "4:5"
											})
										]
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.fpsLabel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: project.visual.fps,
										onChange: (e) => setProject({
											...project,
											visual: {
												...project.visual,
												fps: Number(e.target.value) === 24 ? 24 : 30
											}
										}),
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: 30,
											children: "30 FPS"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: 24,
											children: "24 FPS"
										})]
									})] })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs font-semibold text-[#ECFDF5]",
										children: copy.editor.colorPalette
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setProject({
											...project,
											visual: {
												...project.visual,
												primaryColor: "#10B981",
												secondaryGoldColor: "#E5B84B",
												backgroundColor: "#06140F",
												textColor: "#ECFDF5",
												accentColor: "#34D399",
												highlightColor: "#FDE68A"
											}
										}),
										className: "text-xs text-emerald-400 hover:underline cursor-pointer",
										children: copy.editor.autoPaletteBtn
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-3 sm:grid-cols-6 gap-3",
									children: [
										["primaryColor", "Primary"],
										["secondaryGoldColor", "Gold"],
										["backgroundColor", "Background"],
										["textColor", "Text"],
										["accentColor", "Accent"],
										["highlightColor", "Highlight"]
									].map(([field, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] text-[#93B8AA] mb-1",
										children: label
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "color",
										value: project.visual[field],
										onChange: (e) => setProject({
											...project,
											visual: {
												...project.visual,
												[field]: e.target.value
											}
										}),
										className: "w-full h-10 rounded-lg bg-[#06140F] border border-emerald-500/20 p-1"
									})] }, field))
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-emerald-500/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "flex items-center gap-2 text-sm text-[#ECFDF5]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: project.visual.captionEnabled,
												onChange: (e) => setProject({
													...project,
													visual: {
														...project.visual,
														captionEnabled: e.target.checked
													}
												}),
												className: "accent-emerald-500"
											}), copy.editor.enableCaptions]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-xs text-[#93B8AA] mb-1",
											children: copy.editor.captionStyle
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
											value: project.visual.captionStyle,
											onChange: (e) => setProject({
												...project,
												visual: {
													...project.visual,
													captionStyle: e.target.value
												}
											}),
											className: "w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: "default",
													children: "Default"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: "word-highlight",
													children: "Word Highlight"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: "soft-slide-up",
													children: "Soft Slide-Up"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: "caption-box",
													children: "Caption Box"
												})
											]
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-xs text-[#93B8AA] mb-1",
											children: copy.editor.alignSize
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
												value: project.visual.captionAlign,
												onChange: (e) => setProject({
													...project,
													visual: {
														...project.visual,
														captionAlign: e.target.value
													}
												}),
												className: "flex-1 min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "left",
														children: copy.editor.alignLeft
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "center",
														children: copy.editor.alignCenter
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: "right",
														children: copy.editor.alignRight
													})
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "number",
												min: 14,
												max: 48,
												value: project.visual.captionSize,
												onChange: (e) => setProject({
													...project,
													visual: {
														...project.visual,
														captionSize: Number(e.target.value) || 24
													}
												}),
												className: "w-24 min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
											})]
										})] })
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
											className: "flex items-center gap-2 text-sm text-[#ECFDF5]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: project.visual.endCardEnabled,
												onChange: (e) => setProject({
													...project,
													visual: {
														...project.visual,
														endCardEnabled: e.target.checked
													}
												}),
												className: "accent-emerald-500"
											}), copy.editor.enableEndCard]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: project.visual.endCardText,
											onChange: (e) => setProject({
												...project,
												visual: {
													...project.visual,
													endCardText: e.target.value
												}
											}),
											placeholder: copy.editor.endCardPlaceholder,
											className: "w-full min-h-[38px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-xs text-[#ECFDF5]"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-xs text-[#93B8AA] mb-1",
											children: copy.editor.logoUploadLabel
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "file",
											accept: "image/*",
											onChange: (e) => {
												const f = e.target.files?.[0];
												if (!f) return;
												const reader = new FileReader();
												reader.onload = () => setProject({
													...project,
													visual: {
														...project.visual,
														logoDataUrl: String(reader.result || "")
													}
												});
												reader.readAsDataURL(f);
											},
											className: "w-full text-xs text-[#93B8AA]"
										})] })
									]
								})]
							})
						]
					}),
					activeTab === "audio" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-4xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-6",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-base font-semibold text-[#ECFDF5]",
								children: copy.editor.audioTitle
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-3 gap-4",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.narrationProvider
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: project.audio.narrationProvider,
										onChange: (e) => setProject({
											...project,
											audio: {
												...project.audio,
												narrationProvider: e.target.value
											}
										}),
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "none",
												children: copy.editor.manualNone
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
												value: "elevenlabs",
												children: ["ElevenLabs ", narrationCredentials.elevenlabs.configured ? "(✓)" : ""]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
												value: "cartesia",
												children: ["Cartesia ", narrationCredentials.cartesia.configured ? "(✓)" : ""]
											})
										]
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.voiceId
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: project.audio.voiceId,
										onChange: (e) => setProject({
											...project,
											audio: {
												...project.audio,
												voiceId: e.target.value
											}
										}),
										placeholder: copy.editor.voiceId,
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-xs text-[#93B8AA] mb-1",
										children: copy.editor.ttsModel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: project.audio.voiceModel,
										onChange: (e) => setProject({
											...project,
											audio: {
												...project.audio,
												voiceModel: e.target.value
											}
										}),
										placeholder: "eleven_multilingual_v2 / sonic-2",
										className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
									})] })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: ttsBusy,
										onClick: handleGenerateNarration,
										className: "min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-xs cursor-pointer",
										children: [ttsBusy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }), copy.editor.generateNarrationBtn]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102A21] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "w-3.5 h-3.5" }),
											copy.editor.uploadVoiceBtn,
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "file",
												accept: "audio/*",
												className: "hidden",
												onChange: (e) => {
													const f = e.target.files?.[0];
													if (!f) return;
													const reader = new FileReader();
													reader.onload = () => setProject({
														...project,
														audio: {
															...project.audio,
															voiceoverDataUrl: String(reader.result || ""),
															voiceoverFileName: f.name
														}
													});
													reader.readAsDataURL(f);
												}
											})
										]
									}),
									audioMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs text-emerald-300",
										children: audioMsg
									})
								]
							}),
							project.audio.voiceoverDataUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 rounded-xl bg-[#06140F] border border-emerald-500/15 space-y-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-xs text-[#93B8AA]",
									children: [
										copy.editor.voicePreview,
										" (",
										project.audio.voiceoverFileName,
										")"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
									controls: true,
									src: project.audio.voiceoverDataUrl,
									className: "w-full h-9"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "pt-4 border-t border-emerald-500/10 grid grid-cols-1 sm:grid-cols-2 gap-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-xs text-[#93B8AA] mb-1",
									children: copy.editor.ambientMusicStyle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									value: project.audio.musicStyle,
									onChange: (e) => setProject({
										...project,
										audio: {
											...project.audio,
											musicStyle: e.target.value
										}
									}),
									className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
									children: MUSIC_STYLES.map((ms) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: ms,
										children: ms
									}, ms))
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "block text-xs text-[#93B8AA] mb-1",
									children: [
										copy.editor.musicVolume,
										" (",
										Math.round(project.audio.musicVolume * 100),
										"%)"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "range",
									min: 0,
									max: 1,
									step: .05,
									value: project.audio.musicVolume,
									onChange: (e) => setProject({
										...project,
										audio: {
											...project.audio,
											musicVolume: Number(e.target.value)
										}
									}),
									className: "w-full accent-emerald-400"
								})] })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#ECFDF5]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: project.audio.autoSfx,
											onChange: (e) => setProject({
												...project,
												audio: {
													...project.audio,
													autoSfx: e.target.checked
												}
											}),
											className: "accent-emerald-500"
										}), copy.editor.autoSfx]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "flex items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: project.audio.fadeOutEnabled,
												onChange: (e) => setProject({
													...project,
													audio: {
														...project.audio,
														fadeOutEnabled: e.target.checked
													}
												}),
												className: "accent-emerald-500"
											}),
											copy.editor.fadeOut,
											" (",
											project.audio.fadeStartSec,
											"s)"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[11px] text-[#93B8AA]",
										children: [
											copy.editor.sfxVolume,
											" (",
											Math.round(project.audio.sfxVolume * 100),
											"%)"
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "range",
										min: 0,
										max: 1,
										step: .05,
										value: project.audio.sfxVolume,
										onChange: (e) => setProject({
											...project,
											audio: {
												...project.audio,
												sfxVolume: Number(e.target.value)
											}
										}),
										className: "w-full accent-emerald-400"
									})] })
								]
							})
						]
					}),
					activeTab === "json" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-5xl mx-auto rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-mono-tabular",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: jsonStatus.ok ? "text-emerald-400" : "text-red-400",
									children: jsonStatus.msg
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => navigator.clipboard.writeText(jsonText),
										className: "min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
										children: copy.editor.copyJson
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											const blob = new Blob([jsonText], { type: "application/json" });
											const url = URL.createObjectURL(blob);
											const a = document.createElement("a");
											a.href = url;
											a.download = `${project.id}.json`;
											a.click();
											URL.revokeObjectURL(url);
										},
										className: "min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
										children: copy.editor.downloadJson
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "min-h-[36px] inline-flex items-center px-3 rounded-lg bg-[#102A21] text-xs text-[#ECFDF5] cursor-pointer",
										children: [copy.editor.loadJson, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "file",
											accept: ".json",
											className: "hidden",
											onChange: async (e) => {
												const f = e.target.files?.[0];
												if (!f) return;
												const txt = await f.text();
												setJsonText(txt);
											}
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											const def = BUILTIN_TEMPLATES[0];
											const resetObj = {
												...project,
												visual: def.visual,
												audio: def.audio,
												scenes: def.scenes
											};
											setJsonText(JSON.stringify(resetObj, null, 2));
											setProject(resetObj);
										},
										className: "min-h-[36px] px-3 rounded-lg bg-[#102A21] text-xs text-[#E5B84B] cursor-pointer",
										children: copy.editor.resetSample
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											try {
												const parsed = JSON.parse(jsonText);
												setProject(parsed);
												setJsonStatus({
													ok: true,
													msg: copy.editor.appliedJson
												});
											} catch (err) {
												setJsonStatus({
													ok: false,
													msg: err instanceof Error ? err.message : "Invalid JSON"
												});
											}
										},
										className: "min-h-[36px] px-3.5 rounded-lg bg-emerald-500 text-[#04120C] text-xs font-semibold cursor-pointer",
										children: copy.editor.applyJson
									})
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							value: jsonText,
							onChange: (e) => {
								setJsonText(e.target.value);
								try {
									JSON.parse(e.target.value);
									setJsonStatus({
										ok: true,
										msg: copy.editor.validJson
									});
								} catch (err) {
									setJsonStatus({
										ok: false,
										msg: err instanceof Error ? err.message : "Syntax error"
									});
								}
							},
							rows: 20,
							className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 text-xs font-mono-tabular text-emerald-100 focus:border-emerald-400 focus:outline-none"
						})]
					})
				]
			})
		]
	});
};
export { EditorWorkspace };
