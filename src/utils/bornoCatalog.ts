/**
 * Borno Motion Agent — Complete Catalog + Instructions + Normalization Helpers
 * Shared across Server (AI Agent / Orchestrator) and Client (Audio Engine, Canvas Engine, Editor).
 */
import type {
  AspectRatio,
  ContentLanguage,
  ProjectAudioSettings,
  ProjectTheme,
  ProjectVisualSettings,
  SceneItem,
} from '../types/bornomotion';
import { layoutElements, dedupeScreenText } from './sceneLayout.ts';
import { sanitizeSvg } from './sceneImages.ts';
import {
  htmlCssJsTotalDurationSec,
  isHtmlCssJsProjectJsonObject,
  normalizeHtmlCssJsProjectFiles,
  resolveHtmlCssJsEntryFile,
} from './htmlCssJsRunner.ts';

export const SFX_TYPES = [
  'whoosh', 'whoosh_soft', 'ding', 'chime', 'bell', 'drop', 'water', 'wind', 'birds', 'rain',
  'thunder', 'heartbeat', 'tick', 'pop', 'impact', 'riser', 'sparkle', 'page_flip', 'splash', 'fire',
  'success', 'glitch', 'zap', 'bubble', 'magic', 'swoosh_up', 'swoosh_down', 'camera_shutter', 'click', 'key_type',
  'paper_rustle', 'clock_tick', 'clock_chime', 'door_open', 'footsteps', 'crowd_murmur', 'water_drip', 'stream', 'ocean_waves', 'crickets',
  'owl', 'wind_chime', 'singing_bowl', 'gong', 'reverse_swell', 'stinger', 'notification', 'coin', 'error_buzz', 'applause',
  'heartbeat_fast', 'breath', 'rumble', 'sparkle_long', 'whoosh_fast', 'vine_boom', 'bruh_tone', 'record_scratch', 'airhorn', 'boing',
  'spring_boing', 'slide_whistle_up', 'slide_whistle_down', 'cartoon_slip', 'cartoon_bonk', 'cartoon_run', 'squeak_toy', 'clown_horn', 'fail_womp', 'sad_trombone',
  'dun_dun_dun', 'rimshot', 'censor_beep', 'tape_stop', 'record_rewind', 'balloon_pop', 'cork_pop', 'glass_break', 'slap_whack', 'punch_hit',
  'ufo_wobble', 'laser_pew', 'level_up', 'power_up', 'game_over', 'ka_ching', 'awkward_crickets', 'orchestral_hit', 'braam', 'sub_drop',
  'bass_drop', 'pitch_dive', 'suspense_sting', 'dramatic_hit', 'zip_zoom', 'sword_swish', 'camera_flash_click', 'ui_pop', 'ui_swipe', 'toggle_switch',
  'typing_burst', 'bead', 'air', 'leaf', 'wood', 'hush', 'custom',
] as const;

export type SfxCatalogId = (typeof SFX_TYPES)[number];

export const SFX_LABELS: Record<string, string> = {
  whoosh: 'হুশ', whoosh_soft: 'নরম হুশ', ding: 'ডিং', chime: 'চাইম', bell: 'ঘণ্টা',
  drop: 'ফোঁটা', water: 'পানি', wind: 'বাতাস', birds: 'পাখির ডাক', rain: 'বৃষ্টি',
  thunder: 'বজ্র', heartbeat: 'হৃদস্পন্দন', tick: 'টিক', pop: 'পপ', impact: 'আঘাত',
  riser: 'রাইজার', sparkle: 'ঝিলিক', page_flip: 'পাতা ওল্টানো', splash: 'ছলাৎ', fire: 'আগুন',
  success: 'সাফল্য', glitch: 'গ্লিচ', zap: 'জ্যাপ', bubble: 'বুদবুদ', magic: 'জাদু',
  swoosh_up: 'উপরে সোয়াশ', swoosh_down: 'নিচে সোয়াশ', camera_shutter: 'ক্যামেরা শাটার', click: 'ক্লিক', key_type: 'কি টাইপ',
  paper_rustle: 'কাগজের খসখস', clock_tick: 'ঘড়ির টিক', clock_chime: 'ঘড়ির ঘণ্টা', door_open: 'দরজা খোলা', footsteps: 'পায়ের শব্দ',
  crowd_murmur: 'ভিড়ের গুঞ্জন', water_drip: 'পানির ফোঁটা', stream: 'স্রোত', ocean_waves: 'সমুদ্রের ঢেউ', crickets: 'ঝিঁঝিঁ পোকা',
  owl: 'পেঁচা', wind_chime: 'বাতাসের ঘণ্টা', singing_bowl: 'গানের বাটি', gong: 'গং', reverse_swell: 'উল্টো স্ফীতি',
  stinger: 'স্টিংগার', notification: 'নোটিফিকেশন', coin: 'মুদ্রা', error_buzz: 'ভুলের বাজ', applause: 'হাততালি',
  heartbeat_fast: 'দ্রুত হৃদস্পন্দন', breath: 'শ্বাস', rumble: 'গর্জন', sparkle_long: 'দীর্ঘ ঝিলিক', whoosh_fast: 'দ্রুত হুশ',
  vine_boom: 'ভাইন বুম', bruh_tone: 'ব্রাহ টোন', record_scratch: 'রেকর্ড স্ক্র্যাচ', airhorn: 'এয়ারহর্ন', boing: 'বোইং',
  spring_boing: 'স্প্রিং বোইং', slide_whistle_up: 'স্লাইড হুইসেল ওপরে', slide_whistle_down: 'স্লাইড হুইসেল নিচে', cartoon_slip: 'কার্টুন পিছলে যাওয়া', cartoon_bonk: 'কার্টুন বঙ্ক',
  cartoon_run: 'কার্টুন দৌড়', squeak_toy: 'চিঁচিঁ খেলনা', clown_horn: 'ক্লাউন হর্ন', fail_womp: 'ব্যর্থতার সুর', sad_trombone: 'দুঃখের ট্রম্বোন',
  dun_dun_dun: 'ডান ডান ডান', rimshot: 'রিমশট', censor_beep: 'সেন্সর বিপ', tape_stop: 'টেপ থামা', record_rewind: 'রেকর্ড রিওয়াইন্ড',
  balloon_pop: 'বেলুন ফাটা', cork_pop: 'কর্ক খোলা', glass_break: 'কাচ ভাঙা', slap_whack: 'চড়', punch_hit: 'ঘুষি',
  ufo_wobble: 'ইউএফও দোলা', laser_pew: 'লেজার পিউ', level_up: 'লেভেল আপ', power_up: 'পাওয়ার আপ', game_over: 'গেম ওভার',
  ka_ching: 'ক্যাশের শব্দ', awkward_crickets: 'অস্বস্তির ঝিঁঝিঁ', orchestral_hit: 'অর্কেস্ট্রা আঘাত', braam: 'ব্রাম', sub_drop: 'সাব ড্রপ',
  bass_drop: 'বেস ড্রপ', pitch_dive: 'পিচ ডাইভ', suspense_sting: 'সাসপেন্স স্টিং', dramatic_hit: 'নাটকীয় আঘাত', zip_zoom: 'জিপ জুম',
  sword_swish: 'তলোয়ার সোয়াশ', camera_flash_click: 'ক্যামেরা ফ্ল্যাশ ক্লিক', ui_pop: 'ইউআই পপ', ui_swipe: 'ইউআই সোয়াইপ', toggle_switch: 'টগল সুইচ',
  typing_burst: 'টাইপিং ঝটকা', bead: 'পুঁতির টিক', air: 'বাতাসের হুশ', leaf: 'পাতার শিরশির', wood: 'কাঠের টোকা', hush: 'নিচু শান্ত দম', custom: 'কাস্টম সাউন্ড (এখনো নয়)',
};

export const SFX_BEDS = new Set<string>([
  'water', 'wind', 'birds', 'rain', 'heartbeat', 'fire', 'stream',
  'ocean_waves', 'crickets', 'crowd_murmur', 'wind_chime', 'heartbeat_fast', 'rumble',
]);

export const SFX_NOT_ISLAMIC = new Set<string>([
  'vine_boom', 'bruh_tone', 'record_scratch', 'airhorn', 'boing', 'spring_boing',
  'slide_whistle_up', 'slide_whistle_down', 'cartoon_slip', 'cartoon_bonk', 'cartoon_run',
  'squeak_toy', 'clown_horn', 'fail_womp', 'sad_trombone', 'dun_dun_dun', 'rimshot',
  'censor_beep', 'tape_stop', 'record_rewind', 'balloon_pop', 'cork_pop', 'glass_break',
  'slap_whack', 'punch_hit', 'ufo_wobble', 'laser_pew', 'level_up', 'power_up', 'game_over',
  'ka_ching', 'awkward_crickets', 'orchestral_hit', 'braam', 'sub_drop', 'bass_drop',
  'pitch_dive', 'suspense_sting', 'dramatic_hit',
]);

export const EL_TYPES = [
  'circle', 'ring', 'rect', 'line', 'star', 'crescent', 'text', 'counter', 'progress_bar', 'heart',
  'star5', 'cloud', 'sun', 'mosque', 'lantern', 'arrow', 'check', 'banner', 'burst', 'ripple',
  'speech_bubble', 'book', 'moon_full', 'dome', 'minaret', 'mihrab_arch', 'arch_window', 'kaaba_silhouette', 'madinah_dome_silhouette', 'tasbih',
  'rehal', 'candle', 'hands_dua', 'prayer_beads_counter', 'ornament_divider', 'arabesque_border', 'ayah_frame', 'rub_el_hizb', 'qibla_compass', 'hilal_phase',
  'prayer_clock', 'tree', 'palm_tree', 'mountain', 'bird', 'butterfly', 'flower', 'lightbulb', 'key', 'lock',
  'hourglass', 'clock', 'compass', 'globe', 'path_road', 'bridge', 'door', 'ladder', 'scale', 'puzzle',
  'gear', 'shield', 'target', 'quote_mark', 'underline_highlight', 'bracket', 'number_badge', 'subscribe_button', 'bell_icon', 'pie_chart',
  'bar_chart', 'line_chart', 'timeline', 'checklist', 'vs_split', 'icon_grid', 'step_circles', 'comparison_table', 'percentage_ring', 'callout_circle',
  'scribble_underline', 'curvy_arrow', 'sticker_label', 'lower_third_modern', 'news_ticker', 'big_number_reveal', 'rank_card', 'countdown_ring', 'stamp', 'thought_bubble',
  'spark_cross', 'zoom_lens', 'dotted_path_trace', 'arrow_loop', 'question_mark', 'exclamation_mark', 'red_x', 'green_tick_badge', 'warning_triangle', 'loading_spinner',
  'play_button', 'typing_dots', 'thumbs_up', 'trophy', 'medal', 'crown', 'rocket', 'fire_icon', 'lightning_bolt', 'magnifier',
  'coin_stack', 'map_pin', 'world_dots_map', 'chat_messages', 'notification_popup', 'phone_frame', 'browser_window', 'laptop_frame', 'polaroid_frame', 'film_strip',
  'split_screen_frame', 'stick_figure', 'face_smile', 'face_shock', 'face_think', 'face_cry', 'dots_counter',
  'hand_open', 'hammer', 'pen', 'sparkle', 'arrow_up', 'ripple_rings',
] as const;

export type ElementCatalogId = (typeof EL_TYPES)[number];

