import type {
  AppSettings,
  BornoProject,
  ProjectTemplate,
  ProviderConfig,
} from '../src/types/bornomotion.ts';

export const DEFAULT_PROVIDERS: ProviderConfig[] = [
  {
    id: 'gemini-server',
    name: 'Gemini (সার্ভার-নিয়ন্ত্রিত)',
    protocol: 'gemini-native',
    baseUrl: 'https://generativelanguage.googleapis.com',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    modelId: 'gemini-4-hydrogen',
    availableModels: [
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-4-argon',
    ],
    enabled: true,
    priority: 1,
    isServerManaged: true,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: true,
      contextLength: 1000000,
      maxOutput: 65536,
    },
    health: 'unknown',
    quotaNote: 'Managed server-side via environment secret.',
  },
  {
    id: 'freemodel',
    name: 'FreeModel',
    protocol: 'openai-compatible',
    baseUrl: 'https://freemodel.in/v1',
    docsUrl: 'https://freemodel.in/docs',
    modelId: 'claude-haiku-5.5',
    availableModels: [
      'claude-haiku-5.5',
      'gpt-6-luna',
      'gpt-6.2-astra',
      'glm-5.3-flash',
      'deepseek-v4.1-flash-1017',
    ],
    enabled: false,
    priority: 2,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 32768,
      maxOutput: 8192,
    },
    health: 'unknown',
    quotaNote: 'Verify active free quota and model catalog via freemodel.in/docs.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai/docs',
    modelId: 'google/gemma-4-31b-it:free',
    availableModels: [],
    enabled: false,
    priority: 3,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 16384,
    },
    health: 'unknown',
    quotaNote: 'Supports live GET /models discovery.',
  },
  {
    id: 'llmsrelay',
    name: 'LLMsRelay',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.llmsrelay.com/v1',
    docsUrl: 'https://llmsrelay.com/docs/api-reference/overview/',
    modelId: 'gpt-4o-mini',
    availableModels: [],
    enabled: false,
    priority: 4,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 16384,
    },
    health: 'unknown',
  },
  {
    id: 'groq',
    name: 'Groq',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    docsUrl: 'https://console.groq.com/docs/api-reference',
    modelId: 'llama-3.3-70b-versatile',
    availableModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    enabled: false,
    priority: 5,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 131072,
      maxOutput: 8192,
    },
    health: 'unknown',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com',
    docsUrl: 'https://api-docs.deepseek.com/',
    modelId: 'deepseek-chat',
    availableModels: ['deepseek-chat', 'deepseek-reasoner'],
    enabled: false,
    priority: 6,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 65536,
      maxOutput: 8192,
    },
    health: 'unknown',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.mistral.ai/v1',
    docsUrl: 'https://docs.mistral.ai/api',
    modelId: 'mistral-small-latest',
    availableModels: ['mistral-small-latest', 'codestral-latest'],
    enabled: false,
    priority: 7,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 16384,
    },
    health: 'unknown',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    protocol: 'anthropic-compatible',
    baseUrl: 'https://api.anthropic.com/v1',
    docsUrl: 'https://platform.claude.com/docs/en/api/overview',
    apiVersion: '2023-06-01',
    modelId: 'claude-sonnet-4-20250514',
    availableModels: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-latest'],
    enabled: false,
    priority: 8,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: false,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 200000,
      maxOutput: 8192,
    },
    health: 'unknown',
  },
  {
    id: 'zai',
    name: 'Z.ai',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.z.ai/api/paas/v4',
    docsUrl: 'https://docs.z.ai/',
    modelId: 'glm-4.5',
    availableModels: [],
    enabled: false,
    priority: 9,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 8192,
    },
    health: 'unknown',
  },
  {
    id: 'dahl',
    name: 'Dahl',
    protocol: 'openai-compatible',
    baseUrl: 'https://inference.dahl.global/v1',
    docsUrl: 'https://inference.dahl.global/docs/api/',
    modelId: 'default',
    availableModels: [],
    enabled: false,
    priority: 10,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 32768,
      maxOutput: 4096,
    },
    health: 'unknown',
  },
  {
    id: 'aihubmix',
    name: 'AIHubMix',
    protocol: 'openai-compatible',
    baseUrl: 'https://aihubmix.com/v1',
    docsUrl: 'https://aihubmix.com/developers',
    modelId: 'gpt-4o-mini',
    availableModels: [],
    enabled: false,
    priority: 11,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: true,
      reasoning: false,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 16384,
    },
    health: 'unknown',
  },
  {
    id: 'agentrouter',
    name: 'AgentRouter',
    protocol: 'openai-compatible',
    baseUrl: 'https://api.agentrouter.to/v1',
    docsUrl: 'https://docs.agentrouter.to/integrations/http-api',
    modelId: 'auto',
    availableModels: [],
    enabled: false,
    priority: 12,
    keyPool: [],
    capabilities: {
      text: true,
      vision: false,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 128000,
      maxOutput: 8192,
    },
    health: 'unknown',
    quotaNote: 'Official docs use api.agentrouter.to (v17 source string had agentrouter.org).',
  },
  {
    id: 'xpiki',
    name: 'XPIKI',
    protocol: 'anthropic-compatible',
    baseUrl: 'https://api.xpiki.com/v1',
    docsUrl: 'https://api.xpiki.com/key',
    modelId: 'claude-sonnet-5-5',
    availableModels: [
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-fable-5-1',
      'claude-haiku-5-5',
      'claude-sonnet-5',
      'claude-opus-5',
      'claude-fable-5',
      'claude-opus-4-8',
      'claude-opus-4-7',
      'claude-opus-4-6',
      'claude-sonnet-4-6',
      'claude-haiku-4-5',
    ],
    enabled: false,
    priority: 13,
    keyPool: [],
    capabilities: {
      text: true,
      vision: true,
      toolCalling: true,
      jsonOutput: true,
      reasoning: true,
      imageAudioVideo: false,
      contextLength: 1000000,
      maxOutput: 64000,
    },
    health: 'unknown',
    quotaNote:
      'Third-party gateway (not official Anthropic). Keys carry a short seller warranty; check usage and expiry at api.xpiki.com/key. Supports live GET /models discovery.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  uiLanguage: 'bn',
  preferredBengaliFont: 'Noto Sans Bengali',
  autoRepairOnImportError: true,
  failoverEnabled: true,
  primaryProviderId: 'gemini-server',
  lastUsedProviderId: 'gemini-server',
};

