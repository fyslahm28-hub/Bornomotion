// server/illustrationPrompt.ts — teaches the model to draw a small flat SVG picture per scene (works with any text model).
export const ILLUSTRATION_PROMPT = `ILLUSTRATIONS (REQUIRED for every scene with a concrete subject — the picture is what the viewer watches; a scene without one shows only a gradient)
Add "illustrationSvg": ONE flat-vector SVG picture of what THIS scene's narration is about (a person, object, place, chart-like shape).
SVG rules: <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"> ... </svg>; max 14 shapes (rect, circle, ellipse, path, polygon, line, g); flat fills only (no gradients, filters, images, scripts, <text>, <style>); transparent background (no full-size rect);
palette: 3–5 colours that suit the scene and contrast with a dark background; keep the subject centred and simple; max 1800 characters.
Skip the field (omit it) for abstract scenes, quote scenes and the end card. Never put words inside the picture.`;