export const EL_LABELS: Record<string, string> = {
  circle: 'বৃত্ত', ring: 'বলয়', rect: 'আয়তক্ষেত্র', line: 'রেখা', star: 'আট-কোণা তারা',
  crescent: 'চাঁদ', text: 'লেখা', counter: 'কাউন্টার', progress_bar: 'প্রগ্রেস বার', heart: 'হৃদয়',
  star5: 'পাঁচ-কোণা তারা', cloud: 'মেঘ', sun: 'সূর্য', mosque: 'মসজিদ', lantern: 'ফানুস',
  arrow: 'তীর', check: 'টিক চিহ্ন', banner: 'ব্যানার', burst: 'বিস্ফোরণ তারা', ripple: 'তরঙ্গ',
  speech_bubble: 'কথার বুদবুদ', book: 'বই', moon_full: 'পূর্ণ চাঁদ', dome: 'গম্বুজ', minaret: 'মিনার',
  mihrab_arch: 'মিহরাব খিলান', arch_window: 'খিলান জানালা', kaaba_silhouette: 'কাবার ছায়া', madinah_dome_silhouette: 'মদিনার গম্বুজের ছায়া', tasbih: 'তসবিহ',
  rehal: 'রেহাল', candle: 'মোমবাতি', hands_dua: 'দুআর হাত', prayer_beads_counter: 'তসবিহ কাউন্টার', ornament_divider: 'অলংকরণ বিভাজক',
  arabesque_border: 'আরবি লতার বর্ডার', ayah_frame: 'আয়াতের ফ্রেম', rub_el_hizb: 'রুব এল হিজব', qibla_compass: 'কিবলা কম্পাস', hilal_phase: 'চাঁদের পর্যায়',
  prayer_clock: 'নামাজের ঘড়ি', tree: 'গাছ', palm_tree: 'খেজুর গাছ', mountain: 'পাহাড়', bird: 'পাখি',
  butterfly: 'প্রজাপতি', flower: 'ফুল', lightbulb: 'বাল্ব', key: 'চাবি', lock: 'তালা',
  hourglass: 'বালুঘড়ি', clock: 'ঘড়ি', compass: 'কম্পাস', globe: 'গ্লোব', path_road: 'পথ',
  bridge: 'সেতু', door: 'দরজা', ladder: 'মই', scale: 'দাঁড়িপাল্লা', puzzle: 'ধাঁধা',
  gear: 'গিয়ার', shield: 'ঢাল', target: 'লক্ষ্য', quote_mark: 'উদ্ধৃতি চিহ্ন', underline_highlight: 'আন্ডারলাইন হাইলাইট',
  bracket: 'বন্ধনী', number_badge: 'সংখ্যা ব্যাজ', subscribe_button: 'সাবস্ক্রাইব বোতাম', bell_icon: 'ঘণ্টা আইকন', pie_chart: 'পাই চার্ট',
  bar_chart: 'বার চার্ট', line_chart: 'লাইন চার্ট', timeline: 'সময়রেখা', checklist: 'চেকলিস্ট', vs_split: 'বনাম বিভাজন',
  icon_grid: 'আইকন গ্রিড', step_circles: 'ধাপের বৃত্ত', comparison_table: 'তুলনা তালিকা', percentage_ring: 'শতাংশের বৃত্ত', callout_circle: 'কলআউট বৃত্ত',
  scribble_underline: 'আঁকাবাঁকা আন্ডারলাইন', curvy_arrow: 'বাঁকা তীর', sticker_label: 'স্টিকার লেবেল', lower_third_modern: 'আধুনিক লোয়ার থার্ড', news_ticker: 'খবরের টিকার',
  big_number_reveal: 'বড় সংখ্যা প্রকাশ', rank_card: 'র‍্যাঙ্ক কার্ড', countdown_ring: 'কাউন্টডাউন বলয়', stamp: 'স্ট্যাম্প', thought_bubble: 'চিন্তার বুদবুদ',
  spark_cross: 'ঝিলিক ক্রস', zoom_lens: 'জুম লেন্স', dotted_path_trace: 'বিন্দু পথ', arrow_loop: 'তীরের লুপ', question_mark: 'প্রশ্নবোধক চিহ্ন',
  exclamation_mark: 'বিস্ময় চিহ্ন', red_x: 'লাল ক্রস', green_tick_badge: 'সবুজ টিক ব্যাজ', warning_triangle: 'সতর্কতা ত্রিভুজ', loading_spinner: 'লোডিং স্পিনার',
  play_button: 'প্লে বোতাম', typing_dots: 'টাইপিং বিন্দু', thumbs_up: 'থাম্বস আপ', trophy: 'ট্রফি', medal: 'পদক',
  crown: 'মুকুট', rocket: 'রকেট', fire_icon: 'আগুনের আইকন', lightning_bolt: 'বজ্রপাতের আইকন', magnifier: 'ম্যাগনিফায়ার',
  coin_stack: 'মুদ্রার স্তূপ', map_pin: 'মানচিত্রের পিন', world_dots_map: 'বিশ্বের বিন্দু মানচিত্র', chat_messages: 'চ্যাট বার্তা', notification_popup: 'নোটিফিকেশন পপআপ',
  phone_frame: 'ফোনের ফ্রেম', browser_window: 'ব্রাউজার উইন্ডো', laptop_frame: 'ল্যাপটপ ফ্রেম', polaroid_frame: 'পোলারয়েড ফ্রেম', film_strip: 'ফিল্ম স্ট্রিপ',
  split_screen_frame: 'বিভক্ত পর্দার ফ্রেম', stick_figure: 'স্টিক ফিগার', face_smile: 'হাসি মুখ', face_shock: 'অবাক মুখ', face_think: 'ভাবনা মুখ',
  face_cry: 'কান্নার মুখ', dots_counter: 'বিন্দু কাউন্টার', hand_open: 'খোলা হাত', hammer: 'হাতুড়ি', pen: 'কলম', sparkle: 'ঝিলিক তারা', arrow_up: 'উর্ধ্বমুখী তীর', ripple_rings: 'তরঙ্গের বলয়',
};

export const FX_TYPES = [
  'geometric', 'rays', 'stars', 'bokeh', 'dust', 'sparkles', 'rain', 'snow', 'fireflies', 'glow',
  'grain', 'confetti', 'bubbles', 'lightning', 'shooting_stars', 'clouds', 'waves', 'lanterns', 'petals', 'mist',
  'light_leak', 'ripples', 'embers', 'vignette_pulse', 'aurora', 'nebula', 'galaxy_spiral', 'starfield_warp', 'meteor_shower', 'fireworks',
  'smoke', 'fog_ground', 'sand_wind', 'heat_haze', 'light_beams_window', 'sun_glints', 'water_caustics', 'birds_flying', 'moon_glow', 'candle_flames',
  'fireflies_trail', 'snow_storm', 'falling_leaves', 'floating_geometry', 'arabesque_flow', 'muqarnas_pattern', 'halftone', 'paper_texture', 'film_flicker', 'scanlines',
  'chromatic_aberration', 'lens_flare', 'color_pulse', 'gradient_shift', 'particles_burst', 'speed_lines', 'tilt_blur', 'god_rays', 'gradient_mesh', 'liquid_blobs',
  'flowing_lines', 'wave_lines', 'glass_panels', 'neon_grid', 'retro_sun_grid', 'anamorphic_streaks', 'lens_dirt', 'bloom_pulse', 'rgb_split_pulse', 'vhs_noise',
  'crt_curve', 'film_burn', 'dust_scratches', 'strobe', 'double_exposure', 'kaleidoscope', 'mirror_tile', 'digital_rain', 'hud_overlay', 'spotlight_sweep',
  'focus_spotlight', 'reflection_floor', 'comic_halftone_pop', 'ink_splatter', 'paper_cut_layers', 'torn_paper_edge', 'tape_strips', 'orbit_dots', 'confetti_cannon', 'zoom_punch',
  'screen_shake_hit', 'freeze_flash', 'time_ramp',
] as const;

export type FxCatalogId = (typeof FX_TYPES)[number];

export const FX_LABELS: Record<string, string> = {
  geometric: 'জ্যামিতিক তারকা', rays: 'আলোর রশ্মি', stars: 'তারা', bokeh: 'বোকেহ', dust: 'ধুলিকণা',
  sparkles: 'ঝিলিক', rain: 'বৃষ্টি', snow: 'তুষার', fireflies: 'জোনাকি', glow: 'আলোর আভা',
  grain: 'ফিল্ম গ্রেইন', confetti: 'কনফেত্তি', bubbles: 'বুদবুদ', lightning: 'বজ্রপাত', shooting_stars: 'উল্কা',
  clouds: 'মেঘ', waves: 'ঢেউ', lanterns: 'ফানুস', petals: 'পাপড়ি', mist: 'কুয়াশা',
  light_leak: 'আলোর ছটা', ripples: 'তরঙ্গ', embers: 'অঙ্গার', vignette_pulse: 'ভিনিয়েট পালস', aurora: 'মেরুপ্রভা',
  nebula: 'নীহারিকা', galaxy_spiral: 'ছায়াপথ সর্পিল', starfield_warp: 'তারা-ক্ষেত্র ওয়ার্প', meteor_shower: 'উল্কাবৃষ্টি', fireworks: 'আতশবাজি',
  smoke: 'ধোঁয়া', fog_ground: 'মাটির কুয়াশা', sand_wind: 'বালুর ঝড়', heat_haze: 'তাপ-কম্পন', light_beams_window: 'জানালার আলো',
  sun_glints: 'সূর্যের ঝলক', water_caustics: 'পানির আলোর জাল', birds_flying: 'উড়ন্ত পাখি', moon_glow: 'চাঁদের আভা', candle_flames: 'মোমের শিখা',
  fireflies_trail: 'জোনাকির পথ', snow_storm: 'তুষারঝড়', falling_leaves: 'ঝরাপাতা', floating_geometry: 'ভাসমান জ্যামিতি', arabesque_flow: 'আরবি লতার প্রবাহ',
  muqarnas_pattern: 'মুকরনাস নকশা', halftone: 'হাফটোন', paper_texture: 'কাগজের গঠন', film_flicker: 'ফিল্ম ঝিলিক', scanlines: 'স্ক্যানলাইন',
  chromatic_aberration: 'বর্ণ-বিচ্যুতি', lens_flare: 'লেন্স ফ্লেয়ার', color_pulse: 'রঙের পালস', gradient_shift: 'গ্রেডিয়েন্ট পরিবর্তন', particles_burst: 'কণার বিস্ফোরণ',
  speed_lines: 'গতির রেখা', tilt_blur: 'টিল্ট ব্লার', god_rays: 'ঐশ্বরিক রশ্মি', gradient_mesh: 'গ্রেডিয়েন্ট মেশ', liquid_blobs: 'তরল ব্লব',
  flowing_lines: 'প্রবাহী রেখা', wave_lines: 'ঢেউয়ের রেখা', glass_panels: 'কাচের প্যানেল', neon_grid: 'নিয়ন গ্রিড', retro_sun_grid: 'রেট্রো সূর্য গ্রিড',
  anamorphic_streaks: 'অ্যানামরফিক আলোর দাগ', lens_dirt: 'লেন্সের ময়লা', bloom_pulse: 'ব্লুম পালস', rgb_split_pulse: 'আরজিবি বিভাজন পালস', vhs_noise: 'ভিএইচএস নয়েজ',
  crt_curve: 'সিআরটি বক্রতা', film_burn: 'ফিল্ম পোড়া', dust_scratches: 'ধুলো ও আঁচড়', strobe: 'স্ট্রোব', double_exposure: 'ডাবল এক্সপোজার',
  kaleidoscope: 'ক্যালিডোস্কোপ', mirror_tile: 'আয়না টাইল', digital_rain: 'ডিজিটাল বৃষ্টি', hud_overlay: 'হাড ওভারলে', spotlight_sweep: 'স্পটলাইট সুইপ',
  focus_spotlight: 'ফোকাস স্পটলাইট', reflection_floor: 'প্রতিফলন মেঝে', comic_halftone_pop: 'কমিক হাফটোন পপ', ink_splatter: 'কালির ছিটা', paper_cut_layers: 'কাগজের স্তর',
  torn_paper_edge: 'ছেঁড়া কাগজের কিনারা', tape_strips: 'টেপের টুকরো', orbit_dots: 'কক্ষপথের বিন্দু', confetti_cannon: 'কনফেত্তি কামান', zoom_punch: 'জুম পাঞ্চ',
  screen_shake_hit: 'পর্দা কাঁপানো আঘাত', freeze_flash: 'ফ্রিজ ফ্ল্যাশ', time_ramp: 'সময়ের গতি বদল',
};

export const CAMERAS = [
  'zoom_in', 'zoom_out', 'pan_left_to_right', 'pan_right_to_left', 'tilt_up', 'tilt_down', 'static',
  'ken_burns', 'parallax', 'orbit_slow', 'push_in_fast', 'crash_zoom', 'drift', 'roll', 'handheld',
  'rack_focus', 'dolly_zoom', 'tilt_shift', 'speed_ramp', 'punch_in', 'jump_cut_zoom', 'whip_zoom',
  'slow_mo_push', 'floating_3d', 'dutch_angle', 'stutter', 'bounce_zoom_beat', 'reverse_motion',
] as const;

export type CameraCatalogId = (typeof CAMERAS)[number];

export const CAMERA_LABELS: Record<string, string> = {
  zoom_in: 'ধীরে জুম-ইন', zoom_out: 'ধীরে পুল-ব্যাক', pan_left_to_right: 'স্লো প্যান বাম থেকে ডানে', pan_right_to_left: 'স্লো প্যান ডান থেকে বামে',
  tilt_up: 'উপরে টিল্ট', tilt_down: 'নিচে টিল্ট', static: 'স্থির শট', ken_burns: 'কেন বার্নস',
  parallax: 'প্যারালাক্স', orbit_slow: 'ধীর কক্ষপথ', push_in_fast: 'দ্রুত পুশ-ইন', crash_zoom: 'ক্র্যাশ জুম',
  drift: 'ভেসে যাওয়া', roll: 'রোল', handheld: 'হাতে ধরা', rack_focus: 'র‍্যাক ফোকাস',
  dolly_zoom: 'ডলি জুম', tilt_shift: 'টিল্ট শিফট', speed_ramp: 'স্পিড র‍্যাম্প', punch_in: 'পাঞ্চ-ইন',
  jump_cut_zoom: 'জাম্প-কাট জুম', whip_zoom: 'হুইপ জুম', slow_mo_push: 'স্লো-মো পুশ', floating_3d: 'ভাসমান 3D',
  dutch_angle: 'ডাচ অ্যাঙ্গেল', stutter: 'স্টাটার', bounce_zoom_beat: 'বাউন্স জুম বিট', reverse_motion: 'রিভার্স মোশন',
};

