/* True SBL: AI food scan. Builds the prompt, prepares photos and video frames, calls Claude. */
(function (root) {
  'use strict';

  const MODEL = 'claude-opus-5-5';

  function buildPrompt(opts) {
    opts = opts || {};
    const frames = opts.frameCount || 1;
    const fromVideo = !!opts.fromVideo;
    const lines = [];
    lines.push('You are a registered dietitian and food scientist who specialises in Indian cuisine in every region, home cooking as well as restaurant and street food. Estimate the calories and macros of the meal in the attached ' + (fromVideo ? frames + ' frames sampled in order from one short video' : (frames > 1 ? frames + ' photos' : 'photo')) + '.');
    if (fromVideo || frames > 1) lines.push('All images show the SAME meal from different angles or moments. Count each item once; do not add up the same dish seen in several frames. Use the extra angles to judge depth, bowl size and portion.');
    lines.push('');
    lines.push('How to estimate accurately:');
    lines.push('1. Identify every separate item, including sides: each katori in a thali, chutneys, pickle (achaar), papad, salad, raita, sweets, drinks. Name dishes by their usual Indian name and give regional specifics (for example Hyderabadi vs Kolkata vs Malabar biryani; Punjabi vs Udupi; Gujarati dal is sweeter; Kerala dishes often use coconut oil).');
    lines.push('2. Judge portion size from references in the frame: a standard steel thali is about 28-30 cm across, a katori holds about 150 ml, a dinner plate about 26 cm, a tablespoon about 15 ml, an adult hand about 18 cm. State the grams you assumed.');
    lines.push('3. Breads: count rotis, parathas, puris, naans. A plain phulka is about 30-35 g and 80-90 kcal; with ghee about 120 kcal; a plain paratha about 250 kcal; aloo paratha about 290 kcal; butter naan about 300 kcal; a puri about 100 kcal. Look for ghee or butter shine.');
    lines.push('4. Rice: one katori of cooked rice is about 150 g and 195 kcal. Biryani and pulao carry extra ghee or oil.');
    lines.push('5. Hidden fats matter most in Indian food. Look for an oil or ghee layer on gravies, tadka on dal, cream or malai, butter dollops, fried items (pakora, puri, samosa, vada), cashew or coconut paste. Restaurant and dhaba curries usually have 2-3 times the oil of home cooking. Add these fats into the item they belong to and mention them in cooking_fat_note.');
    lines.push('6. Sweets and drinks: account for sugar syrup (gulab jamun, jalebi), sugar in chai or lassi, and fried snacks.');
    lines.push('7. Be realistic, not optimistic. When unsure between two portion sizes, pick the more likely one and lower the confidence.');
    if (opts.style === 'restaurant') lines.push('The user says this is restaurant, dhaba or street food: assume restaurant oil and butter levels.');
    else if (opts.style === 'home') lines.push('The user says this is home cooked: assume moderate home oil levels unless you can see more.');
    if (opts.region && opts.region !== 'any') lines.push('The user usually eats ' + opts.region + ' Indian food; use that as a prior when a dish is ambiguous.');
    if (opts.note) lines.push('The user adds this note about the meal (trust it over what you see when they conflict): "' + String(opts.note).slice(0, 500).replace(/"/g, "'") + '"');
    lines.push('');
    lines.push('If the images show no food, return an empty items array and put the reason in "error".');
    lines.push('');
    lines.push('Reply with only one JSON object, no other text, in this shape:');
    lines.push('{"dish_summary": string, "cuisine_region": string, "items": [{"name": string, "portion_desc": string, "grams": number, "kcal": number, "protein_g": number, "carbs_g": number, "fat_g": number, "fiber_g": number, "cooking_fat_note": string, "confidence": number between 0 and 1}], "hidden_fats_note": string, "assumptions": [string], "follow_up_question": string, "error": string}');
    lines.push('Example item: {"name": "Dal tadka", "portion_desc": "1 katori", "grams": 150, "kcal": 180, "protein_g": 8, "carbs_g": 20, "fat_g": 7, "fiber_g": 4, "cooking_fat_note": "about 1 tsp ghee tadka", "confidence": 0.75}');
    lines.push('kcal for each item must roughly equal 4*protein + 4*carbs + 9*fat. follow_up_question is one short question that would most improve the estimate (for example how many rotis were eaten), or an empty string.');
    return lines.join('\n');
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('This image could not be read. Try a JPEG or PNG.'));
      img.src = src;
    });
  }

  function canvasToBlob(canvas, quality) {
    return new Promise((resolve, reject) => {
      if (canvas.toBlob) canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image.'))), 'image/jpeg', quality);
      else reject(new Error('Canvas export is not supported in this browser.'));
    });
  }

  function drawScaled(source, w, h, maxSide) {
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.drawImage(source, 0, 0, cw, ch);
    return c;
  }

  // Downscale any picked image to a JPEG blob (max side 1280 px).
  async function prepareImage(file, maxSide) {
    maxSide = maxSide || 1280;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const c = drawScaled(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxSide);
      return await canvasToBlob(c, 0.85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function frameTimes(duration, count) {
    if (!(duration > 0) || !Number.isFinite(duration)) return [0];
    const n = Math.max(1, count);
    const out = [];
    for (let i = 0; i < n; i++) out.push(Math.min(duration - 0.05, duration * (i + 0.5) / n));
    return out.map((t) => Math.max(0, t));
  }

  function seek(video, t) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('Timed out reading the video.')); }, 8000);
      function cleanup() { clearTimeout(timer); video.removeEventListener('seeked', ok); video.removeEventListener('error', bad); }
      function ok() { cleanup(); resolve(); }
      function bad() { cleanup(); reject(new Error('This video could not be read. Try an MP4 recorded on your phone.')); }
      video.addEventListener('seeked', ok);
      video.addEventListener('error', bad);
      video.currentTime = t;
    });
  }

  // Sample evenly spaced frames from a video file as JPEG blobs.
  async function sampleVideoFrames(file, count, maxSide) {
    count = Math.max(1, Math.min(count || 6, 10));
    maxSide = maxSide || 1024;
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    video.setAttribute('playsinline', '');
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out loading the video.')), 15000);
        video.onloadeddata = () => { clearTimeout(timer); resolve(); };
        video.onerror = () => { clearTimeout(timer); reject(new Error('This video format is not supported here. Try MP4 or WebM.')); };
        video.src = url;
      });
      let duration = video.duration;
      if (!Number.isFinite(duration)) {
        // Some recorders write no duration until the end is seeked.
        try { await seek(video, 1e6); duration = video.duration; } catch (e) { duration = 0; }
      }
      const times = frameTimes(duration, count);
      const blobs = [];
      for (const t of times) {
        await seek(video, t);
        const w = video.videoWidth, h = video.videoHeight;
        if (!w || !h) throw new Error('This video has no picture track.');
        const c = drawScaled(video, w, h, maxSide);
        blobs.push(await canvasToBlob(c, 0.82));
      }
      return blobs;
    } finally {
      video.removeAttribute('src');
      try { video.load(); } catch (e) { /* ignore */ }
      URL.revokeObjectURL(url);
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(new Error('Could not read image.'));
      r.readAsDataURL(blob);
    });
  }

  // Direct Claude API call (standalone mode, user's own key).
  async function callApi(apiKey, prompt, blobs, signal) {
    const content = [];
    for (const b of blobs) {
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await blobToBase64(b) } });
    }
    content.push({ type: 'text', text: prompt });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'high' },
        fallbacks: 'default',
        messages: [{ role: 'user', content }]
      })
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : 'HTTP ' + res.status;
      const err = new Error(res.status === 401 ? 'Your API key was rejected. Check it in Settings.' : res.status === 429 ? 'Rate limited by the API. Wait a minute and try again.' : 'Claude API error: ' + msg);
      err.code = res.status === 401 ? 'bad_key' : 'api_error';
      throw err;
    }
    if (data.stop_reason === 'refusal') throw new Error('Claude declined to analyse this image.');
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    if (!text.trim()) throw new Error('Claude returned an empty answer. Try again.');
    return text;
  }

  // In claude.ai: the artifact's built-in Claude access (no key needed).
  async function callSample(sample, prompt, blobs, signal) {
    try {
      const res = await sample(prompt, { images: blobs, model: MODEL, modelTier: 'complex', effort: 'high', signal, cache: false });
      return res.text;
    } catch (e) {
      const code = e && e.code;
      const map = {
        not_granted: 'Claude access was not allowed for this app. Reload and allow it to use AI scans.',
        rate_limited: 'Too many scans right now. Wait a bit and try again.',
        image_rejected: 'That image could not be used. Try a different photo.',
        images_unavailable: 'Image scans are not available in this view.',
        refused: 'Claude declined to analyse this image.',
        session_expired: 'Your session expired. Sign in to Claude again.',
        sampling_disabled: 'Claude is not available for this account.',
        cancelled: 'Scan cancelled.'
      };
      const err = new Error(map[code] || 'The AI scan failed. Try again.');
      err.code = code || 'upstream_error';
      throw err;
    }
  }

  const api = { MODEL, buildPrompt, prepareImage, sampleVideoFrames, frameTimes, blobToBase64, callApi, callSample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TSL_AI = api;
})(typeof self !== 'undefined' ? self : this);
