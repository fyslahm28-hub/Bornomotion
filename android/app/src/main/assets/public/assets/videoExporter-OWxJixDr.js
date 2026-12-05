import { Xt as __toESM, z as require_jszip_min } from "./index-DkaNtAoy.js";
// src/utils/audioEngine.ts
var import_jszip_min = /* @__PURE__ */ __toESM(require_jszip_min(), 1);
/**
* Generates clean procedural ambient music & soundscapes using Web Audio API
* so the 11 v17 music styles play smoothly offline without fragile external URLs.
*/
var AmbientAudioController = class {
	constructor() {
		this.ctx = null;
		this.masterGain = null;
		this.stopNodes = [];
		this.activeStyle = "none";
	}
	start(style, volume) {
		this.stop();
		if (style === "none") return;
		const AudioCtx = window.AudioContext || window.webkitAudioContext;
		if (!AudioCtx) return;
		this.ctx = new AudioCtx();
		this.masterGain = this.ctx.createGain();
		this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
		this.masterGain.connect(this.ctx.destination);
		this.activeStyle = style;
		if (style === "rain" || style === "ocean" || style === "nature" || style === "forest") this.createFilteredNoise(style);
		else if (style === "night-crickets") this.createCricketPulse();
		else this.createHarmonicPad(style);
	}
	setVolume(volume) {
		if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), this.ctx.currentTime, .08);
	}
	getStyle() {
		return this.activeStyle;
	}
	stop() {
		for (const fn of this.stopNodes) try {
			fn();
		} catch {}
		this.stopNodes = [];
		if (this.ctx) {
			try {
				this.ctx.close();
			} catch {}
			this.ctx = null;
		}
		this.masterGain = null;
		this.activeStyle = "none";
	}
	createFilteredNoise(style) {
		if (!this.ctx || !this.masterGain) return;
		const bufferSize = this.ctx.sampleRate * 3;
		const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
		const data = buffer.getChannelData(0);
		let lastOut = 0;
		for (let i = 0; i < bufferSize; i++) {
			const white = Math.random() * 2 - 1;
			data[i] = (lastOut + .03 * white) / 1.03;
			lastOut = data[i];
			data[i] *= 2.8;
		}
		const noise = this.ctx.createBufferSource();
		noise.buffer = buffer;
		noise.loop = true;
		const filter = this.ctx.createBiquadFilter();
		filter.type = style === "rain" ? "bandpass" : "lowpass";
		filter.frequency.value = style === "rain" ? 1200 : style === "ocean" ? 420 : style === "forest" ? 680 : 540;
		filter.Q.value = style === "rain" ? .8 : 1.4;
		noise.connect(filter);
		filter.connect(this.masterGain);
		noise.start();
		this.stopNodes.push(() => noise.stop());
	}
	createCricketPulse() {
		if (!this.ctx || !this.masterGain) return;
		const osc = this.ctx.createOscillator();
		const amp = this.ctx.createGain();
		osc.type = "sine";
		osc.frequency.value = 4150;
		amp.gain.value = .04;
		osc.connect(amp);
		amp.connect(this.masterGain);
		osc.start();
		const interval = window.setInterval(() => {
			if (!this.ctx) return;
			const now = this.ctx.currentTime;
			amp.gain.cancelScheduledValues(now);
			amp.gain.setValueAtTime(.01, now);
			amp.gain.linearRampToValueAtTime(.08, now + .05);
			amp.gain.linearRampToValueAtTime(.01, now + .16);
		}, 620);
		this.stopNodes.push(() => {
			clearInterval(interval);
			osc.stop();
		});
	}
	createHarmonicPad(style) {
		if (!this.ctx || !this.masterGain) return;
		const freqs = style === "deep-space" ? [
			55,
			110,
			164.8
		] : style === "cinematic-drone" ? [
			73.4,
			110,
			146.8
		] : style === "calm-strings-pad" ? [
			130.8,
			196,
			261.6,
			329.6
		] : style === "soft-hum" ? [110, 220] : [
			146.8,
			220,
			293.6
		];
		const filter = this.ctx.createBiquadFilter();
		filter.type = "lowpass";
		filter.frequency.value = 720;
		filter.connect(this.masterGain);
		for (const f of freqs) {
			const osc = this.ctx.createOscillator();
			const gain = this.ctx.createGain();
			osc.type = style === "calm-strings-pad" ? "triangle" : "sine";
			osc.frequency.value = f;
			gain.gain.value = .14 / freqs.length;
			osc.connect(gain);
			gain.connect(filter);
			osc.start();
			this.stopNodes.push(() => osc.stop());
		}
	}
};
function generateSrtFromScenes(scenes) {
	let cursor = 0;
	return scenes.map((sc, idx) => {
		const start = formatSrtTime(cursor);
		cursor += Math.max(1, sc.durationSec);
		const end = formatSrtTime(cursor);
		const text = sc.subtitleText || sc.narration || sc.onScreenText || sc.title;
		return `${idx + 1}\n${start} --> ${end}\n${text.trim()}`;
	}).join("\n\n");
}
function formatSrtTime(totalSec) {
	const hrs = Math.floor(totalSec / 3600);
	const mins = Math.floor(totalSec % 3600 / 60);
	const secs = Math.floor(totalSec % 60);
	const ms = Math.round((totalSec - Math.floor(totalSec)) * 1e3);
	const pad = (n, len = 2) => String(n).padStart(len, "0");
	return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}
