import { C as ensureMicPermissionOnDemand, Et as t, Jt as createLucideIcon, P as saveExportedFileToDevice, Rt as LoaderCircle, Ut as Download, Wt as Copy, Xt as __toESM, Yt as require_react, qt as Check, wt as require_jsx_runtime } from "./index-Cwhd7ZDh.js";
import { t as Captions } from "./captions-BmNDVKXs.js";
import { t as BUILTIN_TEMPLATES } from "./defaults-BkWs36rq.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Image = createLucideIcon("image", [
	["rect", {
		width: "18",
		height: "18",
		x: "3",
		y: "3",
		rx: "2",
		ry: "2",
		key: "1m3agn"
	}],
	["circle", {
		cx: "9",
		cy: "9",
		r: "2",
		key: "af1f0g"
	}],
	["path", {
		d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21",
		key: "1xmnt7"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Mic = createLucideIcon("mic", [
	["path", {
		d: "M12 19v3",
		key: "npa21l"
	}],
	["path", {
		d: "M19 10v2a7 7 0 0 1-14 0v-2",
		key: "1vc78b"
	}],
	["rect", {
		x: "9",
		y: "2",
		width: "6",
		height: "13",
		rx: "3",
		key: "s6n7sd"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Square = createLucideIcon("square", [["rect", {
	width: "18",
	height: "18",
	x: "3",
	y: "3",
	rx: "2",
	key: "afitv7"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Video = createLucideIcon("video", [["path", {
	d: "m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5",
	key: "ftymec"
}], ["rect", {
	x: "2",
	y: "6",
	width: "14",
	height: "12",
	rx: "2",
	key: "158x01"
}]]);
// src/components/ToolsView.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ToolsView = ({ lang, onCreateProjectFromTool }) => {
	const copy = t(lang);
	const [activeTool, setActiveTool] = (0, import_react.useState)("image-to-video");
	const [images, setImages] = (0, import_react.useState)([]);
	const [imgDuration, setImgDuration] = (0, import_react.useState)(4);
	const [imgAspect, setImgAspect] = (0, import_react.useState)("9:16");
	const [audioNotes, setAudioNotes] = (0, import_react.useState)("");
	const [audioBase64, setAudioBase64] = (0, import_react.useState)(null);
	const [audioFileName, setAudioFileName] = (0, import_react.useState)("");
	const [recording, setRecording] = (0, import_react.useState)(false);
	const mediaRecRef = (0, import_react.useRef)(null);
	const [subLanguage, setSubLanguage] = (0, import_react.useState)("Bengali");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [errorMsg, setErrorMsg] = (0, import_react.useState)(null);
	const [generatedSrt, setGeneratedSrt] = (0, import_react.useState)("");
	const [copiedSrt, setCopiedSrt] = (0, import_react.useState)(false);
	const [talkingMediaUrl, setTalkingMediaUrl] = (0, import_react.useState)("");
	const [talkingCaption, setTalkingCaption] = (0, import_react.useState)("স্বাগতম BornoMotion স্টুডিওতে");
	const [talkingLowerThird, setTalkingLowerThird] = (0, import_react.useState)("Foysal Ahamad · Creator");
	const handleImageUpload = async (e) => {
		const files = e.target.files;
		if (!files) return;
		const loaded = [];
		for (const f of Array.from(files).slice(0, 12)) {
			const dataUrl = await new Promise((resolve) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result || ""));
				reader.readAsDataURL(f);
			});
			loaded.push({
				name: f.name,
				dataUrl,
				caption: f.name.replace(/\.[^.]+$/, "")
			});
		}
		setImages((prev) => [...prev, ...loaded]);
	};
	const handleCreateImageVideo = async () => {
		if (images.length === 0) return;
		setBusy(true);
		setErrorMsg(null);
		try {
			const scenes = images.map((im, idx) => ({
				id: `sc-img-${idx + 1}`,
				title: im.caption || `Frame ${idx + 1}`,
				durationSec: imgDuration,
				narration: im.caption,
				onScreenText: im.caption,
				subtitleText: im.caption,
				camera: idx % 2 === 0 ? "zoom-in" : "pan-right",
				visualPrompt: im.name,
				backgroundType: "image",
				backgroundColor: "#06140F",
				accentColor: "#34D399",
				mediaDataUrl: im.dataUrl,
				transition: "fade"
			}));
			const visual = structuredClone(BUILTIN_TEMPLATES[0].visual);
			visual.title = "Image Slideshow Motion";
			visual.aspectRatio = imgAspect;
			const res = await fetch("/api/projects", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: "Image-to-Video Project",
					description: `${images.length} images animated at ${imgDuration}s per frame`,
					projectType: "bornomotion-scenes",
					entryFile: "project.json",
					theme: "Creative",
					language: "Bengali+English",
					visual,
					audio: structuredClone(BUILTIN_TEMPLATES[0].audio),
					scenes,
					files: []
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed to create project.");
			onCreateProjectFromTool(data.project);
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Failed.");
		} finally {
			setBusy(false);
		}
	};
	const handleToggleRecording = async () => {
		if (recording) {
			mediaRecRef.current?.stop();
			setRecording(false);
			return;
		}
		try {
			if (!await ensureMicPermissionOnDemand()) {
				setErrorMsg(copy.tools.micDenied);
				return;
			}
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			const rec = new MediaRecorder(stream);
			const chunks = [];
			rec.ondataavailable = (ev) => {
				if (ev.data.size > 0) chunks.push(ev.data);
			};
			rec.onstop = async () => {
				stream.getTracks().forEach((tr) => tr.stop());
				const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
				const reader = new FileReader();
				reader.onload = () => {
					const b64 = String(reader.result || "").split(",")[1] || "";
					setAudioBase64({
						mimeType: blob.type || "audio/webm",
						data: b64
					});
					setAudioFileName("Recorded Voice.webm");
				};
				reader.readAsDataURL(blob);
			};
			rec.start();
			mediaRecRef.current = rec;
			setRecording(true);
		} catch {
			setErrorMsg(copy.tools.micDenied);
		}
	};
	const handleAudioFileUpload = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setAudioFileName(file.name);
		const reader = new FileReader();
		reader.onload = () => {
			const b64 = String(reader.result || "").split(",")[1] || "";
			setAudioBase64({
				mimeType: file.type || "audio/mpeg",
				data: b64
			});
		};
		reader.readAsDataURL(file);
	};
	const handleAnalyzeAudio = async (mode) => {
		if (!audioBase64 && !audioNotes.trim()) {
			setErrorMsg(copy.tools.provideAudioError);
			return;
		}
		setBusy(true);
		setErrorMsg(null);
		try {
			const res = await fetch("/api/agent/audio-analyze", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					mode,
					transcriptOrNotes: audioNotes,
					audioBase64,
					language: subLanguage
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Analysis failed.");
			if (mode === "video-to-subtitles") setGeneratedSrt(data.srt || "");
			else {
				const visual = structuredClone(BUILTIN_TEMPLATES[0].visual);
				visual.title = "Voice-to-Scene Story";
				const projRes = await fetch("/api/projects", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						name: "Voice-to-Scene Story",
						description: "Generated from voice recording / transcript",
						projectType: "bornomotion-scenes",
						entryFile: "project.json",
						theme: "Story",
						language: subLanguage,
						visual,
						audio: structuredClone(BUILTIN_TEMPLATES[0].audio),
						scenes: data.scenes || [],
						files: data.srt ? [{
							path: "subtitles.srt",
							content: data.srt,
							language: "srt"
						}] : []
					})
				});
				const projData = await projRes.json();
				if (!projRes.ok) throw new Error(projData.error || "Failed to save project.");
				onCreateProjectFromTool(projData.project);
			}
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Audio analysis failed.");
		} finally {
			setBusy(false);
		}
	};
	const handleTalkingFootageUpload = (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setTalkingMediaUrl(URL.createObjectURL(file));
	};
	const handleCreateTalkingProject = async () => {
		setBusy(true);
		try {
			const htmlCode = `<!DOCTYPE html>
<html lang="bn"><head><meta charset="UTF-8"/><style>
  body { margin:0; background:#06140F; color:#ECFDF5; font-family:'Noto Sans Bengali',sans-serif; height:100vh; display:flex; flex-direction:column; justify-content:flex-end; padding:32px; box-sizing:border-box; }
  .lower { background:rgba(11,31,24,0.88); border:1px solid rgba(52,211,153,0.3); border-radius:14px; padding:16px 22px; max-width:540px; }
  .name { color:#E5B84B; font-size:16px; font-weight:700; }
  .cap { font-size:26px; font-weight:600; margin-top:6px; }
</style></head><body>
  <div class="lower">
    <div class="name">${talkingLowerThird}</div>
    <div class="cap">${talkingCaption}</div>
  </div>
</body></html>`;
			const res = await fetch("/api/code/import-and-bundle", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					rawCode: htmlCode,
					projectName: "Talking Footage Overlay",
					sourceType: "paste"
				})
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || "Failed.");
			onCreateProjectFromTool(data.project);
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Failed.");
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 sm:space-y-6 max-w-5xl mx-auto",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-xl font-bold text-[#ECFDF5]",
				children: copy.tools.title
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs text-[#93B8AA] mt-1",
				children: copy.tools.subtitle
			})] }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-2 lg:grid-cols-4 gap-2.5",
				children: [
					{
						id: "image-to-video",
						label: copy.tools.imageToVideo,
						icon: Image
					},
					{
						id: "voice-to-scene",
						label: copy.tools.voiceToScene,
						icon: Mic
					},
					{
						id: "video-to-subtitles",
						label: copy.tools.videoToSubtitles,
						icon: Captions
					},
					{
						id: "talking-footage",
						label: copy.tools.talkingFootage,
						icon: Video
					}
				].map((item) => {
					const Icon = item.icon;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							setActiveTool(item.id);
							setErrorMsg(null);
						},
						className: `min-h-[46px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${activeTool === item.id ? "bg-[#102A21] border-emerald-400/50 text-emerald-300" : "bg-[#0B1F18] border-emerald-500/15 text-[#93B8AA] hover:text-[#ECFDF5]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate",
							children: item.label
						})]
					}, item.id);
				})
			}),
			errorMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rounded-xl bg-red-950/40 border border-red-500/30 p-3 text-xs text-red-200",
				children: errorMsg
			}),
			activeTool === "image-to-video" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-base font-semibold text-[#ECFDF5]",
						children: copy.tools.imageToVideo
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "file",
						accept: "image/*",
						multiple: true,
						onChange: handleImageUpload,
						className: "block w-full text-xs text-[#93B8AA] file:me-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-500/20 file:text-emerald-300 file:font-semibold"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.tools.secondsPerImage
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "number",
							min: 2,
							max: 20,
							value: imgDuration,
							onChange: (e) => setImgDuration(Number(e.target.value) || 4),
							className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.tools.aspectRatio
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: imgAspect,
							onChange: (e) => setImgAspect(e.target.value),
							className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "9:16",
									children: "9:16 (Vertical)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "16:9",
									children: "16:9 (Widescreen)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "1:1",
									children: "1:1 (Square)"
								})
							]
						})] })]
					}),
					images.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-2 sm:grid-cols-4 gap-3",
						children: images.map((im, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl bg-[#06140F] border border-emerald-500/15 p-2 space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: im.dataUrl,
								alt: im.name,
								className: "w-full h-24 object-cover rounded-lg"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: im.caption,
								onChange: (e) => {
									const next = [...images];
									next[idx].caption = e.target.value;
									setImages(next);
								},
								className: "w-full rounded-lg bg-[#0B1F18] border border-emerald-500/20 px-2 py-1 text-xs text-[#ECFDF5]"
							})]
						}, idx))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: images.length === 0 || busy,
						onClick: handleCreateImageVideo,
						className: "min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#04120C] font-semibold text-sm cursor-pointer",
						children: copy.tools.createAnimatedProject
					})
				]
			}),
			(activeTool === "voice-to-scene" || activeTool === "video-to-subtitles") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-base font-semibold text-[#ECFDF5]",
						children: activeTool === "voice-to-scene" ? copy.tools.voiceToScene : copy.tools.videoToSubtitles
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: handleToggleRecording,
								className: `min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${recording ? "bg-red-500 text-white" : "bg-[#102A21] border border-emerald-500/25 text-emerald-300"}`,
								children: [recording ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "w-3.5 h-3.5" }), recording ? copy.tools.stopRecording : copy.tools.recordVoice]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#06140F] border border-emerald-500/20 text-xs text-[#ECFDF5] cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copy.tools.uploadAudioVideo }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "file",
									accept: "audio/*,video/*",
									onChange: handleAudioFileUpload,
									className: "hidden"
								})]
							}),
							audioFileName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs text-emerald-400 font-mono-tabular",
								children: audioFileName
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "sm:col-span-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-xs text-[#93B8AA] mb-1",
								children: copy.tools.transcriptLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: audioNotes,
								onChange: (e) => setAudioNotes(e.target.value),
								rows: 4,
								placeholder: copy.tools.transcriptPlaceholder,
								className: "w-full rounded-xl bg-[#06140F] border border-emerald-500/20 p-3 text-sm text-[#ECFDF5]"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.tools.language
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: subLanguage,
							onChange: (e) => setSubLanguage(e.target.value),
							className: "w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "Bengali",
									children: "Bengali"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "English",
									children: "English"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "Bengali+English",
									children: "Bengali+English"
								})
							]
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: busy,
						onClick: () => handleAnalyzeAudio(activeTool),
						className: "min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E5B84B] hover:bg-[#ecc563] disabled:opacity-60 text-[#06140F] font-semibold text-sm cursor-pointer",
						children: [busy && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }), activeTool === "voice-to-scene" ? copy.tools.convertVoiceToScenes : copy.tools.generateSrt]
					}),
					generatedSrt && activeTool === "video-to-subtitles" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl bg-[#06140F] border border-emerald-500/20 p-4 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-semibold text-emerald-300",
								children: copy.tools.generatedSrtLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										navigator.clipboard.writeText(generatedSrt);
										setCopiedSrt(true);
										setTimeout(() => setCopiedSrt(false), 1500);
									},
									className: "inline-flex items-center gap-1 text-xs text-emerald-400 cursor-pointer",
									children: [copiedSrt ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-3.5 h-3.5" }), copy.tools.copySrt]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										const blob = new Blob([generatedSrt], { type: "application/x-subrip" });
										saveExportedFileToDevice({
											blob,
											fileName: `bornomotion_${Date.now()}.srt`,
											mimeType: "application/x-subrip"
										});
									},
									className: "inline-flex items-center gap-1 text-xs text-[#E5B84B] cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }), copy.mobile.saveToDeviceBtn]
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
							className: "text-xs font-mono-tabular text-[#ECFDF5] whitespace-pre-wrap max-h-60 overflow-y-auto",
							children: generatedSrt
						})]
					})
				]
			}),
			activeTool === "talking-footage" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl bg-[#0B1F18] border border-emerald-500/15 p-5 sm:p-6 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-base font-semibold text-[#ECFDF5]",
						children: copy.tools.talkingFootage
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#93B8AA]",
						children: copy.tools.talkingDesc
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "file",
						accept: "video/*",
						onChange: handleTalkingFootageUpload,
						className: "block w-full text-xs text-[#93B8AA] file:me-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-500/20 file:text-emerald-300 file:font-semibold"
					}),
					talkingMediaUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
						src: talkingMediaUrl,
						controls: true,
						className: "w-full max-h-64 rounded-xl bg-black"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.tools.lowerThirdLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: talkingLowerThird,
							onChange: (e) => setTalkingLowerThird(e.target.value),
							className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#93B8AA] mb-1",
							children: copy.tools.captionOverlayLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: talkingCaption,
							onChange: (e) => setTalkingCaption(e.target.value),
							className: "w-full min-h-[40px] rounded-xl bg-[#06140F] border border-emerald-500/20 px-3 text-sm text-[#ECFDF5]"
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: busy,
						onClick: handleCreateTalkingProject,
						className: "min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#04120C] font-semibold text-sm cursor-pointer",
						children: copy.tools.openOverlayPreview
					})
				]
			})
		]
	});
};
export { ToolsView };