export const TRANSITIONS = [
  'fade', 'dissolve', 'slide_left', 'slide_right', 'slide_up', 'slide_down', 'zoom', 'wipe', 'iris', 'flash',
  'blinds', 'spin', 'glitch', 'cut', 'page_turn', 'curtain', 'ink_drop', 'light_sweep', 'circle_wipe_out', 'zoom_blur',
  'shutter', 'pixelate', 'ripple_distort', 'push', 'radial_wipe', 'split_horizontal', 'split_vertical', 'smoke_reveal', 'whip_pan', 'star_iris',
  'arch_reveal', 'cube_turn', 'luma_fade', 'liquid_morph', 'shape_morph_wipe', 'zoom_through', 'match_cut_circle', 'swipe_blur', 'speed_ramp_cut', 'strobe_flash',
  'rgb_split_cut', 'film_burn_wipe', 'paper_tear', 'sticker_peel', 'fold_over', 'flip_3d', 'glass_shatter', 'doodle_wipe', 'brush_stroke_wipe', 'shape_stack',
  'elastic_push', 'element_zoom_fill', 'big_word_wipe', 'countdown_cut', 'cartoon_pop_burst', 'camera_flash', 'vhs_rewind', 'tv_static_change', 'page_peel', 'hyperlapse_zoom',
  'pattern_dissolve', 'fade_to_black', 'ripple_dissolve', 'gold_flash_then_fade', 'slow_crossfade', 'slide_left_fade',
  'ripple_dissolve', 'gold_flash_then_fade', 'slow_crossfade', 'slide_left_fade',
] as const;

export type TransitionCatalogId = (typeof TRANSITIONS)[number];

export const TRANSITION_LABELS: Record<string, string> = {
  fade: 'ফেড', dissolve: 'ক্রস-ডিসলভ', slide_left: 'বামে স্লাইড', slide_right: 'ডানে স্লাইড',
  slide_up: 'উপরে স্লাইড', slide_down: 'নিচে স্লাইড', zoom: 'জুম', wipe: 'ওয়াইপ',
  iris: 'আইরিস', flash: 'ফ্ল্যাশ', blinds: 'ব্লাইন্ডস', spin: 'ঘূর্ণন',
  glitch: 'গ্লিচ', cut: 'কাট', page_turn: 'পাতা ওল্টানো', curtain: 'পর্দা',
  ink_drop: 'কালির ফোঁটা', light_sweep: 'আলোর সোয়াইপ', circle_wipe_out: 'বৃত্ত মুছে যাওয়া', zoom_blur: 'জুম ব্লার',
  shutter: 'শাটার', pixelate: 'পিক্সেল', ripple_distort: 'তরঙ্গ বিকৃতি', push: 'ঠেলা',
  radial_wipe: 'রেডিয়াল ওয়াইপ', split_horizontal: 'আড়াআড়ি বিভাজন', split_vertical: 'খাড়া বিভাজন', smoke_reveal: 'ধোঁয়া প্রকাশ',
  whip_pan: 'দ্রুত প্যান', star_iris: 'তারকা আইরিস', arch_reveal: 'খিলান প্রকাশ', cube_turn: 'ঘনক ঘূর্ণন',
  luma_fade: 'লুমা ফেড', liquid_morph: 'তরল রূপান্তর', shape_morph_wipe: 'আকৃতি রূপান্তর ওয়াইপ', zoom_through: 'জুম-থ্রু',
  match_cut_circle: 'ম্যাচ কাট বৃত্ত', swipe_blur: 'সোয়াইপ ব্লার', speed_ramp_cut: 'স্পিড র‍্যাম্প কাট', strobe_flash: 'স্ট্রোব ফ্ল্যাশ',
  rgb_split_cut: 'আরজিবি বিভাজন কাট', film_burn_wipe: 'ফিল্ম পোড়া ওয়াইপ', paper_tear: 'কাগজ ছেঁড়া', sticker_peel: 'স্টিকার খোসা',
  fold_over: 'ভাঁজ', flip_3d: '3D ফ্লিপ', glass_shatter: 'কাচ ভাঙা', doodle_wipe: 'ডুডল ওয়াইপ',
  brush_stroke_wipe: 'ব্রাশ স্ট্রোক ওয়াইপ', shape_stack: 'আকৃতি স্তূপ', elastic_push: 'ইলাস্টিক ঠেলা', element_zoom_fill: 'এলিমেন্ট জুম ভরাট',
  big_word_wipe: 'বড় শব্দ ওয়াইপ', countdown_cut: 'কাউন্টডাউন কাট', cartoon_pop_burst: 'কার্টুন পপ বিস্ফোরণ', camera_flash: 'ক্যামেরা ফ্ল্যাশ',
  vhs_rewind: 'ভিএইচএস রিওয়াইন্ড', tv_static_change: 'টিভি স্ট্যাটিক বদল', page_peel: 'পাতা খোসা', hyperlapse_zoom: 'হাইপারল্যাপস জুম',
  pattern_dissolve: 'প্যাটার্ন ডিজলভ', fade_to_black: 'ফেড টু ব্ল্যাক', ripple_dissolve: 'তরঙ্গ ডিজলভ', gold_flash_then_fade: 'সোনালি ঝলক ফেড', slow_crossfade: 'ধীর ক্রস-ফেড', slide_left_fade: 'বামে স্লাইড ফেড',
};

export const TEXT_ANIMS = [
  'fade_up', 'fade', 'slide_up', 'slide_down', 'pop', 'bounce', 'zoom_in', 'blur_in', 'pulse', 'typewriter',
  'word_by_word', 'rise_letters', 'wave', 'stagger_lines', 'none', 'glow_text', 'gradient_text', 'outline_draw', 'split_reveal', 'mask_reveal',
  'calligraphy_reveal', 'flip', 'shake_text', 'glitch_text', 'highlight_sweep', 'underline_draw', 'karaoke', 'letter_spacing_expand', 'blur_out', 'fade_scale',
  'curve_text', 'count_up_text', 'shine_sweep', 'hormozi_pop', 'caption_bounce', 'text_slam', 'stamp_text', 'sticker_text', 'neon_flicker', 'text_scramble',
  'odometer_roll', 'split_flap', 'redact_reveal', 'highlighter_marker', 'caret_type', 'elastic_stretch', 'text_slices', 'marquee_loop', 'liquid_morph_text', 'extrude_3d_text',
  'spotlight_text', 'word_slam_stack', 'slide_right', 'slide_right_bounce', 'title_in_out', 'jello', 'tada', 'flipX', 'skewIn', 'fadeDown',
  'rotIn', 'slide_left', 'drop_in', 'float', 'spin_in', 'swing', 'wobble', 'rubber_band', 'zoom_out_fade', 'wipe_left',
  'wipe_right', 'gradient_shimmer', 'gradient_keyword',
] as const;

export type TextAnimCatalogId = (typeof TEXT_ANIMS)[number];

export const TEXT_ANIM_LABELS: Record<string, string> = {
  fade_up: 'উপরে উঠে আসা', fade: 'ফেড', slide_up: 'উপরে স্লাইড', slide_down: 'নিচে স্লাইড',
  pop: 'পপ', bounce: 'বাউন্স', zoom_in: 'জুম-ইন', blur_in: 'ঝাপসা থেকে পরিষ্কার',
  pulse: 'পালস', typewriter: 'টাইপরাইটার', word_by_word: 'শব্দে শব্দে', rise_letters: 'অক্ষরে অক্ষরে ওঠা',
  wave: 'তরঙ্গ', stagger_lines: 'লাইনে লাইনে', none: 'কিছু না', glow_text: 'জ্বলজ্বলে লেখা',
  gradient_text: 'গ্রেডিয়েন্ট লেখা', outline_draw: 'আউটলাইন আঁকা', split_reveal: 'দুভাগে প্রকাশ', mask_reveal: 'মাস্ক প্রকাশ',
  calligraphy_reveal: 'ক্যালিগ্রাফি প্রকাশ', flip: 'উল্টানো', shake_text: 'কাঁপা লেখা', glitch_text: 'গ্লিচ লেখা',
  highlight_sweep: 'হাইলাইট সোয়াইপ', underline_draw: 'আন্ডারলাইন আঁকা', karaoke: 'কারাওকে', letter_spacing_expand: 'অক্ষর ব্যবধান',
  blur_out: 'ঝাপসা হয়ে মিলিয়ে যাওয়া', fade_scale: 'ফেড স্কেল', curve_text: 'বাঁকা লেখা', count_up_text: 'গুনতি লেখা',
  shine_sweep: 'চকচকে সোয়াইপ', hormozi_pop: 'হরমোজি পপ', caption_bounce: 'ক্যাপশন বাউন্স', text_slam: 'লেখা ধাক্কা',
  stamp_text: 'স্ট্যাম্প লেখা', sticker_text: 'স্টিকার লেখা', neon_flicker: 'নিয়ন ঝিলিক', text_scramble: 'লেখা এলোমেলো',
  odometer_roll: 'ওডোমিটার রোল', split_flap: 'স্প্লিট ফ্ল্যাপ', redact_reveal: 'ঢাকা খুলে প্রকাশ', highlighter_marker: 'হাইলাইটার মার্কার',
  caret_type: 'কারেট টাইপ', elastic_stretch: 'স্থিতিস্থাপক টান', text_slices: 'লেখার টুকরো', marquee_loop: 'মার্কি লুপ',
  liquid_morph_text: 'তরল রূপ লেখা', extrude_3d_text: '3D এক্সট্রুড লেখা', spotlight_text: 'স্পটলাইট লেখা', word_slam_stack: 'শব্দ ধাক্কা স্তূপ',
  slide_right: 'ডান থেকে স্লাইড', slide_right_bounce: 'ডান থেকে স্লাইড + বাউন্স', title_in_out: 'শিরোনাম ঢোকা-বেরোনো', jello: 'জেলি',
  tada: 'তাদা উল্লাস', flipX: 'X-অক্ষে উল্টানো', skewIn: 'বেঁকে আসা', fadeDown: 'উপর থেকে ফেড',
  rotIn: 'ঘুরে আসা', slide_left: 'বাম থেকে স্লাইড', drop_in: 'উপর থেকে পড়ে আসা', float: 'ভাসা',
  spin_in: 'ঘুরে আসা', swing: 'দোলা', wobble: 'টলমল', rubber_band: 'রাবার ব্যান্ড',
  zoom_out_fade: 'জুম-আউট ফেড', wipe_left: 'বাম থেকে মুছে আসা', wipe_right: 'ডান থেকে মুছে আসা', gradient_shimmer: 'গ্রেডিয়েন্ট ঝলক', gradient_keyword: 'গ্রেডিয়েন্ট কীওয়ার্ড',
};

export const EL_ANIMS = [
  'fade', 'pop', 'pulse', 'rotate', 'float', 'draw', 'slide_up', 'slide_down', 'slide_left', 'slide_right',
  'bounce', 'shake', 'swing', 'blink', 'grow', 'none', 'elastic', 'spring', 'flip', 'spin_in',
  'zoom_out_fade', 'glow_pulse', 'wobble', 'typewriter_reveal', 'wipe_left', 'wipe_right', 'stroke_draw', 'trace_outline', 'orbit', 'breathe',
  'jelly', 'drop_in', 'scatter_in', 'assemble', 'overshoot_pop', 'squash_stretch', 'rubber_band', 'pendulum', 'stomp_in', 'slam_down',
  'peel_in', 'tear_in', 'stack_in', 'cascade_in', 'morph_in', 'magnetic_snap', 'tilt_pop', 'zip_in', 'hand_drawn_boil', 'glow_trail',
  'ping_pong_float',
] as const;

export type ElementAnimCatalogId = (typeof EL_ANIMS)[number];