export const BUILTIN_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl-bengali-story',
    name: 'Bengali Kinetic Story',
    nameBn: 'বাংলা কাইনেটিক গল্প',
    description: 'Vertical 9:16 poetic Bengali storytelling with smooth camera motion and gold accents.',
    descriptionBn: 'স্মুথ ক্যামেরা মোশন ও গোল্ড অ্যাকসেন্টসহ ৯:১৬ বাংলা গল্পের ভিডিও।',
    theme: 'Story',
    aspectRatio: '9:16',
    projectType: 'bornomotion-scenes',
    entryFile: 'project.json',
    visual: {
      title: 'বাংলার আলোর গল্প',
      topic: 'Bengali Storytelling & Motivation',
      aspectRatio: '9:16',
      fps: 30,
      primaryColor: '#10B981',
      secondaryGoldColor: '#E5B84B',
      backgroundColor: '#06140F',
      textColor: '#ECFDF5',
      accentColor: '#34D399',
      highlightColor: '#FDE68A',
      autoColorPalette: false,
      captionEnabled: true,
      captionSize: 28,
      captionBackground: 'rgba(6, 20, 15, 0.82)',
      captionTextColor: '#ECFDF5',
      captionStyle: 'word-highlight',
      captionAlign: 'center',
      endCardEnabled: true,
      endCardText: 'BornoMotion Studio দিয়ে তৈরি',
      endCardDurationSec: 2.5,
      logoPosition: 'top-right',
      fontFamily: 'Hind Siliguri',
    },
    audio: {
      narrationProvider: 'none',
      voiceId: '',
      voiceModel: '',
      musicStyle: 'ambient-pad',
      musicVolume: 0.35,
      sfxVolume: 0.5,
      autoSfx: true,
      fadeOutEnabled: true,
      fadeStartSec: 2,
    },
    scenes: [
      {
        id: 'sc-1',
        title: 'সূচনা — ভোরের আলো',
        durationSec: 4,
        narration: 'প্রতিটি বড় পরিবর্তনের শুরু হয় একটি ছোট ভাবনা থেকে।',
        onScreenText: 'একটি ছোট ভাবনা\nবদলে দিতে পারে আগামী',
        subtitleText: 'প্রতিটি বড় পরিবর্তনের শুরু হয় একটি ছোট ভাবনা থেকে।',
        camera: 'zoom-in',
        visualPrompt: 'Deep emerald dawn horizon with golden light rays',
        backgroundType: 'gradient',
        backgroundColor: '#062018',
        accentColor: '#E5B84B',
        transition: 'fade',
      },
      {
        id: 'sc-2',
        title: 'মূল বার্তা — কোড ও কল্পনা',
        durationSec: 5,
        narration: 'যখন কোড আর কল্পনা একসাথে মিশে যায়, তখন তৈরি হয় জীবন্ত গল্প।',
        onScreenText: 'কোড + কল্পনা\n= জীবন্ত মোশন',
        subtitleText: 'যখন কোড আর কল্পনা একসাথে মিশে যায়, তখন তৈরি হয় জীবন্ত গল্প।',
        camera: 'pan-right',
        visualPrompt: 'Kinetic Bengali typography over emerald dark canvas',
        backgroundType: 'gradient',
        backgroundColor: '#0A291F',
        accentColor: '#34D399',
        transition: 'slide',
      },
      {
        id: 'sc-3',
        title: 'সমাপ্তি — শুরু করুন আজই',
        durationSec: 4,
        narration: 'আজই আপনার প্রথম গল্পটি তৈরি করুন BornoMotion-এ।',
        onScreenText: 'আপনার গল্প\nশুরু হোক এখান থেকেই',
        subtitleText: 'আজই আপনার প্রথম গল্পটি তৈরি করুন BornoMotion-এ।',
        camera: 'zoom-out',
        visualPrompt: 'Minimalist emerald and gold closing frame',
        backgroundType: 'gradient',
        backgroundColor: '#05150F',
        accentColor: '#E5B84B',
        transition: 'fade',
      },
    ],
    files: [],
  },
  {
    id: 'tpl-remotion-motion',
    name: 'Remotion Code Composition',
    nameBn: 'রিমোশন কোড কম্পোজিশন',
    description: 'Editable TSX Remotion-compatible composition running directly in the frame-accurate preview sandbox.',
    descriptionBn: 'সরাসরি প্রিভিউ স্যান্ডবক্সে চলা এডিটেবল TSX রিমোশন কম্পোজিশন।',
    theme: 'Tech',
    aspectRatio: '16:9',
    projectType: 'remotion',
    entryFile: 'src/Composition.tsx',
    visual: {
      title: 'Remotion Motion Card',
      topic: 'Code-to-Video Remotion Demo',
      aspectRatio: '16:9',
      fps: 30,
      primaryColor: '#10B981',
      secondaryGoldColor: '#E5B84B',
      backgroundColor: '#06140F',
      textColor: '#ECFDF5',
      accentColor: '#34D399',
      highlightColor: '#FDE68A',
      autoColorPalette: false,
      captionEnabled: false,
      captionSize: 24,
      captionBackground: 'rgba(6, 20, 15, 0.8)',
      captionTextColor: '#ECFDF5',
      captionStyle: 'caption-box',
      captionAlign: 'center',
      endCardEnabled: false,
      endCardText: 'Rendered with BornoMotion',
      endCardDurationSec: 2,
      logoPosition: 'top-right',
      fontFamily: 'Noto Sans Bengali',
    },
    audio: {
      narrationProvider: 'none',
      voiceId: '',
      voiceModel: '',
      musicStyle: 'cinematic-drone',
      musicVolume: 0.25,
      sfxVolume: 0.4,
      autoSfx: false,
      fadeOutEnabled: true,
      fadeStartSec: 1.5,
    },
    scenes: [],
    files: [
      {
        path: 'package.json',
        language: 'json',
        content: JSON.stringify(
          {
            name: 'bornomotion-remotion-demo',
            version: '1.0.0',
            dependencies: {
              react: '^19.0.0',
              remotion: '^4.0.0',
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'src/Composition.tsx',
        language: 'tsx',
        content: `import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';

export const VideoConfig = {
  id: 'BornoMotionCard',
  width: 1280,
  height: 720,
  fps: 30,
  durationInFrames: 180,
};

export const MyComposition: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const titleScale = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const subtitleOpacity = interpolate(frame, [20, 50], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const barWidth = interpolate(frame, [0, durationInFrames], [0, 100]);
  const glowShift = Math.sin(frame / 18) * 28;

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 25% 25%, #0F3A2B 0%, #06140F 72%)',
        color: '#ECFDF5',
        fontFamily: "'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif",
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '72px',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          right: -80 + glowShift,
          top: -80,
          width: 420,
          height: 420,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(229,184,75,0.22) 0%, transparent 70%)',
        }}
      />
      <div style={{ fontSize: 18, letterSpacing: '0.18em', color: '#E5B84B', textTransform: 'uppercase', marginBottom: 18 }}>
        BornoMotion Code Engine
      </div>
      <h1
        style={{
          fontSize: 64,
          fontWeight: 700,
          lineHeight: 1.15,
          margin: 0,
          transform: \`scale(\${titleScale})\`,
          transformOrigin: 'left center',
        }}
      >
        কোড থেকে সরাসরি ভিডিও
      </h1>
      <p
        style={{
          fontSize: 28,
          color: '#A7F3D0',
          marginTop: 22,
          opacity: subtitleOpacity,
          maxWidth: 780,
        }}
      >
        Remotion-compatible React TSX executing inside an isolated frame-accurate sandbox.
      </p>
      <div
        style={{
          position: 'absolute',
          left: 72,
          right: 72,
          bottom: 56,
          height: 6,
          background: 'rgba(255,255,255,0.12)',
          borderRadius: 99,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: \`\${barWidth}%\`,
            height: '100%',
            background: 'linear-gradient(90deg, #34D399, #E5B84B)',
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

export default MyComposition;
`,
      },
    ],
  },
  {
    id: 'tpl-html-canvas',
    name: 'HTML5 Canvas Motion Graphics',
    nameBn: 'HTML5 ক্যানভাস মোশন গ্রাফিক্স',
    description: 'Pure HTML/CSS/Canvas geometric waveform & Bengali headline animation.',
    descriptionBn: 'HTML, CSS ও Canvas দিয়ে তৈরি জ্যামিতিক ওয়েভফর্ম ও বাংলা টাইপোগ্রাফি।',
    theme: 'Creative',
    aspectRatio: '16:9',
    projectType: 'html-css-js',
    entryFile: 'index.html',
    visual: {
      title: 'Canvas Geometric Motion',
      topic: 'HTML5 Canvas Particle & Typography',
      aspectRatio: '16:9',
      fps: 30,
      primaryColor: '#34D399',
      secondaryGoldColor: '#E5B84B',
      backgroundColor: '#04100C',
      textColor: '#ECFDF5',
      accentColor: '#10B981',
      highlightColor: '#FDE68A',
      autoColorPalette: false,
      captionEnabled: false,
      captionSize: 24,
      captionBackground: 'rgba(0,0,0,0.75)',
      captionTextColor: '#FFFFFF',
      captionStyle: 'default',
      captionAlign: 'center',
      endCardEnabled: false,
      endCardText: '',
      endCardDurationSec: 2,
      logoPosition: 'top-right',
      fontFamily: 'Anek Bangla',
    },
    audio: {
      narrationProvider: 'none',
      voiceId: '',
      voiceModel: '',
      musicStyle: 'deep-space',
      musicVolume: 0.3,
      sfxVolume: 0.4,
      autoSfx: false,
      fadeOutEnabled: true,
      fadeStartSec: 2,
    },
    scenes: [],
    files: [
      {
        path: 'index.html',
        language: 'html',
        content: `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 100vw; height: 100vh; overflow: hidden;
      background: #04100C; color: #ECFDF5;
      font-family: 'Anek Bangla', 'Noto Sans Bengali', sans-serif;
      display: flex; align-items: center; justify-content: center;
    }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    .hero {
      position: relative; z-index: 2; text-align: center; padding: 32px;
      animation: rise 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    .kicker { color: #E5B84B; font-size: 16px; letter-spacing: 0.2em; margin-bottom: 14px; }
    h1 { font-size: clamp(32px, 5vw, 68px); line-height: 1.2; font-weight: 700; }
    p { margin-top: 14px; font-size: clamp(16px, 2vw, 24px); color: #A7F3D0; }
    @keyframes rise {
      from { opacity: 0; transform: translateY(26px) scale(0.96); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  </style>
</head>
<body>
  <canvas id="stage"></canvas>
  <div class="hero">
    <div class="kicker">BORNOMOTION CANVAS</div>
    <h1>শব্দ, ছন্দ ও মোশন</h1>
    <p>HTML, CSS এবং JavaScript দিয়ে তাৎক্ষণিক ভিডিও রেন্ডার</p>
  </div>
  <script>
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
    resize(); addEventListener('resize', resize);
    let t = 0;
    function draw() {
      t += 0.025;
      ctx.fillStyle = 'rgba(4, 16, 12, 0.25)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        ctx.strokeStyle = w === 1 ? 'rgba(229, 184, 75, 0.45)' : 'rgba(52, 211, 153, 0.38)';
        ctx.lineWidth = 2.2;
        for (let x = 0; x <= canvas.width; x += 12) {
          const y = canvas.height * 0.55 + Math.sin(x * 0.008 + t + w * 1.3) * (42 + w * 18);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      requestAnimationFrame(draw);
    }
    draw();
  </script>
</body>
</html>`,
      },
    ],
  },
  {
    id: 'tpl-amiri-quote',
    name: 'Editorial Calligraphy & Quote',
    nameBn: 'ইসলামিক ও সাহিত্যিক ক্যালিগ্রাফি',
    description: 'Amiri + Tiro Bangla typography pairing for serene quote and reminder videos.',
    descriptionBn: 'আমিরি ও তিরো বাংলা ফন্টে প্রশান্তিদায়ক বাণী ও উদ্ধৃতি ভিডিও।',
    theme: 'Religious',
    aspectRatio: '9:16',
    projectType: 'bornomotion-scenes',
    entryFile: 'project.json',
    visual: {
      title: 'প্রশান্তির বাণী',
      topic: 'Serene Quote & Calligraphy',
      aspectRatio: '9:16',
      fps: 30,
      primaryColor: '#059669',
      secondaryGoldColor: '#E5B84B',
      backgroundColor: '#04120D',
      textColor: '#F0FDF4',
      accentColor: '#34D399',
      highlightColor: '#FDE68A',
      autoColorPalette: false,
      captionEnabled: true,
      captionSize: 26,
      captionBackground: 'rgba(4, 18, 13, 0.85)',
      captionTextColor: '#FDE68A',
      captionStyle: 'soft-slide-up',
      captionAlign: 'center',
      endCardEnabled: true,
      endCardText: 'ধৈর্য ও কৃতজ্ঞতায় প্রতিটি দিন শুরু হোক',
      endCardDurationSec: 3,
      logoPosition: 'top-right',
      fontFamily: 'Amiri',
    },
    audio: {
      narrationProvider: 'none',
      voiceId: '',
      voiceModel: '',
      musicStyle: 'calm-strings-pad',
      musicVolume: 0.35,
      sfxVolume: 0.3,
      autoSfx: false,
      fadeOutEnabled: true,
      fadeStartSec: 2,
    },
    scenes: [
      {
        id: 'sc-amiri-1',
        title: 'আয়াত ও বাংলা অর্থ',
        durationSec: 6,
        narration: 'নিশ্চয়ই কষ্টের সাথেই স্বস্তি রয়েছে।',
        onScreenText: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا\n\nনিশ্চয়ই কষ্টের সাথেই স্বস্তি রয়েছে',
        subtitleText: 'নিশ্চয়ই কষ্টের সাথেই স্বস্তি রয়েছে।',
        camera: 'drift-up',
        visualPrompt: 'Golden geometric crescent motif on deep emerald surface',
        backgroundType: 'gradient',
        backgroundColor: '#061D15',
        accentColor: '#E5B84B',
        transition: 'fade',
      },
      {
        id: 'sc-amiri-2',
        title: 'চিন্তা ও প্রশান্তি',
        durationSec: 5,
        narration: 'আশার আলো কখনো নিভে যায় না, শুধু ধৈর্যের সাথে অপেক্ষা করতে হয়।',
        onScreenText: 'ধৈর্য হারাবেন না\nআলো ঠিকই পথ দেখাবে',
        subtitleText: 'আশার আলো কখনো নিভে যায় না।',
        camera: 'zoom-in',
        visualPrompt: 'Soft lantern glow on dark emerald texture',
        backgroundType: 'gradient',
        backgroundColor: '#08251B',
        accentColor: '#34D399',
        transition: 'fade',
      },
    ],
    files: [],
  },
  {
    id: 'tpl-blank',
    name: 'Blank Project',
    nameBn: 'ফাঁকা প্রজেক্ট (Blank)',
    description: 'Start from an empty canvas with clean BornoMotion defaults.',
    descriptionBn: 'একদম নতুন খালি প্রজেক্ট দিয়ে শুরু করুন।',
    theme: 'Auto',
    aspectRatio: '16:9',
    projectType: 'bornomotion-scenes',
    entryFile: 'project.json',
    visual: {
      title: 'নতুন প্রজেক্ট',
      topic: '',
      aspectRatio: '16:9',
      fps: 30,
      primaryColor: '#10B981',
      secondaryGoldColor: '#E5B84B',
      backgroundColor: '#06140F',
      textColor: '#ECFDF5',
      accentColor: '#34D399',
      highlightColor: '#FDE68A',
      autoColorPalette: true,
      captionEnabled: true,
      captionSize: 24,
      captionBackground: 'rgba(6, 20, 15, 0.8)',
      captionTextColor: '#ECFDF5',
      captionStyle: 'default',
      captionAlign: 'center',
      endCardEnabled: false,
      endCardText: 'BornoMotion Studio',
      endCardDurationSec: 2,
      logoPosition: 'top-right',
      fontFamily: 'Noto Sans Bengali',
    },
    audio: {
      narrationProvider: 'none',
      voiceId: '',
      voiceModel: '',
      musicStyle: 'none',
      musicVolume: 0.3,
      sfxVolume: 0.5,
      autoSfx: false,
      fadeOutEnabled: true,
      fadeStartSec: 1.5,
    },
    scenes: [
      {
        id: 'sc-blank-1',
        title: 'Scene 1',
        durationSec: 5,
        narration: 'আপনার প্রথম দৃশ্যের বর্ণনা এখানে লিখুন।',
        onScreenText: 'নতুন দৃশ্য',
        subtitleText: 'আপনার প্রথম দৃশ্যের বর্ণনা এখানে লিখুন।',
        camera: 'zoom-in',
        visualPrompt: 'Clean emerald studio backdrop',
        backgroundType: 'gradient',
        backgroundColor: '#061E16',
        accentColor: '#34D399',
        transition: 'fade',
      },
    ],
    files: [],
  },
];

export function createSeedProject(): BornoProject {
  const tpl = BUILTIN_TEMPLATES[0];
  const now = new Date().toISOString();
  return {
    id: 'bm-proj-welcome',
    name: tpl.visual.title,
    description: tpl.descriptionBn,
    projectType: tpl.projectType,
    entryFile: tpl.entryFile,
    theme: tpl.theme,
    language: 'Bengali',
    createdAt: now,
    updatedAt: now,
    visual: structuredClone(tpl.visual),
    audio: structuredClone(tpl.audio),
    scenes: structuredClone(tpl.scenes),
    files: structuredClone(tpl.files),
    checkpoints: [
      {
        id: 'chk-init',
        createdAt: now,
        label: 'Initial Template Snapshot',
        author: 'system',
        summary: 'Created from Bengali Kinetic Story template',
        snapshot: {
          projectType: tpl.projectType,
          entryFile: tpl.entryFile,
          scenes: structuredClone(tpl.scenes),
          files: structuredClone(tpl.files),
          visual: structuredClone(tpl.visual),
          audio: structuredClone(tpl.audio),
        },
      },
    ],
    importMeta: {
      sourceType: 'template',
      detectedFramework: 'BornoMotion Scene Engine',
      isStaticContent: false,
      dependencies: {},
      warnings: [],
    },
  };
}