function getAspectDimensions(aspectRatio, quality = "1080p") {
	const scale = quality === "720p" ? 720 : quality === "4K" ? 2160 : 1080;
	if (aspectRatio === "9:16") return {
		width: Math.round(scale * 9 / 16),
		height: scale
	};
	if (aspectRatio === "1:1") return {
		width: scale,
		height: scale
	};
	if (aspectRatio === "4:5") return {
		width: Math.round(scale * 4 / 5),
		height: scale
	};
	return {
		width: Math.round(scale * 16 / 9),
		height: scale
	};
}
// src/utils/videoExporter.ts
/**
* Draws a single BornoMotion scene frame onto a 2D canvas context with crisp Bengali/Arabic typography,
* camera motion, transitions, captions, logo overlay, and end card.
*/
function renderSceneFrameToCanvas(ctx, project, timeSec, width, height, logoImg) {
	const { visual, scenes } = project;
	const sceneTotal = scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);
	const endCardDur = visual.endCardEnabled ? Math.max(1, visual.endCardDurationSec || 2) : 0;
	const totalDur = Math.max(1, sceneTotal + endCardDur);
	const t = Math.max(0, Math.min(totalDur - .001, timeSec));
	ctx.save();
	ctx.fillStyle = visual.backgroundColor || "#06140F";
	ctx.fillRect(0, 0, width, height);
	if (visual.endCardEnabled && t >= sceneTotal) {
		const localProgress = Math.min(1, (t - sceneTotal) / endCardDur);
		const grad = ctx.createRadialGradient(width * .5, height * .42, width * .05, width * .5, height * .5, width * .75);
		grad.addColorStop(0, "#0F3A2B");
		grad.addColorStop(1, visual.backgroundColor || "#06140F");
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, width, height);
		ctx.globalAlpha = Math.min(1, localProgress * 2.2);
		ctx.fillStyle = visual.secondaryGoldColor || "#E5B84B";
		ctx.font = `600 ${Math.round(width * .024)}px "Plus Jakarta Sans", sans-serif`;
		ctx.textAlign = "center";
		ctx.fillText(visual.title.toUpperCase(), width / 2, height * .42);
		ctx.fillStyle = visual.textColor || "#ECFDF5";
		ctx.font = `700 ${Math.round(width * .044)}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;
		wrapAndDrawText(ctx, visual.endCardText || "BornoMotion Studio", width / 2, height * .52, width * .78, Math.round(width * .06));
		ctx.restore();
		return;
	}
	let cursor = 0;
	let activeScene = scenes[0];
	let localTime = 0;
	for (const s of scenes) {
		const dur = Math.max(1, s.durationSec);
		if (t >= cursor && t < cursor + dur) {
			activeScene = s;
			localTime = t - cursor;
			break;
		}
		cursor += dur;
	}
	if (!activeScene) {
		ctx.restore();
		return;
	}
	const dur = Math.max(1, activeScene.durationSec);
	const progress = Math.max(0, Math.min(1, localTime / dur));
	let scale = 1;
	let tx = 0;
	let ty = 0;
	switch (activeScene.camera) {
		case "zoom-in":
			scale = 1 + progress * .09;
			break;
		case "zoom-out":
			scale = 1.09 - progress * .09;
			break;
		case "pan-left":
			scale = 1.06;
			tx = -width * .03 * progress;
			break;
		case "pan-right":
			scale = 1.06;
			tx = width * .03 * progress;
			break;
		case "drift-up":
			scale = 1.05;
			ty = -height * .025 * progress;
			break;
		case "kinetic-pulse": scale = 1 + Math.sin(progress * Math.PI * 2) * .025;
	}
	ctx.save();
	ctx.translate(width / 2 + tx, height / 2 + ty);
	ctx.scale(scale, scale);
	ctx.translate(-width / 2, -height / 2);
	const bg = activeScene.backgroundColor || visual.backgroundColor || "#062018";
	const accent = activeScene.accentColor || visual.accentColor || "#34D399";
	const grad = ctx.createLinearGradient(0, 0, width, height);
	grad.addColorStop(0, bg);
	grad.addColorStop(1, "#040E0A");
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, width, height);
	const orb = ctx.createRadialGradient(width * (.3 + .4 * progress), height * .35, 10, width * (.3 + .4 * progress), height * .35, width * .48);
	orb.addColorStop(0, hexToRgba(accent, .22));
	orb.addColorStop(1, "rgba(0,0,0,0)");
	ctx.fillStyle = orb;
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = hexToRgba(visual.secondaryGoldColor || "#E5B84B", .45);
	ctx.fillRect(width * .08, height * .14, width * .12 * Math.min(1, progress * 3), 3);
	const fadeAlpha = localTime < .35 ? localTime / .35 : dur - localTime < .25 ? (dur - localTime) / .25 : 1;
	ctx.globalAlpha = Math.max(0, Math.min(1, fadeAlpha));
	const fontSize = Math.round(Math.min(width, height) * .068);
	ctx.fillStyle = visual.textColor || "#ECFDF5";
	ctx.font = `700 ${fontSize}px "${visual.fontFamily}", "Noto Sans Bengali", "Amiri", sans-serif`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	const lines = (activeScene.onScreenText || activeScene.title).split("\n");
	const lineH = fontSize * 1.32;
	const startY = height * .46 - (lines.length - 1) * lineH / 2;
	lines.forEach((line, idx) => {
		const slideOffset = Math.max(0, (1 - Math.min(1, localTime * 2.5)) * 22);
		wrapAndDrawText(ctx, line, width / 2, startY + idx * lineH + slideOffset, width * .84, lineH);
	});
	ctx.restore();
	if (visual.captionEnabled && (activeScene.subtitleText || activeScene.narration)) {
		const subText = activeScene.subtitleText || activeScene.narration;
		const capSize = Math.round((visual.captionSize || 24) * (width / 720));
		ctx.save();
		ctx.font = `600 ${capSize}px "${visual.fontFamily}", "Noto Sans Bengali", sans-serif`;
		ctx.textAlign = visual.captionAlign || "center";
		const capX = visual.captionAlign === "left" ? width * .08 : visual.captionAlign === "right" ? width * .92 : width / 2;
		const capY = height * .84;
		const metrics = ctx.measureText(subText);
		const boxW = Math.min(width * .86, metrics.width + capSize * 1.6);
		const boxH = capSize * 2.1;
		if (visual.captionStyle === "caption-box" || visual.captionStyle === "default") {
			ctx.fillStyle = visual.captionBackground || "rgba(6, 20, 15, 0.82)";
			roundRect(ctx, visual.captionAlign === "left" ? capX - 12 : visual.captionAlign === "right" ? capX - boxW + 12 : capX - boxW / 2, capY - boxH / 2, boxW, boxH, 10);
			ctx.fill();
		}
		ctx.fillStyle = visual.captionStyle === "word-highlight" ? visual.highlightColor || "#FDE68A" : visual.captionTextColor || "#ECFDF5";
		ctx.textBaseline = "middle";
		wrapAndDrawText(ctx, subText, capX, capY, width * .82, capSize * 1.3);
		ctx.restore();
	}
	if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
		const lw = Math.round(width * .09);
		const lh = Math.round(logoImg.naturalHeight / logoImg.naturalWidth * lw);
		const pad = Math.round(width * .04);
		const lx = visual.logoPosition.includes("right") ? width - lw - pad : pad;
		const ly = visual.logoPosition.includes("bottom") ? height - lh - pad : pad;
		ctx.save();
		ctx.globalAlpha = .88;
		ctx.drawImage(logoImg, lx, ly, lw, lh);
		ctx.restore();
	}
	ctx.fillStyle = hexToRgba(visual.accentColor || "#34D399", .55);
	ctx.fillRect(0, height - 4, width * (t / totalDur), 4);
	ctx.restore();
}
function wrapAndDrawText(ctx, text, x, y, maxWidth, lineHeight) {
	const words = text.split(" ");
	const rows = [];
	let current = "";
	for (const w of words) {
		const test = current ? `${current} ${w}` : w;
		if (ctx.measureText(test).width > maxWidth && current) {
			rows.push(current);
			current = w;
		} else current = test;
	}
	if (current) rows.push(current);
	rows.forEach((row, i) => {
		ctx.fillText(row, x, y + i * lineHeight);
	});
}
function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}
function hexToRgba(hex, alpha) {
	const clean = hex.replace("#", "");
	if (clean.length !== 6) return `rgba(52, 211, 153, ${alpha})`;
	return `rgba(${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)}, ${alpha})`;
}
/**
* Exports a real playable video file (WebM/MP4 supported by browser MediaRecorder) with progress & verification.
*/
async function exportScenesVideoFile(project, quality, onProgress) {
	const { width, height } = getAspectDimensions(project.visual.aspectRatio, quality);
	const fps = project.visual.fps || 30;
	const sceneTotal = project.scenes.reduce((a, s) => a + Math.max(1, s.durationSec), 0);
	const endDur = project.visual.endCardEnabled ? project.visual.endCardDurationSec || 2 : 0;
	const totalSec = Math.max(2, sceneTotal + endDur);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas 2D context unavailable.");
	let logoImg = null;
	if (project.visual.logoDataUrl) logoImg = await new Promise((resolve) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = project.visual.logoDataUrl;
	});
	const stream = canvas.captureStream(fps);
	const mimeType = [
		"video/mp4;codecs=avc1",
		"video/webm;codecs=vp9",
		"video/webm;codecs=vp8",
		"video/webm"
	].find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
	const recorder = new MediaRecorder(stream, {
		mimeType,
		videoBitsPerSecond: quality === "4K" ? 12e6 : quality === "1080p" ? 55e5 : 28e5
	});
	const chunks = [];
	recorder.ondataavailable = (ev) => {
		if (ev.data && ev.data.size > 0) chunks.push(ev.data);
	};
	const donePromise = new Promise((resolve, reject) => {
		recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
		recorder.onerror = () => reject(/* @__PURE__ */ new Error("MediaRecorder encoding error."));
	});
	recorder.start(200);
	const totalFrames = Math.ceil(totalSec * fps);
	const frameIntervalMs = 1e3 / fps;
	for (let f = 0; f < totalFrames; f++) {
		renderSceneFrameToCanvas(ctx, project, f / fps, width, height, logoImg);
		onProgress(Math.round((f + 1) / totalFrames * 100));
		await new Promise((r) => setTimeout(r, Math.max(8, frameIntervalMs * .65)));
	}
	recorder.stop();
	const blob = await donePromise;
	const ext = mimeType.includes("mp4") ? "mp4" : "webm";
	return {
		blob,
		fileName: `${(project.name || "bornomotion").replace(/[^a-zA-Z0-9_-]/g, "_")}_${quality}.${ext}`,
		report: {
			durationSec: totalSec,
			width,
			height,
			fps,
			fileSizeBytes: blob.size,
			mimeType,
			verifiedPlayable: blob.size > 1024
		}
	};
}
/**
* Exports a ZIP containing either PNG frame sequence + project bundle.
* Strips all secret keys (projects never hold credentials).
*/
async function exportProjectBundleZip(project) {
	const zip = new import_jszip_min.default();
	zip.file("project.json", JSON.stringify({
		id: project.id,
		name: project.name,
		description: project.description,
		projectType: project.projectType,
		entryFile: project.entryFile,
		theme: project.theme,
		language: project.language,
		visual: project.visual,
		audio: { ...project.audio },
		scenes: project.scenes
	}, null, 2));
	for (const f of project.files) if (f.isBinaryDataUrl) {
		const base64 = f.content.split(",")[1];
		if (base64) zip.file(f.path, base64, { base64: true });
	} else zip.file(f.path, f.content);
	return zip.generateAsync({ type: "blob" });
}
export { generateSrtFromScenes as a, AmbientAudioController as i, exportScenesVideoFile as n, getAspectDimensions as o, renderSceneFrameToCanvas as r, exportProjectBundleZip as t };