export const EL_ANIM_LABELS: Record<string, string> = {
  fade: 'ফেড', pop: 'পপ', pulse: 'পালস', rotate: 'ঘূর্ণন', float: 'ভাসা',
  draw: 'আঁকা', slide_up: 'উপরে স্লাইড', slide_down: 'নিচে স্লাইড', slide_left: 'বামে স্লাইড', slide_right: 'ডানে স্লাইড',
  bounce: 'বাউন্স', shake: 'কাঁপা', swing: 'দোলা', blink: 'ঝাপসা', grow: 'বড় হওয়া',
  none: 'কিছু না', elastic: 'স্থিতিস্থাপক', spring: 'স্প্রিং', flip: 'উল্টানো', spin_in: 'ঘুরে আসা',
  zoom_out_fade: 'জুম-আউট ফেড', glow_pulse: 'আভার পালস', wobble: 'দোলা', typewriter_reveal: 'টাইপরাইটার প্রকাশ', wipe_left: 'বামে ওয়াইপ',
  wipe_right: 'ডানে ওয়াইপ', stroke_draw: 'স্ট্রোক আঁকা', trace_outline: 'আউটলাইন ট্রেস', orbit: 'কক্ষপথ', breathe: 'শ্বাস',
  jelly: 'জেলি', drop_in: 'পড়ে আসা', scatter_in: 'ছড়িয়ে আসা', assemble: 'জোড়া লাগা', overshoot_pop: 'ওভারশুট পপ',
  squash_stretch: 'চাপা-টানা', rubber_band: 'রাবার ব্যান্ড', pendulum: 'দোলক', stomp_in: 'পা ফেলে আসা', slam_down: 'ধাক্কা দিয়ে নামা',
  peel_in: 'খোসা ছাড়িয়ে আসা', tear_in: 'ছিঁড়ে আসা', stack_in: 'স্তূপ হয়ে আসা', cascade_in: 'ঝরনার মতো আসা', morph_in: 'রূপ বদলে আসা',
  magnetic_snap: 'চুম্বকের মতো লাগা', tilt_pop: 'হেলে পপ', zip_in: 'জিপ করে আসা', hand_drawn_boil: 'হাতে আঁকা কাঁপুনি', glow_trail: 'আভার লেজ',
  ping_pong_float: 'পিং-পং ভাসা',
};

export const LOOKS = [
  'cool', 'sepia', 'bw', 'high_contrast', 'faded', 'vivid', 'golden_hour', 'moonlight', 'dreamy',
] as const;

export type SceneLookCatalogId = (typeof LOOKS)[number];

export const LOOK_LABELS: Record<string, string> = {
  cool: 'শীতল', sepia: 'সেপিয়া', bw: 'সাদা-কালো', high_contrast: 'উচ্চ কনট্রাস্ট',
  faded: 'ফিকে', vivid: 'উজ্জ্বল', golden_hour: 'সোনালি সময়', moonlight: 'চাঁদের আলো',
  dreamy: 'স্বপ্নিল',
};

export const MUSIC_STYLES_CATALOG = [
  'none', 'nature', 'ambient_pad', 'cinematic_drone', 'rain_ambience', 'night_crickets',
  'ocean', 'forest', 'soft_hum', 'deep_space', 'calm_strings_pad',
] as const;

export const MUSIC_LABELS: Record<string, string> = {
  none: 'কিছু না', nature: 'প্রকৃতি', ambient_pad: 'অ্যাম্বিয়েন্ট প্যাড', cinematic_drone: 'সিনেমাটিক ড্রোন',
  rain_ambience: 'বৃষ্টির আবহ', night_crickets: 'রাতের ঝিঁঝিঁ', ocean: 'সমুদ্র', forest: 'বন',
  soft_hum: 'নরম গুঞ্জন', deep_space: 'গভীর মহাকাশ', calm_strings_pad: 'শান্ত স্ট্রিং প্যাড',
  'ambient-pad': 'অ্যাম্বিয়েন্ট প্যাড', 'cinematic-drone': 'সিনেমাটিক ড্রোন', rain: 'বৃষ্টির আবহ',
  'night-crickets': 'রাতের ঝিঁঝিঁ', 'soft-hum': 'নরম গুঞ্জন', 'deep-space': 'গভীর মহাকাশ',
  'calm-strings-pad': 'শান্ত স্ট্রিং প্যাড',
};

export const CAPTION_STYLES_CATALOG = [
  'word_highlight', 'soft_slide_up', 'caption_box', 'zoom_punch', 'word_pop', 'word_grow', 'highlight_sweep', 'elastic',
] as const;

export type CaptionStyleCatalogId = (typeof CAPTION_STYLES_CATALOG)[number];

export const CAPTION_STYLE_LABELS: Record<string, string> = {
  word_highlight: 'শব্দ-হাইলাইট', soft_slide_up: 'নরম স্লাইড-আপ', caption_box: 'ক্যাপশন বক্স',
  zoom_punch: 'জুম পাঞ্চ', word_pop: 'শব্দ পপ', word_grow: 'শব্দ বড় (কারাওকে)',
  highlight_sweep: 'হাইলাইট সুইপ', elastic: 'ইলাস্টিক',
  default: 'ক্যাপশন বক্স', 'word-highlight': 'শব্দ-হাইলাইট', 'soft-slide-up': 'নরম স্লাইড-আপ', 'caption-box': 'ক্যাপশন বক্স',
};

/**
 * Strips [bracket] voice-direction tags (such as [pause], [laughs], [whispers], [excited])
 * so they never appear in captions or SRT files.
 */
