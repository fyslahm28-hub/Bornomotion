import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectFromTaskPlan,
  classifyStudioTurnIntent,
} from '../server/orchestrator.ts';
import type { AgentTaskPlan } from '../src/types/bornomotion.ts';

describe('Studio Conversational Intent Classifier', () => {
  it('detects casual/brainstorming messages as chat intent', () => {
    assert.equal(classifyStudioTurnIntent('হ্যালো কেমন আছ?', false), 'chat');
    assert.equal(classifyStudioTurnIntent('কিভাবে ভালো ইউটিউব শর্টস বানানো যায়?', false), 'chat');
    assert.equal(classifyStudioTurnIntent('Give me 3 video ideas for Ramadan', false), 'chat');
    assert.equal(classifyStudioTurnIntent('Hello', true), 'chat');
  });

  it('detects direct creation requests in Bengali and English as create intent', () => {
    assert.equal(
      classifyStudioTurnIntent('একটা মজার বিড়াল ও ছেলের ৩০ সেকেন্ডের ভিডিও বানাও', false),
      'create',
    );
    assert.equal(
      classifyStudioTurnIntent('Make a 30s motivational reel in Bengali', false),
      'create',
    );
    assert.equal(
      classifyStudioTurnIntent('নতুন ভিডিও তৈরি করে দাও ইসলামিক দোয়া নিয়ে', true),
      'create',
    );
  });

  it('detects targeted refinement instructions when an active preview exists', () => {
    assert.equal(classifyStudioTurnIntent('ভিডিওর রঙটা একটু বদলাও', true), 'edit');
    assert.equal(classifyStudioTurnIntent('Make the captions bigger and change music', true), 'edit');
    // Without active preview, edit cues fall back cleanly to create
    assert.equal(classifyStudioTurnIntent('Change colors and make a calm video about nature', false), 'create');
  });
});

describe('buildProjectFromTaskPlan', () => {
  it('constructs a complete BornoProject with checkpoint and resolved visual/audio defaults', () => {
    const mockPlan: AgentTaskPlan = {
      taskId: 'task-test',
      topic: 'একটি মজার বিড়ালের গল্প',
      summary: 'A short 2-scene Bengali comedy story',
      estimatedDurationSec: 12,
      aspectRatio: '9:16',
      language: 'Bengali',
      theme: 'Story',
      skillId: 'foysal-ultra-fusion',
      resolvedMusicStyle: 'ambient-pad',
      resolvedNarrationProvider: 'none',
      resolvedSubtitlesEnabled: true,
      steps: [],
      proposedScenes: [
        {
          id: 'sc-1',
          title: 'শুরু',
          durationSec: 6,
          narration: 'একদিন একটি দুষ্টু বিড়াল ঘরে ঢুকল।',
          onScreenText: 'দুষ্টু বিড়াল!',
          subtitleText: 'একদিন একটি দুষ্টু বিড়াল ঘরে ঢুকল।',
          camera: 'zoom-in',
          visualPrompt: 'Cartoon boy surprised looking at cat',
          backgroundType: 'gradient',
          backgroundColor: '#062018',
          accentColor: '#34D399',
          transition: 'fade',
        },
        {
          id: 'sc-2',
          title: 'শেষ',
          durationSec: 6,
          narration: 'বিড়ালটি মাছ নিয়ে দৌড়ে পালাল।',
          onScreenText: 'মাছ নিয়ে দৌড়!',
          subtitleText: 'বিড়ালটি মাছ নিয়ে দৌড়ে পালাল।',
          camera: 'pan-right',
          visualPrompt: 'Cat running playfully',
          backgroundType: 'gradient',
          backgroundColor: '#0B1F18',
          accentColor: '#E5B84B',
          transition: 'fade',
        },
      ],
    };

    const project = buildProjectFromTaskPlan(mockPlan);
    assert.equal(project.projectType, 'bornomotion-scenes');
    assert.equal(project.scenes.length, 2);
    assert.equal(project.visual.aspectRatio, '9:16');
    assert.equal(project.audio.musicStyle, 'ambient-pad');
    assert.equal(project.checkpoints.length, 1);
  });
});

describe('Server Studio Stream & Mobile Create Page Layout Architecture', () => {
  it('uses res.on("close") with !res.writableEnded check in server.ts so Node 22 req body close does not drop final stream frames', async () => {
    const fs = await import('node:fs');
    const serverCode = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');

    assert.ok(
      serverCode.includes("res.on('close'"),
      'server.ts must attach close listener to res instead of req',
    );
    assert.ok(
      serverCode.includes('!res.writableEnded'),
      'server.ts must check !res.writableEnded before marking clientDisconnected',
    );
    assert.ok(
      serverCode.includes("type: 'open'"),
      'server.ts must emit an immediate open frame to flush headers',
    );
    assert.ok(
      serverCode.includes("type: 'heartbeat'"),
      'server.ts must emit periodic heartbeat frames for long-running generations',
    );
    assert.ok(
      serverCode.includes("'/api/agent/studio-job/:requestId'"),
      'server.ts must expose idempotent job recovery endpoint /api/agent/studio-job/:requestId',
    );
  });

  it('orders Live Video Preview above AI Chat on mobile and decouples conversational chat errors from Live Preview in CreateView.tsx', async () => {
    const fs = await import('node:fs');
    const createViewCode = fs.readFileSync(
      new URL('../src/components/CreateView.tsx', import.meta.url),
      'utf8',
    );
    const previewPlayerCode = fs.readFileSync(
      new URL('../src/components/LiveVideoPreviewPlayer.tsx', import.meta.url),
      'utf8',
    );

    const previewPos = createViewCode.indexOf('<LiveVideoPreviewPlayer');
    const chatPos = createViewCode.indexOf('<CreateStudioChat');
    const settingsPos = createViewCode.indexOf('<CreateStudioSettings');

    assert.ok(previewPos !== -1 && chatPos !== -1 && settingsPos !== -1);
    assert.ok(
      previewPos < chatPos,
      'LiveVideoPreviewPlayer must appear before CreateStudioChat in DOM order for mobile viewports',
    );
    assert.ok(
      chatPos < settingsPos,
      'CreateStudioChat must appear before CreateStudioSettings in DOM order',
    );
    assert.ok(
      createViewCode.includes('order-1 lg:order-2') &&
        createViewCode.includes('order-2 lg:order-1'),
      'Mobile order classes must place Live Preview first (order-1) and AI Chat second (order-2) while preserving desktop 2-column order',
    );
    assert.ok(
      createViewCode.includes('if (isVideoProductionTurn())'),
      'CreateView must only put LiveVideoPreviewPlayer into generating/error states for video production turns (create/edit), not chat turns',
    );
    assert.ok(
      previewPlayerCode.includes('isError && hasPlayableVideo'),
      'LiveVideoPreviewPlayer must preserve existing playable video when a non-fatal error occurs',
    );
  });
});