export function stripVoiceTags(text: string | undefined | null): string {
  return String(text ?? '')
    .replace(/\[[^\]\n]{0,60}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCameraId(raw: string | undefined | null): CameraCatalogId {
  const s = String(raw || '').trim().toLowerCase();
  const aliasMap: Record<string, CameraCatalogId> = {
    'zoom-in': 'zoom_in',
    'zoom_in': 'zoom_in',
    'push-in': 'zoom_in',
    'push_in': 'zoom_in',
    'dolly_in': 'zoom_in',
    'zoom-out': 'zoom_out',
    'zoom_out': 'zoom_out',
    'pull-back': 'zoom_out',
    'pull_back': 'zoom_out',
    'pullback': 'zoom_out',
    'dolly_out': 'zoom_out',
    'pan-left': 'pan_right_to_left',
    'pan-right': 'pan_left_to_right',
    'pan_left': 'pan_right_to_left',
    'pan_right': 'pan_left_to_right',
    'drift-up': 'tilt_up',
    'kinetic-pulse': 'bounce_zoom_beat',
  };
  if (aliasMap[s]) return aliasMap[s];
  const underscored = s.replace(/-/g, '_') as CameraCatalogId;
  if ((CAMERAS as readonly string[]).includes(underscored)) {
    return underscored;
  }
  return 'zoom_in';
}

export function normalizeTransitionId(raw: string | undefined | null): TransitionCatalogId {
  const s = String(raw || '').trim().toLowerCase();
  const aliasMap: Record<string, TransitionCatalogId> = {
    slide: 'slide_left',
    'slide-left': 'slide_left',
    'slide-right': 'slide_right',
    'slide-up': 'slide_up',
    'slide-down': 'slide_down',
    zoom: 'zoom',
    'zoom-in': 'zoom',
    'zoom-out': 'zoom',
    'cross-fade': 'dissolve',
    crossfade: 'dissolve',
  };
  if (aliasMap[s]) return aliasMap[s];
  const underscored = s.replace(/-/g, '_') as TransitionCatalogId;
  if ((TRANSITIONS as readonly string[]).includes(underscored)) {
    return underscored;
  }
  return 'fade';
}

export function normalizeTextAnimId(raw: string | undefined | null): TextAnimCatalogId {
  const s = String(raw || '').trim();
  if ((TEXT_ANIMS as readonly string[]).includes(s)) {
    return s as TextAnimCatalogId;
  }
  const lower = s.toLowerCase();
  const aliasMap: Record<string, TextAnimCatalogId> = {
    'fade-in': 'fade',
    fade_in: 'fade',
    'fade-up': 'fade_up',
    'slide-up': 'slide_up',
    'slide-down': 'slide_down',
    'slide-left': 'slide_left',
    'slide-right': 'slide_right',
    'zoom-in': 'zoom_in',
    'zoom-out': 'zoom_out_fade',
    zoom_out: 'zoom_out_fade',
    'title-in-out': 'title_in_out',
    line_mask_reveal: 'mask_reveal',
  };
  if (aliasMap[lower]) return aliasMap[lower];
  const underscored = lower.replace(/-/g, '_') as TextAnimCatalogId;
  if ((TEXT_ANIMS as readonly string[]).includes(underscored)) {
    return underscored;
  }
  return 'title_in_out';
}

export function normalizeCaptionStyleId(raw: string | undefined | null): CaptionStyleCatalogId {
  const s = String(raw || '').trim().toLowerCase();
  const aliasMap: Record<string, CaptionStyleCatalogId> = {
    default: 'caption_box',
    'word-highlight': 'word_highlight',
    'soft-slide-up': 'soft_slide_up',
    'caption-box': 'caption_box',
    'zoom-punch': 'zoom_punch',
    'word-pop': 'word_pop',
    'word-grow': 'word_grow',
    'highlight-sweep': 'highlight_sweep',
    fade: 'soft_slide_up',
    slide_up: 'soft_slide_up',
    'slide-up': 'soft_slide_up',
    pop: 'word_pop',
  };
  if (aliasMap[s]) return aliasMap[s];
  const underscored = s.replace(/-/g, '_') as CaptionStyleCatalogId;
  if ((CAPTION_STYLES_CATALOG as readonly string[]).includes(underscored)) {
    return underscored;
  }
  return 'soft_slide_up';
}

export function normalizeMusicStyleId(raw: string | undefined | null): (typeof MUSIC_STYLES_CATALOG)[number] {
  const s = String(raw || '').trim().toLowerCase();
  const aliasMap: Record<string, (typeof MUSIC_STYLES_CATALOG)[number]> = {
    rain: 'rain_ambience',
    'rain-ambience': 'rain_ambience',
    'ambient-pad': 'ambient_pad',
    'cinematic-drone': 'cinematic_drone',
    'night-crickets': 'night_crickets',
    'soft-hum': 'soft_hum',
    'deep-space': 'deep_space',
    'calm-strings-pad': 'calm_strings_pad',
  };
  if (aliasMap[s]) return aliasMap[s];
  const underscored = s.replace(/-/g, '_') as (typeof MUSIC_STYLES_CATALOG)[number];
  if ((MUSIC_STYLES_CATALOG as readonly string[]).includes(underscored)) {
    return underscored;
  }
  return 'none';
}

export function normalizeSfxId(raw: string | undefined | null): SfxCatalogId | null {
  const s = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if (!s || s === 'none') return null;
  const aliasMap: Record<string, SfxCatalogId> = {
    soft_chime: 'chime',
    chime_soft: 'chime',
    gentle_chime: 'chime',
    bell_chime: 'bell',
    soft_bell: 'bell',
    soft_whoosh: 'whoosh_soft',
    whoosh_gentle: 'whoosh_soft',
    swoosh: 'whoosh_soft',
    ding_soft: 'ding',
    pop_soft: 'ui_pop',
    birds_chirp: 'birds',
    rain_soft: 'rain',
    water_flow: 'stream',
  };
  if (aliasMap[s]) return aliasMap[s];
  if ((SFX_TYPES as readonly string[]).includes(s)) {
    return s as SfxCatalogId;
  }
  return null;
}

export function normalizeFxId(raw: string | undefined | null): FxCatalogId | null {
  const s = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if (!s || s === 'none') return null;
  const aliasMap: Record<string, FxCatalogId> = {
    particles: 'particles_burst',
    particle: 'particles_burst',
    particle_burst: 'particles_burst',
    starfield: 'stars',
    light_rays: 'god_rays',
    sun_rays: 'rays',
    fog: 'fog_ground',
    leaves: 'falling_leaves',
    grid: 'neon_grid',
    bokeh_lights: 'bokeh',
    sparkle: 'sparkles',
    flower_petals: 'petals',
  };
  if (aliasMap[s]) return aliasMap[s];
  if ((FX_TYPES as readonly string[]).includes(s)) {
    return s as FxCatalogId;
  }
  return null;
}

export function normalizeElementId(raw: string | undefined | null): ElementCatalogId | null {
  const s = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if (!s || s === 'none') return null;
  const aliasMap: Record<string, ElementCatalogId> = {
    star_8: 'star',
    star_5: 'star5',
    moon: 'crescent',
    crescent_moon: 'crescent',
    stickman: 'stick_figure',
    tick: 'check',
    checkmark: 'check',
  };
  if (aliasMap[s]) return aliasMap[s];
  if ((EL_TYPES as readonly string[]).includes(s)) {
    return s as ElementCatalogId;
  }
  return null;
}

export function normalizeElementAnimId(raw: string | undefined | null): ElementAnimCatalogId {
  const s = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if ((EL_ANIMS as readonly string[]).includes(s)) {
    return s as ElementAnimCatalogId;
  }
  return 'pop';
}

export function normalizeSceneLookId(raw: string | undefined | null): SceneLookCatalogId | undefined {
  const s = String(raw || '').trim().toLowerCase().replace(/-/g, '_');
  if ((LOOKS as readonly string[]).includes(s)) {
    return s as SceneLookCatalogId;
  }
  return undefined;
}

/**
 * Merges pasted text into the current textarea value at the given selection.
 * Used by the code-paste textarea's onPaste handler: on Android/Gboard a paste
 * can land inside an unfinished IME composition, so the handler commits the
 * merged text to React state immediately instead of trusting the native paste
 * + onChange path (which may never fire). Selection bounds are clamped so a
 * stale selection can never corrupt the text.
 */
export function mergePastedText(
  current: string,
  selectionStart: number,
  selectionEnd: number,
  pasted: string,
): string {
  const len = current.length;
  const start = Math.max(0, Math.min(selectionStart, len));
  const end = Math.max(start, Math.min(selectionEnd, len));
  return current.slice(0, start) + pasted + current.slice(end);
}

/**
 * Checks if a parsed JSON object represents a BornoMotion Scene JSON project.
 */
export function isBornoSceneJsonObject(obj: unknown): obj is Record<string, any> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const rec = obj as Record<string, any>;
  // An html-css-js project envelope also carries a "scenes" array, but it is
  // NOT a scene project — its HTML is the visual truth. Never misroute it.
  if (isHtmlCssJsProjectJsonObject(obj)) return false;
  if (rec.projectType === 'bornomotion-scenes' || rec.project_type === 'bornomotion-scenes') return true;
  if (Array.isArray(rec.scenes)) return true;
  if (rec.project && typeof rec.project === 'object' && Array.isArray(rec.project.scenes)) return true;
  if (
    rec.project &&
    typeof rec.project === 'object' &&
    (rec.project.aspect_ratio || rec.project.aspectRatio || rec.project.color_palette || rec.project.fps)
  ) {
    return true;
  }
  return false;
}

/**
 * Inspects raw pasted text or file content to determine if it is an attempt to provide JSON
 * (specifically BornoMotion Scene JSON) and returns either the parsed object or a clear Bengali error.
 */
export function extractBornoSceneJsonAttempt(rawText: string): {
  isJsonAttempt: boolean;
  isSceneJsonAttempt: boolean;
  jsonString: string | null;
  parsed?: Record<string, any>;
  errorBn?: string;
} {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { isJsonAttempt: false, isSceneJsonAttempt: false, jsonString: null };
  }

  let candidate = trimmed;
  let fencedAsJson = false;

  // Check if wrapped in a single markdown fence ```json ... ```
  const singleFence = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```\s*$/);
  if (singleFence) {
    const lang = (singleFence[1] || '').toLowerCase();
    fencedAsJson = lang === 'json' || lang === 'jsonc';
    candidate = singleFence[2].trim();
  }

  const mentionsSceneSignals =
    /"bornomotion-scenes"|'bornomotion-scenes'|"scenes"\s*:|"onScreenText"\s*:|"on_screen_text"\s*:|"subtitleText"\s*:|"subtitle_text"\s*:|"durationSec"\s*:|"duration_sec"\s*:|"aspect_ratio"\s*:|"color_palette"\s*:/i.test(
      candidate,
    );
  const startsLikeJsonObj = candidate.startsWith('{');

  if (!fencedAsJson && !startsLikeJsonObj && !mentionsSceneSignals) {
    return { isJsonAttempt: false, isSceneJsonAttempt: false, jsonString: null };
  }

  // Guard against JSX/JS/CSS that starts with '{'
  if (
    !fencedAsJson &&
    !mentionsSceneSignals &&
    (/function\s+|const\s+|let\s+|import\s+|export\s+|=>/.test(candidate) ||
      !/^\s*\{\s*"/.test(candidate))
  ) {
    return { isJsonAttempt: false, isSceneJsonAttempt: false, jsonString: null };
  }

  try {
    const parsed = JSON.parse(candidate);
    // An html-css-js project envelope is valid JSON but NOT a scene-JSON
    // attempt — report it as such so callers route it to the code runner.
    if (isHtmlCssJsProjectJsonObject(parsed)) {
      return {
        isJsonAttempt: true,
        isSceneJsonAttempt: false,
        jsonString: candidate,
        parsed,
      };
    }
    if (isBornoSceneJsonObject(parsed)) {
      const resolvedScenes = Array.isArray(parsed.scenes)
        ? parsed.scenes
        : Array.isArray(parsed.project?.scenes)
          ? parsed.project.scenes
          : [];
      if (resolvedScenes.length === 0) {
        return {
          isJsonAttempt: true,
          isSceneJsonAttempt: true,
          jsonString: candidate,
          parsed,
          errorBn:
            'JSON ফাইলে কোনো দৃশ্য (scenes) পাওয়া যায়নি। অন্তত ১টি বৈধ দৃশ্য (scene) থাকতে হবে।',
        };
      }
      return {
        isJsonAttempt: true,
        isSceneJsonAttempt: true,
        jsonString: candidate,
        parsed,
      };
    }
    return {
      isJsonAttempt: true,
      isSceneJsonAttempt: mentionsSceneSignals,
      jsonString: candidate,
      parsed: parsed && typeof parsed === 'object' ? parsed : undefined,
      errorBn: mentionsSceneSignals
        ? 'JSON ফাইলে কোনো দৃশ্য (scenes অ্যারে) পাওয়া যায়নি। দয়া করে বৈধ BornoMotion Scene JSON দিন।'
        : undefined,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return {
      isJsonAttempt: true,
      isSceneJsonAttempt: mentionsSceneSignals || fencedAsJson || startsLikeJsonObj,
      jsonString: candidate,
      errorBn: `JSON কোডটি সঠিক নয় (Syntax Error: ${detail})। দয়া করে বৈধ BornoMotion Scene JSON দিন।`,
    };
  }
}

const DEFAULT_ELEMENT_POSITIONS: Array<{ x: number; y: number }> = [
  { x: 0.5, y: 0.24 },
  { x: 0.22, y: 0.28 },
  { x: 0.78, y: 0.28 },
  { x: 0.24, y: 0.66 },
  { x: 0.76, y: 0.66 },
];

/**
 * Normalizes a single scene object from any BornoMotion JSON schema variant, preserving all
 * Bengali text, timing, camera, transition, elements, effects/fx, textAnimation, captionAnimation, and sfx/audioCue/soundEffect.
 */
/**
 * Fix 2: টেক্সট ফিল্ডে স্ট্রিংয়ের বদলে অবজেক্ট ({text: "..."}) এলে
 * String() "[object Object]" বানাত — এখন ভেতরের লেখাটা বের করা হয়।
 */
function textFromValue(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    for (const k of ['text', 'value', 'content', 'label']) {
      if (typeof o[k] === 'string') return o[k];
    }
  }
  return undefined;
}

export function normalizeImportedSceneItem(scRaw: Record<string, any>, idx: number) {
  const sc = scRaw && typeof scRaw === 'object' ? scRaw : {};
  // Fix 2: start/end (সেকেন্ড) থাকলে সেখান থেকে দৈর্ঘ্য নাও।
  const startEndDuration =
    typeof sc.start === 'number' && typeof sc.end === 'number' && sc.end > sc.start
      ? sc.end - sc.start
      : undefined;
  const durationSec = Math.max(
    1,
    Number(startEndDuration ?? sc.durationSec ?? sc.duration_sec ?? sc.duration ?? sc.seconds ?? 4) || 4,
  );
  const title =
    String(sc.title ?? sc.scene_title ?? sc.name ?? `দৃশ্য ${idx + 1}`).trim() ||
    `দৃশ্য ${idx + 1}`;
  const rawOnScreen =
    textFromValue(sc.onScreenText) ??
    textFromValue(sc.on_screen_text) ??
    textFromValue(sc.display_text) ??
    textFromValue(sc.text) ??
    textFromValue(sc.heading) ??
    textFromValue(sc.headline) ??
    (typeof sc.content === 'string' ? sc.content : undefined) ??
    title;
  const onScreenText = rawOnScreen;
  const narration =
    textFromValue(sc.narration) ??
    textFromValue(sc.narration_text) ??
    textFromValue(sc.voiceover) ??
    textFromValue(sc.voiceover_text) ??
    textFromValue(sc.voice_text) ??
    textFromValue(sc.script) ??
    textFromValue(sc.subtitleText) ??
    textFromValue(sc.subtitle_text) ??
    textFromValue(sc.subtitle) ??
    textFromValue(sc.caption) ??
    '';
  const subtitleText =
    textFromValue(sc.subtitleText) ??
    textFromValue(sc.subtitle_text) ??
    textFromValue(sc.subtitle) ??
    textFromValue(sc.caption) ??
    textFromValue(sc.caption_text) ??
    textFromValue(sc.narration) ??
    textFromValue(sc.narration_text) ??
    textFromValue(sc.voiceover) ??
    textFromValue(sc.voiceover_text) ??
    '';

  // Normalize FX / Effects (supports string, array of strings, or array of objects under fx / effects / backgroundEffect / background_effect)
  const rawFxSources: unknown[] = [];
  if (sc.fx !== undefined) rawFxSources.push(sc.fx);
  if (sc.effects !== undefined) rawFxSources.push(sc.effects);
  if (sc.backgroundEffect !== undefined) rawFxSources.push(sc.backgroundEffect);
  if (sc.background_effect !== undefined) rawFxSources.push(sc.background_effect);
  if (sc.visual_effects !== undefined) rawFxSources.push(sc.visual_effects);

  const normalizedEffects: string[] = [];
  for (const src of rawFxSources) {
    const items = Array.isArray(src) ? src : [src];
    for (const item of items) {
      const rawId =
        typeof item === 'string'
          ? item
          : item && typeof item === 'object'
            ? (item as Record<string, any>).type ||
              (item as Record<string, any>).id ||
              (item as Record<string, any>).name ||
              (item as Record<string, any>).fx
            : '';
      const norm = normalizeFxId(rawId);
      if (norm && !normalizedEffects.includes(norm)) {
        normalizedEffects.push(norm);
      } else if (typeof rawId === 'string' && rawId.trim() && rawId.trim() !== 'none') {
        const clean = rawId.trim().toLowerCase().replace(/-/g, '_');
        if (!normalizedEffects.includes(clean)) {
          normalizedEffects.push(clean);
        }
      }
    }
  }

  // Normalize Elements (supports array of strings ["star", "crescent"] or array of objects [{ type: "star", ... }])
  const rawElements = Array.isArray(sc.elements)
    ? sc.elements
    : Array.isArray(sc.visual_elements)
      ? sc.visual_elements
      : [];
  const normalizedElements = rawElements
    .map((elRaw: unknown, elIdx: number) => {
      const defaultPos = DEFAULT_ELEMENT_POSITIONS[elIdx % DEFAULT_ELEMENT_POSITIONS.length];
      if (typeof elRaw === 'string') {
        const normType = normalizeElementId(elRaw) || elRaw.trim().toLowerCase().replace(/-/g, '_');
        if (!normType) return null;
        return {
          type: normType,
          animation: 'pop',
          x: defaultPos.x,
          y: defaultPos.y,
          size: 0.14,
        };
      }
      if (elRaw && typeof elRaw === 'object') {
        const obj = elRaw as Record<string, any>;
        const rawType = obj.type ?? obj.element ?? obj.id ?? obj.name ?? 'star';
        const normType =
          normalizeElementId(rawType) || String(rawType).trim().toLowerCase().replace(/-/g, '_') || 'star';
        return {
          type: normType,
          animation: normalizeElementAnimId(obj.animation ?? obj.anim ?? 'pop'),
          text: obj.text !== undefined ? String(obj.text) : undefined,
          label: obj.label !== undefined ? String(obj.label) : undefined,
          x: typeof obj.x === 'number' ? obj.x : defaultPos.x,
          y: typeof obj.y === 'number' ? obj.y : defaultPos.y,
          size: typeof obj.size === 'number' ? obj.size : 0.14,
          color: typeof obj.color === 'string' ? obj.color : undefined,
          start: typeof obj.start === 'number' ? obj.start : undefined,
          end: typeof obj.end === 'number' ? obj.end : undefined,
          from: typeof obj.from === 'number' ? obj.from : undefined,
          to: typeof obj.to === 'number' ? obj.to : undefined,
          suffix: typeof obj.suffix === 'string' ? obj.suffix : undefined,
          value: typeof obj.value === 'number' ? obj.value : undefined,
        };
      }
      return null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // Normalize SFX / audioCue / soundEffect (never drop audioCue or soundEffect!)
  const rawSfxCandidates: unknown[] = [];
  if (Array.isArray(sc.sfx)) rawSfxCandidates.push(...sc.sfx);
  else if (sc.sfx) rawSfxCandidates.push(sc.sfx);
  if (Array.isArray(sc.soundEffects)) rawSfxCandidates.push(...sc.soundEffects);
  else if (sc.soundEffects) rawSfxCandidates.push(sc.soundEffects);
  if (Array.isArray(sc.sound_effects)) rawSfxCandidates.push(...sc.sound_effects);
  else if (sc.sound_effects) rawSfxCandidates.push(sc.sound_effects);
  if (sc.soundEffect) rawSfxCandidates.push(sc.soundEffect);
  if (sc.sound_effect) rawSfxCandidates.push(sc.sound_effect);
  if (sc.audioCue) rawSfxCandidates.push(sc.audioCue);
  if (sc.audio_cue) rawSfxCandidates.push(sc.audio_cue);

  const normalizedSfx: Array<{ type: string; at: number; volume: number; duration?: number }> = [];
  const seenSfxKeys = new Set<string>();

  for (const cand of rawSfxCandidates) {
    if (typeof cand === 'string') {
      const parts = cand
        .split(/[,/]+/)
        .map((p) => p.trim())
        .filter(Boolean);
      for (const part of parts) {
        const norm = normalizeSfxId(part);
        if (norm) {
          const key = `${norm}@0.08`;
          if (!seenSfxKeys.has(key)) {
            seenSfxKeys.add(key);
            normalizedSfx.push({ type: norm, at: 0.08, volume: 0.65 });
          }
        }
      }
    } else if (cand && typeof cand === 'object') {
      const obj = cand as Record<string, any>;
      const rawType = obj.type ?? obj.id ?? obj.sound ?? obj.name ?? obj.sfx;
      const norm = normalizeSfxId(rawType);
      if (norm) {
        const at = typeof obj.at === 'number' ? Math.max(0, obj.at) : 0.08;
        const volume = typeof obj.volume === 'number' ? Math.max(0.05, Math.min(1.5, obj.volume)) : 0.65;
        const key = `${norm}@${at.toFixed(2)}`;
        if (!seenSfxKeys.has(key)) {
          seenSfxKeys.add(key);
          normalizedSfx.push({
            type: norm,
            at,
            volume,
            ...(typeof obj.duration === 'number' ? { duration: obj.duration } : {}),
          });
        }
      }
    }
  }

  const primaryAudioCue =
    normalizedSfx[0]?.type ||
    (typeof sc.audioCue === 'string' ? sc.audioCue : undefined) ||
    (typeof sc.audio_cue === 'string' ? sc.audio_cue : undefined) ||
    (typeof sc.soundEffect === 'string' ? sc.soundEffect : undefined) ||
    (typeof sc.sound_effect === 'string' ? sc.sound_effect : undefined);

  const rawTransition = sc.transition ?? sc.transitions ?? sc.transition_in ?? 'fade';
  const rawCamera =
    sc.camera ??
    sc.cameraMotion ??
    sc.camera_motion ??
    sc.camera_movement ??
    'zoom-in';
  const resolvedTextAnim =
    sc.textAnimation ?? sc.text_animation ?? sc.textAnim ?? 'title_in_out';
  const resolvedCaptionAnim =
    sc.captionAnimation ?? sc.caption_animation ?? sc.captionStyle ?? sc.caption_style;

  const safeElements = layoutElements(normalizedElements, {
    seed: idx,
    hasArabic: !!(sc.arabicText || sc.arabic_text),
    hasRef: !!(sc.referenceText || sc.reference_text),
  });
  const deduped = dedupeScreenText({
    onScreenText,
    subtitleText,
    narration,
    highlightedKeyword:
      sc.highlightedKeyword || sc.highlighted_keyword
        ? String(sc.highlightedKeyword ?? sc.highlighted_keyword)
        : undefined,
    referenceText:
      sc.referenceText || sc.reference_text
        ? String(sc.referenceText ?? sc.reference_text)
        : undefined,
  });

  return {
    id: String(sc.id ?? sc.scene_id ?? `sc-${idx + 1}`),
    title,
    durationSec,
    narration,
    onScreenText: deduped.onScreenText || onScreenText,
    ...(sc.arabicText || sc.arabic_text ? { arabicText: String(sc.arabicText ?? sc.arabic_text) } : {}),
    ...(sc.referenceText || sc.reference_text
      ? { referenceText: String(sc.referenceText ?? sc.reference_text) }
      : {}),
    subtitleText,
    camera: (typeof rawCamera === 'string' ? rawCamera : 'zoom-in') as SceneItem['camera'],
    visualPrompt: String(sc.visualPrompt ?? sc.visual_prompt ?? sc.prompt ?? ''),
    backgroundType: (sc.backgroundType === 'solid' ||
    sc.backgroundType === 'image' ||
    sc.backgroundType === 'video-frame'
      ? sc.backgroundType
      : 'gradient') as 'gradient' | 'solid' | 'image' | 'video-frame',
    backgroundColor: String(
      sc.backgroundColor ?? sc.background_color ?? sc.bgColor ?? sc.bg_color ?? '#062018',
    ),
    accentColor: String(sc.accentColor ?? sc.accent_color ?? sc.accent ?? '#34D399'),
    ...(sc.mediaDataUrl ? { mediaDataUrl: String(sc.mediaDataUrl) } : {}),
    // PICTURE FIELDS — never drop these. normalizeImportedSceneItem rebuilds
    // the scene from a field list, and until round 2 it omitted the picture:
    // every project save/load (POST /api/projects, PUT restore, Editor load,
    // export) ran hydrateBornoSceneProjectIfNeeded, which stripped the
    // illustration the model or assignSceneVisuals had provided — while the
    // "Initial Save" checkpoint snapshot (a raw clone taken before hydration)
    // still had it. The preview then showed only a gradient + accent.
    // Keep a valid sanitized SVG (or the raw raster data URL) so the picture
    // survives the save/load round-trip and actually draws.
    ...(typeof sc.illustrationSvg === 'string' && sanitizeSvg(sc.illustrationSvg)
      ? { illustrationSvg: sanitizeSvg(sc.illustrationSvg) }
      : {}),
    ...(typeof sc.imageDataUrl === 'string' && sc.imageDataUrl.trim()
      ? { imageDataUrl: sc.imageDataUrl }
      : {}),
    ...(Array.isArray(sc.phrasePics)
      ? { phrasePics: sc.phrasePics.slice(0, 24).map((x: unknown) => (typeof x === 'string' && sanitizeSvg(x) ? sanitizeSvg(x) : null)) }
      : {}),
    ...(typeof sc.backgroundStyle === 'string' && sc.backgroundStyle.trim()
      ? { backgroundStyle: sc.backgroundStyle }
      : {}),
    transition: typeof rawTransition === 'string' ? rawTransition : 'fade',
    textAnimation: String(resolvedTextAnim),
    ...(resolvedCaptionAnim ? { captionAnimation: String(resolvedCaptionAnim) } : {}),
    ...(normalizedEffects[0] ? { fx: normalizedEffects[0] } : {}),
    ...(normalizedEffects.length > 0 ? { effects: normalizedEffects } : {}),
    ...(typeof sc.fxIntensity === 'number' ? { fxIntensity: sc.fxIntensity } : {}),
    ...(sc.look ? { look: normalizeSceneLookId(sc.look) || String(sc.look) } : {}),
    ...(safeElements.length > 0 ? { elements: safeElements } : {}),
    ...(normalizedSfx.length > 0 ? { sfx: normalizedSfx } : {}),
    ...(sc.highlightedKeyword || sc.highlighted_keyword
      ? { highlightedKeyword: String(sc.highlightedKeyword ?? sc.highlighted_keyword) }
      : {}),
    ...(sc.pose ? { pose: String(sc.pose) } : {}),
    ...(Array.isArray(sc.motionKeyframes) ? { motionKeyframes: sc.motionKeyframes.map(String) } : {}),
    ...(primaryAudioCue ? { audioCue: primaryAudioCue, soundEffect: primaryAudioCue } : {}),
  };
}

function normalizeLanguageValue(raw: unknown): ContentLanguage {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'bn' || s === 'bangla' || s === 'bengali') return 'Bengali';
  if (s === 'en' || s === 'english') return 'English';
  if (s === 'bn+en' || s === 'bengali+english') return 'Bengali+English';
  if (s === 'hi' || s === 'hindi') return 'Hindi';
  if (s === 'ur' || s === 'urdu') return 'Urdu';
  if (s === 'ne' || s === 'nepali') return 'Nepali';
  return 'Bengali';
}

/**
 * Normalizes a full BornoMotion Scene JSON payload into a complete, ready-to-render BornoProject structure.
 */
export function normalizeImportedBornoSceneProject(
  rawObj: Record<string, any>,
  options?: {
    id?: string;
    fallbackName?: string;
    overrideName?: string;
    projectName?: string;
    overrideAspectRatio?: AspectRatio;
    aspectRatio?: AspectRatio;
    files?: Array<{
      path: string;
      content: string;
      language: any;
      sizeBytes?: number;
      isBinaryDataUrl?: boolean;
      mimeType?: string;
    }>;
    sourceType?: 'paste' | 'file' | 'zip' | 'github' | 'url' | 'ai-code' | 'template' | 'prompt';
    sourceOrigin?: string;
  },
): {
  id: string;
  name: string;
  description: string;
  projectType: 'bornomotion-scenes';
  entryFile: string;
  theme: ProjectTheme;
  language: ContentLanguage;
  createdAt: string;
  updatedAt: string;
  visual: ProjectVisualSettings;
  audio: ProjectAudioSettings;
  scenes: SceneItem[];
  files: Array<{
    path: string;
    content: string;
    language: any;
    sizeBytes?: number;
    isBinaryDataUrl?: boolean;
    mimeType?: string;
  }>;
  checkpoints: any[];
  importMeta: any;
} {
  const safeObj = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const rawProject = (
    safeObj.project && typeof safeObj.project === 'object' ? safeObj.project : {}
  ) as Record<string, any>;
  const rawColorPalette = (
    rawProject.color_palette && typeof rawProject.color_palette === 'object'
      ? rawProject.color_palette
      : safeObj.color_palette && typeof safeObj.color_palette === 'object'
        ? safeObj.color_palette
        : {}
  ) as Record<string, any>;
  const rawFonts = (
    rawProject.fonts && typeof rawProject.fonts === 'object'
      ? rawProject.fonts
      : rawColorPalette.fonts && typeof rawColorPalette.fonts === 'object'
        ? rawColorPalette.fonts
        : {}
  ) as Record<string, any>;
  const rawScenes = Array.isArray(safeObj.scenes)
    ? safeObj.scenes
    : Array.isArray(rawProject.scenes)
      ? rawProject.scenes
      : [];
  const now = new Date().toISOString();
  const scenes: SceneItem[] = rawScenes.map((sc: any, idx: number) =>
    normalizeImportedSceneItem(sc, idx),
  );
  const rawVisual = (
    safeObj.visual && typeof safeObj.visual === 'object'
      ? safeObj.visual
      : rawProject.visual && typeof rawProject.visual === 'object'
        ? rawProject.visual
        : {}
  ) as Record<string, any>;
  const rawAudio = (
    safeObj.audio && typeof safeObj.audio === 'object'
      ? safeObj.audio
      : rawProject.audio && typeof rawProject.audio === 'object'
        ? rawProject.audio
        : {}
  ) as Record<string, any>;

  const resolvedTitle =
    options?.overrideName?.trim() ||
    options?.projectName?.trim() ||
    (typeof safeObj.name === 'string' && safeObj.name.trim()) ||
    (typeof safeObj.title === 'string' && safeObj.title.trim()) ||
    (typeof rawProject.title === 'string' && rawProject.title.trim()) ||
    (typeof rawProject.name === 'string' && rawProject.name.trim()) ||
    (typeof rawVisual.title === 'string' && rawVisual.title.trim()) ||
    options?.fallbackName?.trim() ||
    'BornoMotion Scene Project';

  const rawAr =
    options?.overrideAspectRatio ||
    options?.aspectRatio ||
    rawVisual.aspectRatio ||
    rawVisual.aspect_ratio ||
    rawProject.aspectRatio ||
    rawProject.aspect_ratio ||
    safeObj.aspectRatio ||
    safeObj.aspect_ratio ||
    '9:16';
  const aspectRatio: AspectRatio =
    rawAr === '16:9' || rawAr === '1:1' || rawAr === '4:5' || rawAr === '9:16'
      ? rawAr
      : '9:16';

  const hasAnySubtitleOrNarration = scenes.some((s) =>
    Boolean(s.subtitleText?.trim() || s.narration?.trim()),
  );
  const captionEnabled =
    typeof rawVisual.captionEnabled === 'boolean'
      ? rawVisual.captionEnabled
      : typeof safeObj.captionEnabled === 'boolean'
        ? safeObj.captionEnabled
        : hasAnySubtitleOrNarration || true;

  const firstSceneCaptionAnim = scenes.find((s) => s.captionAnimation)?.captionAnimation;
  const rawCaptionStyle =
    rawVisual.captionStyle ||
    rawVisual.captionAnimation ||
    rawVisual.caption_style ||
    safeObj.captionStyle ||
    safeObj.captionAnimation ||
    firstSceneCaptionAnim ||
    'word-highlight';

  const resolvedFps =
    rawVisual.fps === 24 || rawProject.fps === 24 || safeObj.fps === 24 ? 24 : 30;
  const resolvedFont =
    rawVisual.fontFamily ||
    rawVisual.font_family ||
    rawFonts.bangla ||
    rawFonts.primary ||
    safeObj.fontFamily ||
    'Hind Siliguri';

  const visual: ProjectVisualSettings = {
    title: resolvedTitle,
    topic: String(
      rawVisual.topic ?? rawProject.topic ?? safeObj.topic ?? safeObj.description ?? resolvedTitle,
    ),
    aspectRatio,
    fps: resolvedFps as 24 | 30,
    primaryColor: String(rawVisual.primaryColor ?? rawColorPalette.primary ?? '#10B981'),
    secondaryGoldColor: String(
      rawVisual.secondaryGoldColor ?? rawColorPalette.secondary ?? '#E5B84B',
    ),
    backgroundColor: String(rawVisual.backgroundColor ?? rawColorPalette.background ?? '#06140F'),
    textColor: String(rawVisual.textColor ?? rawColorPalette.text ?? '#ECFDF5'),
    accentColor: String(
      rawVisual.accentColor ?? rawColorPalette.accent ?? rawColorPalette.primary ?? '#34D399',
    ),
    highlightColor: String(
      rawVisual.highlightColor ?? rawColorPalette.secondary ?? '#FDE68A',
    ),
    autoColorPalette: Boolean(rawVisual.autoColorPalette ?? false),
    captionEnabled,
    captionSize: Number(rawVisual.captionSize) || 28,
    captionBackground: String(rawVisual.captionBackground ?? 'rgba(6, 20, 15, 0.82)'),
    captionTextColor: String(rawVisual.captionTextColor ?? rawColorPalette.text ?? '#ECFDF5'),
    captionStyle: rawCaptionStyle as any,
    captionAlign: (rawVisual.captionAlign === 'left' || rawVisual.captionAlign === 'right'
      ? rawVisual.captionAlign
      : 'center') as 'left' | 'center' | 'right',
    // End card is enabled ONLY if explicitly set to true in the imported JSON so scene durations sum accurately
    endCardEnabled: Boolean(rawVisual.endCardEnabled === true),
    endCardText: String(rawVisual.endCardText ?? 'BornoMotion Studio দিয়ে তৈরি'),
    endCardDurationSec: Number(rawVisual.endCardDurationSec) || 2,
    logoDataUrl: typeof rawVisual.logoDataUrl === 'string' ? rawVisual.logoDataUrl : undefined,
    logoPosition: (rawVisual.logoPosition === 'top-left' ||
    rawVisual.logoPosition === 'bottom-left' ||
    rawVisual.logoPosition === 'bottom-right'
      ? rawVisual.logoPosition
      : 'top-right') as 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
    fontFamily: resolvedFont as any,
  };

  const bgMusicField = rawAudio.background_music ?? rawAudio.backgroundMusic;
  const rawMusicStyle =
    rawAudio.musicStyle ??
    rawAudio.music_style ??
    (typeof bgMusicField === 'string'
      ? bgMusicField
      : bgMusicField && typeof bgMusicField === 'object'
        ? bgMusicField.style ?? bgMusicField.type ?? bgMusicField.mood
        : undefined) ??
    safeObj.musicStyle ??
    'ambient-pad';
  const audio: ProjectAudioSettings = {
    narrationProvider: (rawAudio.narrationProvider === 'elevenlabs' ||
    rawAudio.narrationProvider === 'cartesia'
      ? rawAudio.narrationProvider
      : 'none') as 'none' | 'elevenlabs' | 'cartesia',
    voiceId: String(rawAudio.voiceId ?? ''),
    voiceModel: String(rawAudio.voiceModel ?? ''),
    voiceoverDataUrl:
      typeof rawAudio.voiceoverDataUrl === 'string' ? rawAudio.voiceoverDataUrl : undefined,
    voiceoverFileName:
      typeof rawAudio.voiceoverFileName === 'string' ? rawAudio.voiceoverFileName : undefined,
    musicStyle: rawMusicStyle as any,
    musicVolume:
      typeof rawAudio.musicVolume === 'number'
        ? rawAudio.musicVolume
        : typeof bgMusicField?.volume === 'number'
          ? bgMusicField.volume
          : 0.35,
    sfxVolume: typeof rawAudio.sfxVolume === 'number' ? rawAudio.sfxVolume : 0.6,
    autoSfx: typeof rawAudio.autoSfx === 'boolean' ? rawAudio.autoSfx : true,
    fadeOutEnabled: typeof rawAudio.fadeOutEnabled === 'boolean' ? rawAudio.fadeOutEnabled : true,
    fadeStartSec: typeof rawAudio.fadeStartSec === 'number' ? rawAudio.fadeStartSec : 1.5,
  };

  const id =
    options?.id ||
    (typeof safeObj.id === 'string' && safeObj.id.trim()) ||
    `bm-scene-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const serializedJson = JSON.stringify(
    {
      name: resolvedTitle,
      description: safeObj.description || '',
      projectType: 'bornomotion-scenes',
      entryFile: 'project.json',
      theme: safeObj.theme || rawProject.theme || 'Creative',
      language: normalizeLanguageValue(safeObj.language ?? rawProject.language),
      visual,
      audio,
      scenes,
    },
    null,
    2,
  );

  const files =
    options?.files && options.files.length > 0
      ? options.files.map((f) =>
          f.path.replace(/^\/+/, '') === 'project.json' ? { ...f, content: serializedJson } : f,
        )
      : [{ path: 'project.json', content: serializedJson, language: 'json' as const }];

  return {
    id,
    name: resolvedTitle,
    description:
      (typeof safeObj.description === 'string' && safeObj.description.trim()) ||
      (typeof rawProject.topic === 'string' && rawProject.topic.trim()) ||
      `Imported BornoMotion Scene JSON (${scenes.length} scenes)`,
    projectType: 'bornomotion-scenes' as const,
    entryFile: 'project.json',
    theme: (safeObj.theme || rawProject.theme || 'Creative') as ProjectTheme,
    language: normalizeLanguageValue(safeObj.language ?? rawProject.language),
    createdAt: typeof safeObj.createdAt === 'string' ? safeObj.createdAt : now,
    updatedAt: now,
    visual,
    audio,
    scenes,
    files,
    checkpoints: [
      {
        id: `chk-import-${Date.now().toString(36)}`,
        createdAt: now,
        label: 'Initial Scene JSON Import',
        author: 'system' as const,
        summary: `Imported BornoMotion Scene JSON (${scenes.length} scenes, ${aspectRatio})`,
        snapshot: {
          projectType: 'bornomotion-scenes' as const,
          entryFile: 'project.json',
          scenes: structuredClone(scenes),
          files: structuredClone(files),
          visual: structuredClone(visual),
          audio: structuredClone(audio),
        },
      },
    ],
    importMeta: {
      sourceType: options?.sourceType || 'paste',
      sourceOrigin: options?.sourceOrigin,
      detectedFramework: 'BornoMotion Scene JSON',
      isStaticContent: false,
      dependencies: {},
      warnings: [],
    },
  };
}

/**
 * Normalizes a BornoMotion html-css-js project envelope (projectType
 * "html-css-js", entryFile, scenes as timeline metadata, files array with
 * index.html / styles.css / script.js) into a complete BornoProject.
 *
 * Unlike the scene normalizer, the code files are the project — they are
 * extracted into `files` as real editable files and the entry file stays
 * the HTML entry (never project.json). The scenes are kept as normalized
 * timeline metadata (titles + durations); the HTML itself is the visual
 * truth, so no project.json with a "scenes" array is stored — otherwise a
 * later re-bundle would misdetect the project as bornomotion-scenes again.
 * Total duration = sum of scene durations.
 */
export function normalizeImportedHtmlCssJsProject(
  rawObj: Record<string, any>,
  options?: {
    id?: string;
    fallbackName?: string;
    overrideName?: string;
    projectName?: string;
    overrideAspectRatio?: AspectRatio;
    aspectRatio?: AspectRatio;
    sourceType?: 'paste' | 'file' | 'zip' | 'github' | 'url' | 'ai-code' | 'template' | 'prompt';
    sourceOrigin?: string;
  },
): {
  id: string;
  name: string;
  description: string;
  projectType: 'html-css-js';
  entryFile: string;
  theme: ProjectTheme;
  language: ContentLanguage;
  createdAt: string;
  updatedAt: string;
  visual: ProjectVisualSettings;
  audio: ProjectAudioSettings;
  scenes: SceneItem[];
  files: Array<{
    path: string;
    content: string;
    language: any;
    sizeBytes?: number;
    isBinaryDataUrl?: boolean;
    mimeType?: string;
  }>;
  checkpoints: any[];
  importMeta: any;
} {
  const safeObj = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const rawProject = (
    safeObj.project && typeof safeObj.project === 'object' ? safeObj.project : {}
  ) as Record<string, any>;
  const rawScenes = Array.isArray(safeObj.scenes)
    ? safeObj.scenes
    : Array.isArray(rawProject.scenes)
      ? rawProject.scenes
      : [];
  const now = new Date().toISOString();
  const scenes: SceneItem[] = rawScenes.map((sc: any, idx: number) =>
    normalizeImportedSceneItem(sc, idx),
  );
  const files = normalizeHtmlCssJsProjectFiles(safeObj.files ?? rawProject.files);
  const entryFile = resolveHtmlCssJsEntryFile(safeObj, files);
  const rawVisual = (
    safeObj.visual && typeof safeObj.visual === 'object'
      ? safeObj.visual
      : rawProject.visual && typeof rawProject.visual === 'object'
        ? rawProject.visual
        : {}
  ) as Record<string, any>;
  const rawAudio = (
    safeObj.audio && typeof safeObj.audio === 'object'
      ? safeObj.audio
      : rawProject.audio && typeof rawProject.audio === 'object'
        ? rawProject.audio
        : {}
  ) as Record<string, any>;

  const resolvedTitle =
    options?.overrideName?.trim() ||
    options?.projectName?.trim() ||
    (typeof safeObj.name === 'string' && safeObj.name.trim()) ||
    (typeof safeObj.title === 'string' && safeObj.title.trim()) ||
    (typeof rawVisual.title === 'string' && rawVisual.title.trim()) ||
    options?.fallbackName?.trim() ||
    'HTML/CSS/JS Project';

  const rawAr =
    options?.overrideAspectRatio ||
    options?.aspectRatio ||
    rawVisual.aspectRatio ||
    rawVisual.aspect_ratio ||
    rawProject.aspectRatio ||
    rawProject.aspect_ratio ||
    safeObj.aspectRatio ||
    safeObj.aspect_ratio ||
    '9:16';
  const aspectRatio: AspectRatio =
    rawAr === '16:9' || rawAr === '1:1' || rawAr === '4:5' || rawAr === '9:16'
      ? rawAr
      : '9:16';

  const visual: ProjectVisualSettings = {
    title: resolvedTitle,
    topic: String(
      rawVisual.topic ?? rawProject.topic ?? safeObj.topic ?? safeObj.description ?? resolvedTitle,
    ),
    aspectRatio,
    fps: rawVisual.fps === 24 || rawProject.fps === 24 || safeObj.fps === 24 ? 24 : 30,
    primaryColor: String(rawVisual.primaryColor ?? '#10B981'),
    secondaryGoldColor: String(rawVisual.secondaryGoldColor ?? '#E5B84B'),
    backgroundColor: String(rawVisual.backgroundColor ?? '#06140F'),
    textColor: String(rawVisual.textColor ?? '#ECFDF5'),
    accentColor: String(rawVisual.accentColor ?? '#34D399'),
    highlightColor: String(rawVisual.highlightColor ?? '#FDE68A'),
    autoColorPalette: Boolean(rawVisual.autoColorPalette ?? false),
    captionEnabled:
      typeof rawVisual.captionEnabled === 'boolean' ? rawVisual.captionEnabled : false,
    captionSize: Number(rawVisual.captionSize) || 28,
    captionBackground: String(rawVisual.captionBackground ?? 'rgba(6, 20, 15, 0.82)'),
    captionTextColor: String(rawVisual.captionTextColor ?? '#ECFDF5'),
    captionStyle: (rawVisual.captionStyle ?? 'word-highlight') as any,
    captionAlign: (rawVisual.captionAlign === 'left' || rawVisual.captionAlign === 'right'
      ? rawVisual.captionAlign
      : 'center') as 'left' | 'center' | 'right',
    endCardEnabled: Boolean(rawVisual.endCardEnabled === true),
    endCardText: String(rawVisual.endCardText ?? 'BornoMotion Studio দিয়ে তৈরি'),
    endCardDurationSec: Number(rawVisual.endCardDurationSec) || 2,
    logoDataUrl: typeof rawVisual.logoDataUrl === 'string' ? rawVisual.logoDataUrl : undefined,
    logoPosition: (rawVisual.logoPosition === 'top-left' ||
    rawVisual.logoPosition === 'bottom-left' ||
    rawVisual.logoPosition === 'bottom-right'
      ? rawVisual.logoPosition
      : 'top-right') as 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
    fontFamily: (rawVisual.fontFamily ?? 'Hind Siliguri') as any,
  };

  const audio: ProjectAudioSettings = {
    narrationProvider: (rawAudio.narrationProvider === 'elevenlabs' ||
    rawAudio.narrationProvider === 'cartesia'
      ? rawAudio.narrationProvider
      : 'none') as 'none' | 'elevenlabs' | 'cartesia',
    voiceId: String(rawAudio.voiceId ?? ''),
    voiceModel: String(rawAudio.voiceModel ?? ''),
    voiceoverDataUrl:
      typeof rawAudio.voiceoverDataUrl === 'string' ? rawAudio.voiceoverDataUrl : undefined,
    voiceoverFileName:
      typeof rawAudio.voiceoverFileName === 'string' ? rawAudio.voiceoverFileName : undefined,
    musicStyle: (rawAudio.musicStyle ?? rawAudio.music_style ?? 'ambient-pad') as any,
    musicVolume: typeof rawAudio.musicVolume === 'number' ? rawAudio.musicVolume : 0.35,
    sfxVolume: typeof rawAudio.sfxVolume === 'number' ? rawAudio.sfxVolume : 0.6,
    autoSfx: typeof rawAudio.autoSfx === 'boolean' ? rawAudio.autoSfx : false,
    fadeOutEnabled: typeof rawAudio.fadeOutEnabled === 'boolean' ? rawAudio.fadeOutEnabled : true,
    fadeStartSec: typeof rawAudio.fadeStartSec === 'number' ? rawAudio.fadeStartSec : 1.5,
  };

  const id =
    options?.id ||
    (typeof safeObj.id === 'string' && safeObj.id.trim()) ||
    `bm-code-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  return {
    id,
    name: resolvedTitle,
    description:
      (typeof safeObj.description === 'string' && safeObj.description.trim()) ||
      (typeof rawProject.topic === 'string' && rawProject.topic.trim()) ||
      `Imported HTML/CSS/JS project (${files.length} files, ${htmlCssJsTotalDurationSec(scenes)}s)`,
    projectType: 'html-css-js' as const,
    entryFile,
    theme: (safeObj.theme || rawProject.theme || 'Tech') as ProjectTheme,
    language: normalizeLanguageValue(safeObj.language ?? rawProject.language),
    createdAt: typeof safeObj.createdAt === 'string' ? safeObj.createdAt : now,
    updatedAt: now,
    visual,
    audio,
    scenes,
    files,
    checkpoints: [
      {
        id: `chk-import-${Date.now().toString(36)}`,
        createdAt: now,
        label: 'Initial Code Import',
        author: 'system' as const,
        summary: `Imported HTML/CSS/JS project (${files.length} files, ${aspectRatio})`,
        snapshot: {
          projectType: 'html-css-js' as const,
          entryFile,
          scenes: structuredClone(scenes),
          files: structuredClone(files),
          visual: structuredClone(visual),
          audio: structuredClone(audio),
        },
      },
    ],
    importMeta: {
      sourceType: options?.sourceType || 'paste',
      sourceOrigin: options?.sourceOrigin,
      detectedFramework: 'HTML / CSS / JS Motion',
      isStaticContent: false,
      dependencies: {},
      warnings: [],
    },
  };
}

/**
 * Ensures any BornoProject whose projectType is 'bornomotion-scenes' (or that has a scene JSON in project.files)
 * has its scenes, visual, and audio fully hydrated and normalized.
 */
export function hydrateBornoSceneProjectIfNeeded<T extends Record<string, any>>(project: T): T {
  if (!project || typeof project !== 'object') {
    return project;
  }

  // If project already has scenes, normalize each scene item so elements/effects/sfx/audioCue are never dropped
  if (Array.isArray(project.scenes) && project.scenes.length > 0) {
    const normalizedScenes = project.scenes.map((sc: any, idx: number) =>
      normalizeImportedSceneItem(sc, idx),
    );
    return {
      ...project,
      scenes: normalizedScenes,
    };
  }

  // If project has scenes: [] (for example from an un-reloaded server or raw file import), look inside project.files
  const files: Array<{ path: string; content: string; language?: any }> = Array.isArray(
    project.files,
  )
    ? project.files
    : [];
  const jsonFile =
    files.find((f) => f.path.replace(/^\/+/, '').toLowerCase().endsWith('project.json')) ||
    files.find((f) => f.path.toLowerCase().endsWith('.json'));

  if (jsonFile && typeof jsonFile.content === 'string') {
    const attempt = extractBornoSceneJsonAttempt(jsonFile.content);
    if (
      attempt.parsed &&
      isBornoSceneJsonObject(attempt.parsed) &&
      Array.isArray(attempt.parsed.scenes) &&
      attempt.parsed.scenes.length > 0
    ) {
      const norm = normalizeImportedBornoSceneProject(attempt.parsed, {
        id: project.id,
        projectName: project.name,
        files: project.files,
        sourceType: project.importMeta?.sourceType || 'paste',
        sourceOrigin: project.importMeta?.sourceOrigin,
      });
      return {
        ...project,
        name: norm.name,
        description: norm.description,
        projectType: 'bornomotion-scenes',
        entryFile: project.entryFile || 'project.json',
        theme: norm.theme,
        language: norm.language,
        visual: norm.visual,
        audio: norm.audio,
        scenes: norm.scenes,
      };
    }
  }

  return project;
}

export const BORNO_AGENT_CATALOG_INSTRUCTIONS = `
===================================================================
BORNO MOTION AGENT — COMPLETE CATALOG + INSTRUCTIONS
===================================================================
SOUND EFFECTS (102): ${SFX_TYPES.join(', ')}
ELEMENTS (127): ${EL_TYPES.join(', ')}
EFFECTS / BACKGROUND FX (93): ${FX_TYPES.join(', ')}
CAMERAS (28): ${CAMERAS.join(', ')}
TRANSITIONS (62): ${TRANSITIONS.join(', ')}
TEXT ANIMATIONS (71): ${TEXT_ANIMS.join(', ')}
ELEMENT ANIMATIONS (51): ${EL_ANIMS.join(', ')}
SCENE LOOKS (9): ${LOOKS.join(', ')}
MUSIC STYLES (11): ${MUSIC_STYLES_CATALOG.join(', ')}
CAPTION STYLES (8): ${CAPTION_STYLES_CATALOG.join(', ')}

===================================================================
AGENT WORKFLOW & RULES
===================================================================
1. Choose ONLY from the catalog IDs above for camera, transition, textAnimation, fx, look, elements, sfx, musicStyle, and captionStyle.
2. SOUND FILTER FOR ISLAMIC / CALM VIDEOS: Never use funny/meme/loud sounds (${Array.from(SFX_NOT_ISLAMIC).slice(0, 12).join(', ')}, etc.) in Religious, Emotional, or calm videos. Use soft sounds (bell, chime, ui_pop, whoosh_soft, birds, wind, water, page_flip) instead.
3. VARIETY RULE: Do not repeat the same non-fade transition more than 2 times across the video, and vary textAnimation and camera entrance directions across consecutive scenes. The final scene transition should be "fade" or "fade_to_black".
4. VERBATIM CAPTION RULE: The caption/subtitleText MUST match the scene narration word-for-word (with [bracket] voice tags stripped). Never paraphrase or abbreviate captions.
5. CAPTION STYLE SELECTION:
   - Explainer / Education / Tech: word_highlight or highlight_sweep
   - Religious / Story / Documentary / Emotional: soft_slide_up or caption_box
   - Motivational / Shorts / Reels / High-Energy: word_pop, zoom_punch, word_grow, or elastic
`;

/**
 * COMPACT CATALOG — the same catalog, cut down for the Master Orchestrator
 * prompt. The full block above costs 8,568 chars (~2,142 tokens); on a
 * TPM-ceilinged provider (Groq free: 8,000 TPM) that alone eats a quarter
 * of the budget before the model writes a word. The compact list keeps a
 * curated subset per category — enough distinct IDs for 4–8 scenes to
 * differ in camera, transition, textAnimation, fx and sfx — plus the
 * three rules that are not stated anywhere else (sound filter, variety,
 * caption-style pick). The per-skill SKILL VISUAL POOL in the DESIGN
 * DIRECTOR RULES (server/designDirector.ts) is the preferred subset;
 * unknown IDs are coerced to defaults by the post-pass normalizers
 * (normalizeCameraId etc.), so an invented ID can never reach a project.
 * Every ID below must exist in the full catalog — tests assert that, so
 * a rename in the full lists fails loudly instead of silently shrinking
 * the compact pool.
 */
export const COMPACT_CATALOG_CAMERAS = [
  'zoom_in', 'zoom_out', 'pan_left_to_right', 'pan_right_to_left', 'tilt_up',
  'tilt_down', 'static', 'ken_burns', 'parallax', 'bounce_zoom_beat',
];
export const COMPACT_CATALOG_TRANSITIONS = [
  'fade', 'cut', 'slide_left', 'slide_right', 'slide_up', 'slide_down',
  'zoom', 'dissolve', 'wipe', 'glitch', 'zoom_blur', 'fade_to_black',
];
export const COMPACT_CATALOG_TEXT_ANIMS = [
  'fade_up', 'pop', 'slide_up', 'word_by_word', 'typewriter', 'bounce',
  'zoom_in', 'highlight_sweep', 'caption_bounce', 'text_slam', 'hormozi_pop', 'fade',
];
export const COMPACT_CATALOG_FX = [
  'geometric', 'rays', 'sparkles', 'glow', 'grain', 'confetti', 'bokeh',
  'light_leak', 'vignette_pulse', 'aurora',
];
export const COMPACT_CATALOG_LOOKS = [
  'cool', 'sepia', 'bw', 'high_contrast', 'faded', 'vivid', 'golden_hour',
  'moonlight', 'dreamy',
];
export const COMPACT_CATALOG_ELEMENTS = [
  'counter', 'progress_bar', 'mosque', 'lantern', 'crescent', 'moon_full',
  'book', 'tree', 'palm_tree', 'mountain', 'bird', 'butterfly', 'flower',
  'sun', 'cloud', 'lightbulb', 'key', 'clock', 'globe', 'rocket', 'trophy',
  'medal', 'crown', 'heart', 'star', 'face_smile', 'face_shock', 'face_think',
  'face_cry', 'stick_figure', 'hammer', 'pen', 'sparkle', 'hand_open',
  'bell_icon', 'map_pin', 'coin_stack', 'magnifier', 'phone_frame',
  'laptop_frame', 'play_button', 'thumbs_up',
];
export const COMPACT_CATALOG_ELEMENT_ANIMS = [
  'pop', 'fade', 'pulse', 'float', 'draw', 'slide_up', 'bounce', 'none',
];
export const COMPACT_CATALOG_SFX = [
  'whoosh', 'whoosh_soft', 'ding', 'chime', 'bell', 'pop', 'click', 'ui_pop',
  'success', 'tick', 'sparkle', 'page_flip', 'water', 'wind',
];

export const BORNO_AGENT_CATALOG_COMPACT = `COMPACT CATALOG — valid IDs for this video. Pick camera, transition, textAnimation, fx, look, elements and sfx ONLY from these lists (unknown IDs are replaced with defaults — never invent one):
CAMERAS (${COMPACT_CATALOG_CAMERAS.length}): ${COMPACT_CATALOG_CAMERAS.join(', ')}
TRANSITIONS (${COMPACT_CATALOG_TRANSITIONS.length}): ${COMPACT_CATALOG_TRANSITIONS.join(', ')}
TEXT ANIMATIONS (${COMPACT_CATALOG_TEXT_ANIMS.length}): ${COMPACT_CATALOG_TEXT_ANIMS.join(', ')}
EFFECTS / FX (${COMPACT_CATALOG_FX.length}): ${COMPACT_CATALOG_FX.join(', ')}
SCENE LOOKS (${COMPACT_CATALOG_LOOKS.length}): ${COMPACT_CATALOG_LOOKS.join(', ')}
ELEMENTS (${COMPACT_CATALOG_ELEMENTS.length}): ${COMPACT_CATALOG_ELEMENTS.join(', ')}
ELEMENT ANIMATIONS (${COMPACT_CATALOG_ELEMENT_ANIMS.length}): ${COMPACT_CATALOG_ELEMENT_ANIMS.join(', ')}
SOUND EFFECTS (${COMPACT_CATALOG_SFX.length}): ${COMPACT_CATALOG_SFX.join(', ')}
RULES: (1) ISLAMIC / CALM videos: never use funny/meme/loud sounds (vine_boom, airhorn, boing, record_scratch, cartoon_bonk, etc.); use soft sounds (bell, chime, ui_pop, whoosh_soft, birds, wind, water, page_flip). (2) VARIETY: never repeat the same non-fade transition more than 2 times; vary textAnimation and camera across consecutive scenes; final scene transition = fade or fade_to_black. (3) CAPTION STYLE: Explainer/Tech → word_highlight or highlight_sweep; Religious/Story/Emotional → soft_slide_up or caption_box; Motivational/Reels → word_pop, zoom_punch, word_grow or elastic.`;
