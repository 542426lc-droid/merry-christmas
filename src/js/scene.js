
(() => {
  'use strict';
  const baseHtmlSnapshot = '<!doctype html>\n' + document.documentElement.outerHTML;
  const { THREE: T, Reflector } = window.IceTreeEngine;
  const stage = document.querySelector('#stage');
  const canvas = document.querySelector('#world');
  const still = document.querySelector('#still');
  const codeTexture = document.querySelector('.code-texture');
  const code = window.createSceneTypewriter(codeTexture, document.querySelector('#scene-main'));
  const replayButton = document.querySelector('#replay');
  const shotButton = document.querySelector('#shot');
  const customizeButton = document.querySelector('#customize');
  const gestureButton = document.querySelector('#gesture');
  const gestureDock = document.querySelector('#gesture-dock');
  const gestureLabel = document.querySelector('#gesture-label');
  const gestureClose = document.querySelector('#gesture-close');
  const gestureVideo = document.querySelector('#gesture-video');
  const gestureCanvas = document.querySelector('#gesture-canvas');
  const heroTitle = document.querySelector('.hero-title');
  const heroEyebrow = heroTitle.querySelector('.hero-eyebrow');
  const heroRule = heroTitle.querySelector('.hero-rule');
  const heroSub = heroTitle.querySelector('.hero-sub');
  const title = heroTitle.querySelector('h1');
  const titleInk = title.querySelector('.ink');
  const cardGreeting = document.querySelector('#card-greeting');
  const toastNode = document.querySelector('#toast');
  const dropOverlay = document.querySelector('#drop-overlay');
  const cardStudio = document.querySelector('#card-studio');
  const cfgTo = document.querySelector('#cfg-to');
  const cfgTitle = document.querySelector('#cfg-title');
  const cfgMsg = document.querySelector('#cfg-msg');
  const photoUploadInput = document.querySelector('#photo-upload');
  const btnUploadPhotos = document.querySelector('#btn-upload-photos');
  const btnResetPhotos = document.querySelector('#btn-reset-photos');
  const photoStatus = document.querySelector('#photo-status');
  const audioUploadInput = document.querySelector('#audio-upload');
  const btnUploadAudio = document.querySelector('#btn-upload-audio');
  const btnResetAudio = document.querySelector('#btn-reset-audio');
  const audioStatus = document.querySelector('#audio-status');
  const bloomRow = document.querySelector('#bloom-row');
  const cfgBloom = document.querySelector('#cfg-bloom');
  const btnCopyLink = document.querySelector('#btn-copy-link');
  const btnExportHtml = document.querySelector('#btn-export-html');
  const photoFrame = document.querySelector('#photo-frame');
  const ornamentPhoto = photoFrame.querySelector('img');
  const photoCount = photoFrame.querySelector('.photo-count');
  const photoPrev = photoFrame.querySelector('.photo-nav.prev');
  const photoNext = photoFrame.querySelector('.photo-nav.next');
  const defaultPhotos = JSON.parse(document.querySelector('#ornament-photos').textContent);
  let photos = defaultPhotos.slice(), hasCustomPhotos = false;
  let customAudioBase64 = null, customAudioMime = 'audio/mpeg', customAudioName = '';
  let measureTitleHook = null, applyPhotosHook = null, renderSnapshotHook = null, bloomToggleHook = null;

  function classifyHand(lm) {
    if (!lm || lm.length < 21) return null;
    const dist = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
    const palmLen = Math.max(.04, dist(0, 9));
    const palmWid = Math.max(.04, dist(5, 17));
    const palmScale = clamp((palmLen + palmWid) * .5, .04, .9);
    const extended = (tip, pip, mcp) => {
      const tipW = dist(tip, 0);
      return tipW > dist(pip, 0) * 1.10 && tipW > dist(mcp, 0) * 1.22;
    };
    const indexExt = extended(8, 6, 5);
    const middleExt = extended(12, 10, 9);
    const ringExt = extended(16, 14, 13);
    const pinkyExt = extended(20, 18, 17);
    const pinchRatio = dist(4, 8) / palmLen;
    let gesture = 'move';
    if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
      gesture = 'fist';
    } else if (pinchRatio < .38 && (middleExt || ringExt)) {
      gesture = 'pinch';
    } else if (indexExt && middleExt && !ringExt && !pinkyExt) {
      gesture = 'victory';
    } else if (indexExt && middleExt && ringExt && pinkyExt) {
      gesture = 'palm';
    }
    return {
      gesture,
      palmX: 1 - (lm[0].x + lm[9].x) * .5,
      palmY: (lm[0].y + lm[9].y) * .5,
      palmScale,
      pinchRatio,
    };
  }
  window.__classifyHand = classifyHand;

  const HAND_BONES = [
    [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
    [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17],
  ];

  function createHandGestureController(callbacks) {
    let active = false, starting = false, rafId = 0, lastDetect = 0;
    let stream = null, landmarker = null, loadPromise = null;
    const gctx = gestureCanvas?.getContext('2d') || null;
    const setUi = (state, text) => {
      if (gestureDock) gestureDock.dataset.state = state;
      if (gestureLabel && text) gestureLabel.textContent = text;
    };
    const drawSkeleton = (lm, gesture) => {
      if (!gctx || !gestureCanvas) return;
      const cw = gestureCanvas.width, ch = gestureCanvas.height;
      gctx.clearRect(0, 0, cw, ch);
      if (!lm) return;
      const warm = gesture === 'pinch' || gesture === 'victory';
      gctx.save();
      gctx.lineCap = 'round';
      gctx.lineWidth = 2;
      gctx.strokeStyle = warm ? 'rgba(255, 224, 152, 0.85)' : 'rgba(130, 228, 255, 0.84)';
      gctx.beginPath();
      for (const [a, b] of HAND_BONES) {
        gctx.moveTo((1 - lm[a].x) * cw, lm[a].y * ch);
        gctx.lineTo((1 - lm[b].x) * cw, lm[b].y * ch);
      }
      gctx.stroke();
      for (let i = 0; i < lm.length; i++) {
        const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        gctx.fillStyle = tip ? '#fff6dc' : '#8be6ff';
        gctx.beginPath();
        gctx.arc((1 - lm[i].x) * cw, lm[i].y * ch, tip ? 3.5 : 2.1, 0, TAU);
        gctx.fill();
      }
      gctx.restore();
    };
    async function loadLandmarker() {
      if (landmarker) return landmarker;
      if (loadPromise) return loadPromise;
      loadPromise = (async () => {
        const bases = [
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18',
          'https://unpkg.com/@mediapipe/tasks-vision@0.10.18',
        ];
        let visionMod = null, chosenBase = bases[0];
        for (const base of bases) {
          try {
            visionMod = await import(`${base}/vision_bundle.mjs`);
            chosenBase = base;
            break;
          } catch {}
        }
        if (!visionMod?.FilesetResolver || !visionMod?.HandLandmarker) {
          throw new Error('HAND_SDK_UNAVAILABLE');
        }
        const fileset = await visionMod.FilesetResolver.forVisionTasks(`${chosenBase}/wasm`);
        const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
        try {
          landmarker = await visionMod.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: .55,
            minHandPresenceConfidence: .55,
            minTrackingConfidence: .55,
          });
        } catch {
          landmarker = await visionMod.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: .55,
            minHandPresenceConfidence: .55,
            minTrackingConfidence: .55,
          });
        }
        return landmarker;
      })();
      try {
        return await loadPromise;
      } catch (err) {
        loadPromise = null;
        throw err;
      }
    }
    function stop(silent = false) {
      const wasActive = active || starting;
      active = false;
      starting = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
      if (gestureVideo) gestureVideo.srcObject = null;
      drawSkeleton(null);
      if (gestureDock) { gestureDock.hidden = true; gestureDock.dataset.state = 'idle'; }
      if (gestureButton) {
        gestureButton.setAttribute('aria-pressed', 'false');
        gestureButton.title = '开启摄像头手势控制';
        gestureButton.setAttribute('aria-label', '开启摄像头手势控制');
      }
      callbacks.onStop?.();
      if (wasActive && !silent) showToast('手势控制已关闭');
    }
    function loop() {
      rafId = 0;
      if (!active) return;
      const now = performance.now();
      if (!document.hidden && landmarker && gestureVideo && gestureVideo.readyState >= 2 && now - lastDetect >= 34) {
        lastDetect = now;
        try {
          const res = landmarker.detectForVideo(gestureVideo, now);
          const lm = res?.landmarks?.[0] || null;
          const info = lm ? classifyHand(lm) : null;
          drawSkeleton(lm, info?.gesture);
          if (info) {
            setUi('tracked');
            callbacks.onFrame?.(info, now);
          } else {
            setUi('idle', '请将单手放入镜头内');
            callbacks.onFrame?.(null, now);
          }
        } catch {}
      }
      rafId = requestAnimationFrame(loop);
    }
    async function start() {
      if (active || starting) { stop(); return; }
      if (!navigator.mediaDevices?.getUserMedia) {
        showToast('当前环境不支持摄像头，请在 HTTPS 或 localhost 页面开启');
        return;
      }
      starting = true;
      if (gestureDock) gestureDock.hidden = false;
      setUi('loading', '正在请求摄像头权限…');
      if (gestureButton) {
        gestureButton.setAttribute('aria-pressed', 'true');
        gestureButton.title = '关闭摄像头手势控制';
        gestureButton.setAttribute('aria-label', '关闭摄像头手势控制');
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
          audio: false,
        });
        if (!starting) { stop(true); return; }
        gestureVideo.srcObject = stream;
        await gestureVideo.play().catch(() => {});
        setUi('loading', '正在加载手势识别模型…');
        await loadLandmarker();
        if (!starting) { stop(true); return; }
        starting = false;
        active = true;
        lastDetect = 0;
        setUi('idle', '手势就绪 · 伸出单手即可控树');
        showToast('摄像头手势控制已开启');
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        stop(true);
        const name = err?.name || '';
        const msg = String(err?.message || '');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          showToast('摄像头权限被拒绝，请在浏览器地址栏允许访问');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          showToast('未检测到可用摄像头设备');
        } else if (msg === 'HAND_SDK_UNAVAILABLE') {
          showToast('手势识别模型需要联网加载，请检查网络后重试');
        } else {
          showToast('手势控制启动失败，请检查摄像头或网络');
        }
      }
    }
    return { start, stop, isActive: () => active || starting, setLabel: text => { if (gestureLabel && text) gestureLabel.textContent = text; } };
  }

  let gestureStartHook = null, gestureStopHook = null;
  gestureButton?.addEventListener('click', () => gestureStartHook?.());
  gestureClose?.addEventListener('click', () => gestureStopHook?.());

  let toastTimer = 0;
  function showToast(text) {
    clearTimeout(toastTimer);
    toastNode.textContent = text;
    toastNode.hidden = false;
    void toastNode.offsetWidth;
    toastNode.classList.add('visible');
    toastTimer = setTimeout(() => {
      toastNode.classList.remove('visible');
      toastTimer = setTimeout(() => { toastNode.hidden = true; }, 260);
    }, 2400);
  }

  let bakedConfig = {};
  try { bakedConfig = JSON.parse(document.querySelector('#card-config')?.textContent || '{}') || {}; } catch {}
  const urlParams = new URLSearchParams(location.search);
  const cleanText = (val, max) => String(val ?? '').trim().slice(0, max);
  let cardConfig = {
    title: cleanText(urlParams.get('title') ?? bakedConfig.title, 48) || 'Merry Christmas',
    to: cleanText(urlParams.get('to') ?? bakedConfig.to, 24),
    msg: cleanText(urlParams.get('msg') ?? bakedConfig.msg, 80),
  };

  function applyCardConfig(next) {
    cardConfig = {
      title: cleanText(next.title, 48) || 'Merry Christmas',
      to: cleanText(next.to, 24),
      msg: cleanText(next.msg, 80),
    };
    const isZhTitle = /[\u4e00-\u9fff]/.test(cardConfig.title);
    titleInk.textContent = cardConfig.title;
    title.lang = isZhTitle ? 'zh-CN' : 'en';
    heroSub.textContent = isZhTitle ? 'MERRY CHRISTMAS' : 'ICE CRYSTAL AURORA';
    document.title = cardConfig.to ? `${cardConfig.title} · To ${cardConfig.to}` : cardConfig.title;
    const toLabel = cardConfig.to ? (/^(to\s|致)/i.test(cardConfig.to) ? cardConfig.to : `To ${cardConfig.to}`) : '';
    const greetingText = [toLabel, cardConfig.msg].filter(Boolean).join(' · ');
    cardGreeting.textContent = greetingText;
    cardGreeting.hidden = !greetingText;
    measureTitleHook?.();
  }
  applyCardConfig(cardConfig);

  function syncStudioFields() {
    cfgTo.value = cardConfig.to;
    cfgTitle.value = cardConfig.title === 'Merry Christmas' ? '' : cardConfig.title;
    cfgMsg.value = cardConfig.msg;
    photoStatus.textContent = hasCustomPhotos
      ? `当前：已加载 ${photos.length} 张自定义照片`
      : `当前：默认 ${defaultPhotos.length} 张水豚照片`;
    btnResetPhotos.disabled = !hasCustomPhotos;
    audioStatus.textContent = customAudioBase64
      ? `当前：自定义音乐（${customAudioName}）`
      : '当前：默认音乐（Christmas List）';
    btnResetAudio.disabled = !customAudioBase64;
  }

  function buildShareUrl() {
    const target = new URL(location.href);
    target.searchParams.delete('to');
    target.searchParams.delete('title');
    target.searchParams.delete('msg');
    if (cardConfig.to) target.searchParams.set('to', cardConfig.to);
    if (cardConfig.title && cardConfig.title !== 'Merry Christmas') target.searchParams.set('title', cardConfig.title);
    if (cardConfig.msg) target.searchParams.set('msg', cardConfig.msg);
    return target.toString();
  }

  async function processUploadedFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/')).slice(0, 100);
    if (!files.length) return [];
    const outCanvas = document.createElement('canvas');
    const outCtx = outCanvas.getContext('2d');
    const results = [];
    for (const file of files) {
      let source = null, srcW = 0, srcH = 0, isBitmap = false;
      try {
        if (window.createImageBitmap) {
          source = await createImageBitmap(file);
          srcW = source.width; srcH = source.height; isBitmap = true;
        } else {
          const dataUrl = await new Promise((res, rej) => {
            const reader = new FileReader();
            reader.onload = () => res(reader.result);
            reader.onerror = rej;
            reader.readAsDataURL(file);
          });
          source = await new Promise((res, rej) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = rej;
            img.src = dataUrl;
          });
          srcW = source.naturalWidth || source.width;
          srcH = source.naturalHeight || source.height;
        }
        const scale = Math.min(1, 480 / Math.max(1, srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));
        outCanvas.width = w; outCanvas.height = h;
        outCtx.clearRect(0, 0, w, h);
        outCtx.drawImage(source, 0, 0, w, h);
        let encoded = outCanvas.toDataURL('image/webp', 0.82);
        if (!encoded.startsWith('data:image/webp')) encoded = outCanvas.toDataURL('image/jpeg', 0.86);
        results.push({ width: w, height: h, alt: file.name.replace(/\.[^.]+$/, '') || '自定义照片', src: encoded });
      } catch {} finally {
        if (isBitmap && source?.close) source.close();
      }
    }
    return results;
  }

  async function handleFiles(fileList) {
    const processed = await processUploadedFiles(fileList);
    if (!processed.length) {
      showToast('未识别到有效图片文件');
      return;
    }
    photos = processed;
    hasCustomPhotos = true;
    syncStudioFields();
    if (applyPhotosHook) await applyPhotosHook(photos, true);
    showToast(`已载入 ${photos.length} 张照片到 3D 星云`);
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  async function handleAudioFile(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const mime = file.type || 'audio/mpeg';
      await music.setTrack(buf, mime);
      customAudioBase64 = arrayBufferToBase64(buf);
      customAudioMime = mime;
      customAudioName = file.name.replace(/\.[^.]+$/, '') || '自定义音乐';
      syncStudioFields();
      showToast(`已更换背景音乐：${customAudioName}`);
    } catch {
      showToast('音乐加载失败，请换一个音频文件');
    }
  }

  function exportCardHtml() {
    const safeJson = obj => JSON.stringify(obj).replace(/<\//g, '<\\/');
    let exported = baseHtmlSnapshot
      .replace(/(<script id="card-config" type="application\/json">)[\s\S]*?(<\/script>)/, (_, a, b) => a + safeJson(cardConfig) + b)
      .replace(/(<script id="ornament-photos" type="application\/json">)[\s\S]*?(<\/script>)/, (_, a, b) => a + safeJson(photos) + b);
    if (customAudioBase64) {
      const safeMime = customAudioMime.replace(/"/g, '');
      exported = exported.replace(/<script id="winter-recording"[^>]*>[\s\S]*?<\/script>/,
        () => `<script id="winter-recording" type="text/plain" data-mime="${safeMime}">${customAudioBase64}<\/script>`);
    }
    const blob = new Blob([exported], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'merry-christmas-card.html';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('专属单文件贺卡已导出');
  }

  function drawCodeTextureToCanvas(ctx, srcRect, scaleX, scaleY) {
    const codePlane = codeTexture?.querySelector('.code-plane');
    const codeScroll = codeTexture?.querySelector('.code-scroll');
    if (!codePlane || !codeScroll) return;
    const tStyle = getComputedStyle(codeTexture);
    const codeOpacity = Number.parseFloat(tStyle.opacity) || 0;
    if (codeOpacity <= .01) return;
    const flatW = Math.round(codeTexture.offsetWidth * scaleX);
    const flatH = Math.round(codePlane.offsetHeight * scaleY);
    if (flatW < 4 || flatH < 4) return;
    const flat = document.createElement('canvas');
    flat.width = flatW;
    flat.height = flatH;
    const fctx = flat.getContext('2d');
    const fontSize = (Number.parseFloat(tStyle.fontSize) || 14) * scaleX;
    const lineH = (Number.parseFloat(tStyle.lineHeight) || fontSize * 1.49 / scaleX) * scaleY;
    const fontFamily = tStyle.fontFamily || "'Cascadia Mono', Consolas, monospace";
    const matchY = /translateY\(([-\d.]+)px\)/.exec(codeScroll.style.transform || '');
    const slideY = (matchY ? Number.parseFloat(matchY[1]) : 0) * scaleY;
    const rows = codeScroll.children;
    const colorMap = {
      'code-keyword': '#bea6ea',
      'code-number': '#dbc292',
      'code-string': '#86bbca',
      'code-comment': '#8b9cbb',
    };
    fctx.font = `400 ${fontSize}px ${fontFamily}`;
    fctx.textBaseline = 'middle';
    fctx.shadowColor = 'rgba(97, 141, 194, 0.35)';
    fctx.shadowBlur = 10 * scaleX;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const yBottom = flatH - slideY - (rows.length - 1 - r) * lineH;
      if (yBottom < -lineH || yBottom - lineH > flatH) continue;
      const yMid = yBottom - lineH * .5;
      const isCur = row.classList.contains('current');
      fctx.save();
      fctx.beginPath();
      fctx.rect(0, yBottom - lineH, flatW, lineH);
      fctx.clip();
      let x = -(row.scrollLeft || 0) * scaleX;
      for (const node of row.childNodes) {
        if (node.nodeType === 3) {
          const text = node.textContent;
          if (text) {
            fctx.globalAlpha = isCur ? .94 : .66;
            fctx.fillStyle = '#a3bad8';
            fctx.fillText(text, x, yMid);
            x += fctx.measureText(text).width;
          }
        } else if (node.nodeType === 1) {
          if (node.classList.contains('code-caret')) {
            fctx.globalAlpha = .95;
            fctx.fillStyle = '#b9f1ff';
            const cw = Math.max(1.5, fontSize * .08), ch = fontSize * 1.02;
            fctx.fillRect(x, yMid - ch * .5, cw, ch);
            x += cw;
          } else {
            const text = node.textContent;
            if (text) {
              const isComment = node.classList.contains('code-comment');
              fctx.globalAlpha = (isCur ? .94 : .66) * (isComment ? .8 : 1);
              fctx.fillStyle = colorMap[node.className] || '#a3bad8';
              fctx.fillText(text, x, yMid);
              x += fctx.measureText(text).width;
            }
          }
        }
      }
      fctx.restore();
    }
    fctx.shadowBlur = 0;
    fctx.globalCompositeOperation = 'destination-in';
    const vMask = fctx.createLinearGradient(0, 0, 0, flatH);
    vMask.addColorStop(0, 'rgba(0,0,0,0)');
    vMask.addColorStop(.17, 'rgba(0,0,0,1)');
    vMask.addColorStop(1, 'rgba(0,0,0,1)');
    fctx.fillStyle = vMask;
    fctx.fillRect(0, 0, flatW, flatH);
    const hMask = fctx.createLinearGradient(0, 0, flatW, 0);
    hMask.addColorStop(0, 'rgba(0,0,0,1)');
    hMask.addColorStop(.30, 'rgba(0,0,0,0.8)');
    hMask.addColorStop(.58, 'rgba(0,0,0,0.46)');
    hMask.addColorStop(.94, 'rgba(0,0,0,0)');
    hMask.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = hMask;
    fctx.fillRect(0, 0, flatW, flatH);
    fctx.globalCompositeOperation = 'source-over';

    const texRect = codeTexture.getBoundingClientRect();
    const originX = (texRect.left - srcRect.left) * scaleX;
    const originY = (texRect.top - srcRect.top) * scaleY + flatH * .54;
    const narrow = srcRect.height > 0 && (srcRect.width / srcRect.height) <= (10 / 11);
    const d = (narrow ? .64 : .60) * (srcRect.width * scaleX);
    const rad = (narrow ? 40 : 43) * Math.PI / 180;
    const cosT = Math.cos(rad), sinT = Math.sin(rad);
    ctx.save();
    ctx.globalAlpha = codeOpacity;
    const step = 2;
    for (let sx = 0; sx < flatW; sx += step) {
      const sw = Math.min(step, flatW - sx);
      const sx1 = sx + sw;
      const p0 = d / (d + sx * sinT);
      const p1 = d / (d + sx1 * sinT);
      const x0 = originX + sx * cosT * p0;
      const x1 = originX + sx1 * cosT * p1;
      const top0 = originY - .54 * flatH * p0;
      const h0 = flatH * p0;
      ctx.drawImage(flat, sx, 0, sw, flatH, x0, top0, Math.max(1, x1 - x0 + .6), h0);
    }
    ctx.restore();
  }

  function captureCardSnapshot() {
    renderSnapshotHook?.();
    const src = !canvas.hidden ? canvas : still;
    if (!src.width || !src.height) return;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(src, 0, 0);
    const w = out.width, h = out.height;
    const vig = ctx.createRadialGradient(w * .5, h * .47, Math.min(w, h) * .35, w * .5, h * .47, Math.max(w, h) * .78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(.72, 'rgba(0,8,23,0.18)');
    vig.addColorStop(1, 'rgba(1,4,13,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    const srcRect = src.getBoundingClientRect();
    const scaleX = srcRect.width ? w / srcRect.width : 1;
    const scaleY = srcRect.height ? h / srcRect.height : 1;
    drawCodeTextureToCanvas(ctx, srcRect, scaleX, scaleY);
    if (stage.classList.contains('title-visible')) {
      const heroAlpha = Number.parseFloat(getComputedStyle(heroTitle).opacity) || 1;
      const drawTrackedText = (el, text, fallbackSize, color, glow, blur) => {
        if (!el || !text) return;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        const fs = (Number.parseFloat(st.fontSize) || fallbackSize) * scaleX;
        const ls = (Number.parseFloat(st.letterSpacing) || 0) * scaleX;
        const centered = st.textAlign === 'center';
        ctx.save();
        ctx.globalAlpha = heroAlpha;
        ctx.font = `${st.fontWeight || '400'} ${fs}px ${st.fontFamily}`;
        ctx.fillStyle = color;
        ctx.shadowColor = glow;
        ctx.shadowBlur = blur * scaleX;
        ctx.textBaseline = 'middle';
        const cy = (r.top + r.height * .5 - srcRect.top) * scaleY;
        if (ls > .5) {
          const chars = Array.from(text);
          const widths = chars.map(ch => ctx.measureText(ch).width);
          const totalW = widths.reduce((a, b) => a + b, 0) + ls * Math.max(0, chars.length - 1);
          let curX = centered ? ((r.left + r.width * .5 - srcRect.left) * scaleX - totalW * .5) : (r.left - srcRect.left) * scaleX;
          ctx.textAlign = 'left';
          for (let i = 0; i < chars.length; i++) {
            ctx.fillText(chars[i], curX, cy);
            curX += widths[i] + ls;
          }
        } else {
          ctx.textAlign = centered ? 'center' : 'left';
          const cx = centered ? (r.left + r.width * .5 - srcRect.left) * scaleX : (r.left - srcRect.left) * scaleX;
          ctx.fillText(text, cx, cy);
        }
        ctx.restore();
      };
      drawTrackedText(heroEyebrow, heroEyebrow.textContent, 12, 'rgba(255, 224, 152, 0.92)', 'rgba(255, 204, 96, 0.48)', 12);
      drawTrackedText(title, titleInk.textContent, 56, '#ffe49e', 'rgba(255, 204, 102, 0.66)', 16);
      if (heroRule) {
        const rr = heroRule.getBoundingClientRect();
        const rx = (rr.left - srcRect.left) * scaleX;
        const ry = (rr.top + rr.height * .5 - srcRect.top) * scaleY;
        const rw = Math.max(12, rr.width * scaleX);
        ctx.save();
        ctx.globalAlpha = heroAlpha;
        const g = ctx.createLinearGradient(rx, ry, rx + rw, ry);
        g.addColorStop(0, 'rgba(255, 224, 146, 0.95)');
        g.addColorStop(.68, 'rgba(242, 186, 84, 0.58)');
        g.addColorStop(1, 'rgba(242, 186, 84, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(rx, ry, rw, Math.max(1, scaleY));
        ctx.restore();
      }
      drawTrackedText(heroSub, heroSub.textContent, 13, 'rgba(255, 226, 160, 0.88)', 'rgba(255, 204, 96, 0.42)', 12);
    }
    if (!cardGreeting.hidden && cardGreeting.textContent) {
      ctx.save();
      const fontSize = Math.max(13, Math.round(14 * scaleX));
      ctx.font = `500 ${fontSize}px system-ui, -apple-system, sans-serif`;
      const text = cardGreeting.textContent;
      const tw = ctx.measureText(text).width;
      const padX = fontSize * 1.15, boxW = Math.min(w * .86, tw + padX * 2), boxH = fontSize * 2.15;
      const bx = (w - boxW) / 2, by = h - boxH - Math.max(18, 22 * scaleY);
      ctx.fillStyle = 'rgba(7, 20, 40, 0.66)';
      ctx.strokeStyle = 'rgba(255, 224, 170, 0.42)';
      ctx.lineWidth = Math.max(1, scaleX);
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, boxH / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(236, 247, 255, 0.94)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, by + boxH / 2 + scaleY * .5, boxW - padX);
      ctx.restore();
    }
    const triggerDownload = url => {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'merry-christmas-card.png';
      document.body.append(link);
      link.click();
      link.remove();
      showToast('高清贺卡截图已保存');
    };
    if (out.toBlob) {
      out.toBlob(blob => {
        if (!blob) { triggerDownload(out.toDataURL('image/png')); return; }
        const url = URL.createObjectURL(blob);
        triggerDownload(url);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }, 'image/png');
    } else {
      triggerDownload(out.toDataURL('image/png'));
    }
  }

  let studioPressedBackdrop = false;
  customizeButton.addEventListener('click', () => {
    syncStudioFields();
    cardStudio.showModal();
  });
  cardStudio.addEventListener('pointerdown', e => { studioPressedBackdrop = e.target === cardStudio; });
  cardStudio.addEventListener('click', e => { if (studioPressedBackdrop && e.target === cardStudio) cardStudio.close(); });
  cardStudio.addEventListener('close', () => { studioPressedBackdrop = false; });
  const syncLiveConfig = () => applyCardConfig({ to: cfgTo.value, title: cfgTitle.value, msg: cfgMsg.value });
  cfgTo.addEventListener('input', syncLiveConfig);
  cfgTitle.addEventListener('input', syncLiveConfig);
  cfgMsg.addEventListener('input', syncLiveConfig);
  cfgBloom.addEventListener('change', () => bloomToggleHook?.(cfgBloom.checked));
  btnUploadPhotos.addEventListener('click', () => photoUploadInput.click());
  photoUploadInput.addEventListener('change', async () => {
    if (photoUploadInput.files?.length) await handleFiles(photoUploadInput.files);
    photoUploadInput.value = '';
  });
  btnResetPhotos.addEventListener('click', async () => {
    photos = defaultPhotos.slice();
    hasCustomPhotos = false;
    syncStudioFields();
    if (applyPhotosHook) await applyPhotosHook(photos, false);
    showToast(`已恢复默认 ${defaultPhotos.length} 张水豚照片`);
  });
  btnUploadAudio.addEventListener('click', () => audioUploadInput.click());
  audioUploadInput.addEventListener('change', async () => {
    if (audioUploadInput.files?.[0]) await handleAudioFile(audioUploadInput.files[0]);
    audioUploadInput.value = '';
  });
  btnResetAudio.addEventListener('click', async () => {
    customAudioBase64 = null;
    customAudioName = '';
    customAudioMime = 'audio/mpeg';
    await music.resetTrack();
    syncStudioFields();
    showToast('已恢复默认背景音乐');
  });
  btnCopyLink.addEventListener('click', async () => {
    const shareUrl = buildShareUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('分享链接已复制');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.style.cssText = 'position:fixed;opacity:0;';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('分享链接已复制');
    }
  });
  btnExportHtml.addEventListener('click', exportCardHtml);
  shotButton.addEventListener('click', captureCardSnapshot);

  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth++;
    dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropOverlay.hidden = true;
  });
  window.addEventListener('drop', async e => {
    dragDepth = 0;
    dropOverlay.hidden = true;
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files);
    const imgs = dropped.filter(f => f.type.startsWith('image/'));
    const audios = dropped.filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(f.name));
    if (imgs.length) await handleFiles(imgs);
    if (audios[0]) await handleAudioFile(audios[0]);
  });
  let pressedBackdrop = false, currentPhotoIndex = 0, swipeStartX = null;
  photoFrame.addEventListener('pointerdown', event => {
    pressedBackdrop = event.target === photoFrame;
    swipeStartX = event.pointerType !== 'mouse' ? event.clientX : null;
  });
  photoFrame.addEventListener('pointerup', event => {
    if (swipeStartX !== null && Math.abs(event.clientX - swipeStartX) > 42) {
      stepPhoto(event.clientX < swipeStartX ? 1 : -1);
    }
    swipeStartX = null;
  });
  photoFrame.addEventListener('click', event => {
    if (pressedBackdrop && event.target === photoFrame) photoFrame.close();
  });
  photoFrame.addEventListener('close', () => {
    pressedBackdrop = false;
    swipeStartX = null;
    ornamentPhoto.classList.remove('swapping');
  });
  function renderPhoto(index, animate = false) {
    currentPhotoIndex = ((index % photos.length) + photos.length) % photos.length;
    const photo = photos[currentPhotoIndex];
    if (!photo) return;
    ornamentPhoto.width = photo.width;
    ornamentPhoto.height = photo.height;
    ornamentPhoto.alt = photo.alt;
    ornamentPhoto.src = photo.src;
    if (animate) {
      ornamentPhoto.classList.remove('swapping');
      void ornamentPhoto.offsetWidth;
      ornamentPhoto.classList.add('swapping');
    }
    const [frameWidth, frameHeight] = photo.frameAspect ?? [photo.width, photo.height];
    photoFrame.style.setProperty('--photo-ratio', frameWidth / frameHeight);
    photoCount.textContent = `${currentPhotoIndex + 1} / ${photos.length}`;
  }
  function stepPhoto(delta) {
    if (!photoFrame.open || !photos.length) return;
    photoFrame.style.setProperty('--swap-dir', delta > 0 ? '36px' : '-36px');
    renderPhoto(currentPhotoIndex + delta, true);
  }
  photoPrev.addEventListener('click', () => stepPhoto(-1));
  photoNext.addEventListener('click', () => stepPhoto(1));
  photoFrame.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { stepPhoto(-1); event.preventDefault(); }
    else if (event.key === 'ArrowRight') { stepPhoto(1); event.preventDefault(); }
  });

  function showPhoto(photo, x, y, fromScale = .18) {
    if (!photo || photoFrame.open) return;
    const idx = photos.indexOf(photo);
    renderPhoto(idx >= 0 ? idx : 0);
    photoFrame.style.setProperty('--photo-from-x', `${x}px`);
    photoFrame.style.setProperty('--photo-from-y', `${y}px`);
    photoFrame.style.setProperty('--photo-from-scale', String(fromScale));
    photoFrame.showModal();
  }
  const sequence = { giftOpen:.65, departure:.65, spiralEnd:1.4, scatterEnd:2.9, foot:.31, crown:4.8, settled:6, pause:.08, turns:3.45, startAngle:-1.2 };
  const music = window.createWinterMusic(document.querySelector('#sound'));
  still.addEventListener('click', music.firstTap);
  canvas.addEventListener('click', music.firstTap);
  const settings = {
    ice: 0x8edcff, pale: 0xc7f2ff, frost: 0xf0faff, teal: 0x72e8df, violet: 0xa9b8f5,
    champagne: 0xffcb7e, champagneHighlight: 0xffdaa0, warmGlowGain: 2,
    height: 11.65, radius: 4.58, spiralTurns: 9, treeParticles: 15800, snowParticles: 7600, deepStars: 3800, orbitParticles: 1800,
    branches: 15, openingSeconds: sequence.settled, idleDelay: 5000, longPress: 600, dragThreshold: 10, touchRadius: 22,
    autoSpeed: .085,
    gifts: [
      { x: -3.5, z: 4.1, size: 1.38, ratio: .78, turn: .22, tint: 0x1d416e, effect: 'snowflake' },
      { x:  2.6, z: 4.5, size: 1.41, ratio: 1.02, turn: -.25, tint: 0xacc5e1, effect: 'crystals' },
      { x:  .1, z: 5.25, size: 1.02, ratio: .82, turn: .36, tint: 0x365d88, effect: 'star' },
      { x:  4.76, z: 2.02, size: 1.23, ratio: .82, turn: -.65, tint: 0x5286b2, effect: 'firework', phone: [4.36, 1.76] },
      { x: -4.95, z: 1.50, size: 1.09, ratio: .90, turn: .47, tint: 0xaac5dd, effect: 'heart', phone: [-4.43, .99] },
      { x: -3.7, z: -2.99, size: 1.40, ratio: .81, turn: .42, tint: 0x4f9dcb, effect: 'tree' },
      { x:  .4, z: -5.05, size: 1.32, ratio: .96, turn: -.44, tint: 0xadbad7, effect: 'aurora' },
      { x:  4.25, z: -2.67, size: 1.28, ratio: .81, turn: .12, tint: 0x254f7d, effect: 'butterfly' },
    ],
    ornaments: [
      {x:-4.75,z:3.88,size:.72,ratio:.74,turn:-.26,tint:0x35648b,effect:'crystals',phone:[-4.39,3.72]},
      {x:-3.10,z:5.26,size:.68,ratio:.54,turn:-.33,tint:0x99b9d5,effect:'star'},
      {x:-1.88,z:4.64,size:.87,ratio:.80,turn:.15,tint:0xc3d3eb,effect:'snowflake'},
      {x:-4.17,z:2.83,size:.72,ratio:1.0,turn:.44,tint:0x94b6d5,effect:'aurora',phone:[-3.63,2.55]},
      {x:1.37,z:4.79,size:.68,ratio:.86,turn:.46,tint:0x6199bf,effect:'firework'},
      {x:3.42,z:5.53,size:.66,ratio:.65,turn:-.34,tint:0x214674,effect:'tree'},
      {x:4.31,z:4.09,size:.83,ratio:.73,turn:.17,tint:0x739cc1,effect:'butterfly'},
      {x:5.10,z:.52,size:.73,ratio:.91,turn:.41,tint:0xc2d2e7,effect:'heart'},
      {x:-6.35,z:2.25,size:.95,ratio:.81,turn:-.47,tint:0x4c83b5,effect:'aurora',phone:[-4.59,2.73]},
      {x:-6.15,z:3.45,size:.57,ratio:.96,turn:.22,tint:0xafc9e3,effect:'star',phone:[-3.93,5.62]},
      {x:-2.65,z:6.66,size:.86,ratio:.72,turn:.46,tint:0x315681,effect:'snowflake'},
      {x:-1.56,z:6.91,size:.51,ratio:.85,turn:-.30,tint:0xbdcfe5,effect:'crystals'},
      {x:2.20,z:6.52,size:.66,ratio:.76,turn:.39,tint:0x47729e,effect:'tree'},
      {x:6.18,z:2.38,size:.98,ratio:.83,turn:.26,tint:0xa3bfdc,effect:'firework',phone:[5.02,3.17]},
      {x:6.06,z:3.59,size:.59,ratio:.90,turn:-.35,tint:0x285181,effect:'butterfly',phone:[4.78,5.30]},
    ],
  };
  const giftSpecs = [...settings.gifts, ...settings.ornaments];
  const giftBase = -.054;
  const TAU = Math.PI * 2;
  const clamp = T.MathUtils.clamp;
  const mix = T.MathUtils.lerp;
  const smooth = T.MathUtils.smoothstep;
  const warmGlowAlpha = alpha => 1 - (1 - clamp(alpha, 0, 1)) ** settings.warmGlowGain;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const polar = (r, a, y) => V(Math.sin(a) * r, y, Math.cos(a) * r);
  function random(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
      n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n;
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  const noise = /* glsl */`
    float hash21(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise2(vec2 p) {
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
    }
    float fbm(vec2 p) {
      return noise2(p)*.57 + noise2(p*2.05+9.7)*.26 + noise2(p*4.16-7.4)*.12 + noise2(p*8.3)*.05;
    }
  `;
  const quietSignature = /* glsl */`
    float signatureMask(vec2 ndc) {
      float footer=(1.-smoothstep(-.96,-.66,ndc.y));
      float center=1.-smoothstep(.13,.47,abs(ndc.x));
      float right=smoothstep(.52,.82,ndc.x);
      return 1.-.91*max(center,right)*footer;
    }
  `;

  function makeSky(scene, clock) {
    const material = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTime: clock,
        uEmerald: { value: new T.Color(0x3bd8b0) },
        uTeal: { value: new T.Color(settings.teal) },
        uViolet: { value: new T.Color(settings.violet) },
      },
      vertexShader: /* glsl */`
        varying vec3 skyDirection;
        void main() {
          skyDirection=mat3(modelMatrix)*position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*skyDirection,1.);
          // Draw the sky at the far depth without clipping the dome when zooming out.
          gl_Position=clip.xyww;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uEmerald, uTeal, uViolet;
        varying vec3 skyDirection;
        ${noise}
        vec3 atRadius(vec3 d,float radius) {
          vec2 origin=cameraPosition.xz;
          radius=max(radius,length(origin)+3.);
          float aa=max(dot(d.xz,d.xz),.0001), bb=dot(origin,d.xz);
          float t=(-bb+sqrt(max(0.,bb*bb-aa*(dot(origin,origin)-radius*radius))))/aa;
          vec3 point=cameraPosition+d*t;
          return vec3(point.xz/radius,point.y/radius);
        }
        vec3 curtain(vec3 field,float phase,float height,float width,float speed,vec2 dir,float spread,float colorMix) {
          float a=atan(field.x,field.y), drift=uTime*speed;
          float center=height+sin((a+2.6)*3.+phase+drift*.42)*.074;
          center+=sin(a*6.+phase-drift*.48)*.030+sin(a*11.+drift*.62)*.012;
          float offset=(field.z-center)/width;
          float fold=sin(a*42.+sin(a*11.+phase)*4.4+drift*1.15);
          float fibres=.50+.26*fold+.13*sin(a*96.+fold*1.9-drift*.7)+.07*cos(a*184.-drift*1.2);
          float lower=exp(-abs(offset)/.015);
          float veil=exp(-max(offset,0.)/.080)*smoothstep(-.022,.010,offset)*(1.-smoothstep(.105,.24,offset));
          float span=mix(.36,1.,exp(-spread*(1.-dot(field.xy,dir))));
          float breaks=.56+.24*cos(a*5.+phase-drift*.38)+.20*sin(a*3.+phase*1.7+drift*.22);
          float verticalShift=clamp(offset*3.6+.24*sin(a*5.+phase),0.,1.);
          vec3 lowTint=mix(uEmerald,uTeal,colorMix);
          vec3 midTint=mix(uTeal,uViolet,smoothstep(.18,.78,verticalShift));
          vec3 tint=mix(lowTint,midTint,smoothstep(0.,.72,verticalShift));
          return tint*span*breaks*(lower*.22+veil*(.28+fibres*.62));
        }
        float ridge(vec2 p,float offset,float magnitude) {
          return fbm(p*5.7+vec2(offset,offset*.9))*magnitude + noise2(p*33.+offset)*.027;
        }
        vec3 mountainGlint(vec3 field, vec3 shape, vec3 spot, float reach) {
          float azimuth=atan(field.x,field.y);
          if (abs(azimuth-spot.x)>.010) return vec3(0.);
          vec2 center=vec2(sin(spot.x),cos(spot.x));
          float y=ridge(center,shape.x,shape.y)+shape.z-spot.y;
          float d=length(vec2(azimuth-spot.x,field.z-y));
          float radius=mix(.00125,.00235,spot.z);
          float core=1.-smoothstep(radius*.22,radius*1.36,d);
          float halo=1.-smoothstep(radius*.42,radius*3.3,d);
          float shine=.90+.10*sin(uTime*.46+spot.x*13.+spot.y*55.);
          vec3 tint=mix(vec3(.34,.58,.88),vec3(.73,.85,.98),spot.z);
          return tint*reach*shine*spot.z*(core*.36+halo*.07);
        }
        float pineTier(float x,float y,float bottom,float top,float spread) {
          float taper=spread*(top-y)/(top-bottom);
          float edge=min(min(y-bottom,top-y),taper-abs(x));
          return smoothstep(-.052,.025,edge);
        }
        float hillsidePine(vec3 field,float azimuth,float height,float inset,vec3 ridgeShape) {
          vec2 center=vec2(sin(azimuth),cos(azimuth));
          float x=dot(field.xy,vec2(center.y,-center.x))/height;
          if(abs(x)>.31 || dot(field.xy,center)<.99) return 0.;
          float ground=ridge(center,ridgeShape.x,ridgeShape.y)+ridgeShape.z-inset;
          float y=(field.z-ground)/height;
          if(y<-.055 || y>1.065) return 0.;
          x+=sin(azimuth*13.)*(y-.2)*.035;
          float stem=(1.-smoothstep(.018,.048,abs(x)))*smoothstep(-.042,.025,y)*(1.-smoothstep(.37,.53,y));
          float boughs=max(pineTier(x,y,.12,.64,.25),pineTier(x+.021,y,.35,.82,.207));
          boughs=max(boughs,pineTier(x-.015,y,.58,1.,.153));
          return max(stem,boughs);
        }
        void main() {
          vec3 d=normalize(skyDirection);
          float h=asin(clamp(d.y,-1.,1.));
          float horizon=exp(-abs(h+.020)*7.2);
          float cloud=fbm(d.xz*6.1 + d.y*3.1 + vec2(.48,8.1));
          vec3 sky=mix(vec3(.0025,.0056,.019),vec3(.008,.021,.046),horizon*.69);
          sky+=vec3(.004,.011,.023)*cloud*horizon;
          vec3 distantAir=sky;
          float auroraCloud=fbm(d.xz*3.4+vec2(uTime*.018,-uTime*.012)+d.y*2.6);
          float auroraBand=smoothstep(.02,.28,h)*(1.-smoothstep(.58,.96,h));
          sky+=mix(vec3(.005,.036,.038),vec3(.011,.028,.052),auroraCloud)*auroraBand*(.42+.58*auroraCloud);
          sky+=curtain(atRadius(d,142.),.41,.145,1.15,.075,normalize(vec2(-.38,-.92)),1.6,.18)*.26;
          sky+=curtain(atRadius(d,128.),1.38,.205,1.25,.062,normalize(vec2(.44,-.89)),1.4,.40)*.22;
          sky+=curtain(atRadius(d,116.),2.45,.118,.82,.092,normalize(vec2(.02,-.99)),1.2,.12)*.18;
          sky+=curtain(atRadius(d,136.),3.60,.285,1.35,.054,normalize(vec2(-.72,.69)),1.5,.55)*.16;
          sky+=curtain(atRadius(d,150.),4.72,.355,1.45,.046,normalize(vec2(.76,.65)),1.3,.72)*.14;
          sky+=curtain(atRadius(d,122.),5.45,.235,.95,.084,normalize(vec2(-.16,.98)),1.4,.28)*.13;
          vec3 farField=atRadius(d,117.), midField=atRadius(d,92.), nearField=atRadius(d,71.);
          const vec3 backShape=vec3(11.,.224,.011), midShape=vec3(23.,.177,-.013), frontShape=vec3(49.,.145,-.018);
          float back=ridge(farField.xy,backShape.x,backShape.y)+backShape.z;
          float middle=ridge(midField.xy,midShape.x,midShape.y)+midShape.z;
          float front=ridge(nearField.xy,frontShape.x,frontShape.y)+frontShape.z;
          float backMask=1.-smoothstep(back-.0040,back+.0040,farField.z);
          float midMask=1.-smoothstep(middle-.0036,middle+.0036,midField.z);
          float frontMask=1.-smoothstep(front-.0032,front+.0032,nearField.z);
          float stone=fbm(farField.xy*28.+vec2(farField.z*27.,farField.z*44.)+8.3);
          vec3 backRock=vec3(.012,.023,.041)+vec3(.021,.040,.058)*stone*stone*exp(-abs(back-farField.z)*10.);
          vec3 midRock=vec3(.007,.014,.028)+vec3(.013,.027,.047)*stone*stone;
          vec3 frontRock=vec3(.004,.009,.019)+vec3(.007,.013,.026)*stone*stone;
          sky=mix(sky,mix(distantAir,backRock,.53),backMask);
          float backPines=max(hillsidePine(farField,-2.59,.020,.016,backShape),hillsidePine(farField,-2.84,.016,.014,backShape));
          backPines=max(backPines,hillsidePine(farField,-3.54,.016,.015,backShape));
          sky=mix(sky,vec3(.004,.010,.018),backPines*.61);
          vec3 slopeLight=mountainGlint(midField,midShape,vec3(-2.91,.012,.68),.43)
            +mountainGlint(midField,midShape,vec3(-2.84,.029,.42),.43)
            +mountainGlint(midField,midShape,vec3(-2.77,.016,.90),.43)
            +mountainGlint(midField,midShape,vec3(-2.68,.023,.50),.43);
          sky=mix(sky,mix(distantAir,midRock,.62)+slopeLight,midMask);
          float midPines=max(hillsidePine(midField,-2.71,.025,.018,midShape),hillsidePine(midField,-3.34,.026,.023,midShape));
          midPines=max(midPines,hillsidePine(midField,-3.46,.018,.016,midShape));
          midPines=max(midPines,hillsidePine(midField,-3.65,.022,.017,midShape));
          sky=mix(sky,vec3(.002,.007,.011),midPines*.73);
          vec3 ridgeLight=mountainGlint(nearField,frontShape,vec3(2.89,.013,.73),.59)
            +mountainGlint(nearField,frontShape,vec3(2.97,.006,.96),.59)
            +mountainGlint(nearField,frontShape,vec3(3.04,.022,.52),.59);
          sky=mix(sky,mix(distantAir,frontRock,.68)+ridgeLight,frontMask);
          float bank=exp(-pow((nearField.z-.015)/.031,2.));
          float mist=noise2(nearField.xy*9.+vec2(uTime*.005,3.));
          sky+=vec3(.012,.032,.053)*bank*(.30+.57*mist);
          sky=mix(vec3(.004,.010,.021),sky,smoothstep(-.098,-.037,h));
          gl_FragColor=vec4(sky,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(new T.SphereGeometry(154, 32, 20), material);
    mesh.frustumCulled = false;
    mesh.layers.set(1);
    mesh.renderOrder = -100;
    scene.add(mesh);
  }

  function makeFloor(scene, quality, clock, footLight) {
    const shader = {
      name: 'Mirror ice lake',
      uniforms: { tDiffuse: { value: null }, color: { value: null }, textureMatrix: { value: null },
        uTime: clock,
        uReflect: { value: 1 }, uDepth: { value: null }, uReflectedWorld: { value: new T.Matrix4() },
        uFootLight: { value: footLight.position }, uFootPower: { value: footLight.intensity },
        uDecor: { value: 1 }, uGifts: { value: giftSpecs.map(gift => new T.Vector4(gift.x, gift.z, gift.size * .51, gift.size * .48)) },
        uGiftPose: { value: giftSpecs.map(gift => new T.Vector3(gift.turn, 0, 0)) },
      },
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 projected;
        varying vec3 world;
        void main() {
          projected=textureMatrix*vec4(position,1.);
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse,uDepth;
        uniform float uTime,uReflect;
        uniform float uFootPower;
        uniform vec3 uFootLight;
        uniform mat4 uReflectedWorld;
        uniform float uDecor; uniform vec4 uGifts[${giftSpecs.length}];
        uniform vec3 uGiftPose[${giftSpecs.length}];
        varying vec4 projected;
        varying vec3 world;
        ${noise}
        ${quietSignature}
        float scratch(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          float first=12., second=12.;
          for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) {
            vec2 g=vec2(float(x),float(y));
            vec2 o=vec2(hash21(i+g),hash21(i+g+31.4));
            vec2 v=g+o-f;
            float n=dot(v,v);
            if(n<first) { second=first; first=n; }
            else { second=min(second,n); }
          }
          return second-first;
        }
        vec2 giftLighting(vec2 p) {
          float shade=.26*exp(-dot(p,p)*2.2)+.08*exp(-dot(p,p)*.25);
          float spill=0.;
          for (int i=0;i<${giftSpecs.length};i++) {
            vec4 gift=uGifts[i];
            vec3 pose=uGiftPose[i];
            vec2 q=p-gift.xy;
            float distanceSquared=dot(q,q);
            if(distanceSquared>3.6) continue;
            float s=sin(pose.x), c=cos(pose.x);
            vec2 local=abs(mat2(c,s,-s,c)*q);
            vec2 boundary=max(local-gift.zw*.82,0.);
            float raised=clamp(pose.y*4.,0.,.78);
            float imprint=exp(-length(boundary)*mix(9.8,5.8,raised))*(.42-.24*raised);
            shade=max(shade,imprint);
            if(pose.z>.001){
              float spread=.39+dot(gift.zw,gift.zw);
              spill+=pose.z*exp(-distanceSquared/spread)*(1.-smoothstep(1.6,3.6,distanceSquared));
            }
          }
          return vec2(shade,min(spill,1.25))*uDecor;
        }
        float reflectionHeight(vec2 uv) {
          float z=texture2D(uDepth,uv).r;
          if(z>.99996) return 38.;
          vec4 p=uReflectedWorld*vec4(uv*2.-1.,z*2.-1.,1.);
          return max(0.,p.y/max(.00001,p.w)+.06);
        }
        void main() {
          vec2 p=world.xz, uv=projected.xy/max(.001,projected.w);
          float broad=fbm(p*.24), frost=fbm(p*1.55+vec2(broad*2.1));
          float fleck=noise2(p*23.7);
          float rad=length(p), dist=distance(world,cameraPosition);
          float fog=1.-exp(-dist*dist*.00038);
          float pool=exp(-rad*rad*.022);
          float mirrorRing=smoothstep(2.,16.,rad)*(1.-smoothstep(18.,44.,rad));
          vec3 ground=mix(vec3(.004,.012,.026),vec3(.002,.005,.012),smoothstep(0.,28.,rad));
          ground+=vec3(.002,.007,.014)*broad*(1.-smoothstep(10.,38.,rad));
          ground+=vec3(.006,.022,.040)*pool*(.72+.28*frost);
          ground+=vec3(.003,.010,.020)*mirrorRing*(.5+.5*broad);
          ground+=vec3(.004,.014,.024)*pow(fleck,7.)*(.45+.55*pool);
          float fracture=0.;
          if(dist<46.) {
            float line=1.-smoothstep(.004,.016+dist*.00030,scratch(p*.47+vec2(broad*.56)));
            fracture=line*pow(noise2(p*.91+13.6),2.)*(.20+.35*frost)*(1.-smoothstep(26.,46.,dist));
          }
          ground+=vec3(.005,.024,.044)*fracture*(.35+.65*pool);
          float ang=atan(p.y,p.x);
          float orbitA=exp(-abs(rad-5.65)*7.5)*(.58+.42*sin(ang*2.-uTime*.55));
          float orbitB=exp(-abs(rad-8.45)*5.8)*(.50+.50*cos(ang*3.+uTime*.42));
          float pulseWave=exp(-abs(rad-mod(uTime*1.35,14.5))*3.2)*(1.-smoothstep(5.,14.5,rad))*.35;
          ground+=(vec3(.24,.58,.78)*orbitA+vec3(.34,.52,.66)*orbitB+vec3(.18,.68,.64)*pulseWave)*uDecor*.22;
          vec3 lamp=uFootLight-world;
          float distanceSquared=dot(lamp,lamp);
          float falloff=max(0.,1.-pow(distanceSquared/68.89,2.));
          float footLight=uFootPower*falloff*falloff*normalize(lamp).y/max(.46,distanceSquared);
          ground+=vec3(.004,.013,.024)*footLight*(.72+.35*frost);
          if(rad<8.4) {
            vec2 local=giftLighting(p);
            ground*=1.-local.x*.72;
            ground+=vec3(.112,.065,.022)*${settings.warmGlowGain.toFixed(1)}*local.y*(.60+.42*frost+.20*fracture)*(1.-.42*local.x);
          }
          if(rad<52. && uv.x>0. && uv.x<1. && uv.y>0. && uv.y<1.) {
            float reflectedY=reflectionHeight(uv);
            float separation=1.-exp(-reflectedY*.24);
            vec2 ripple=vec2(frost-.5,broad-.5)*(.00022+.0014*separation)+vec2(sin(p.y*.7+uTime*.6),cos(p.x*.7-uTime*.5))*.00022*separation;
            vec2 spread=vec2(.00036,.00052)*(1.+1.45*separation+frost*.42);
            vec2 sampleUv=clamp(uv+ripple,vec2(.002),vec2(.998));
            vec3 mirror=texture2D(tDiffuse,sampleUv).rgb*.48;
            mirror+=texture2D(tDiffuse,clamp(sampleUv+vec2(spread.x,0.),vec2(.002),vec2(.998))).rgb*.13;
            mirror+=texture2D(tDiffuse,clamp(sampleUv-vec2(spread.x,0.),vec2(.002),vec2(.998))).rgb*.13;
            mirror+=texture2D(tDiffuse,clamp(sampleUv+vec2(0.,spread.y),vec2(.002),vec2(.998))).rgb*.13;
            mirror+=texture2D(tDiffuse,clamp(sampleUv-vec2(0.,spread.y),vec2(.002),vec2(.998))).rgb*.13;
            float view=abs(normalize(cameraPosition-world).y);
            float grazing=.44+.56*pow(1.-view,2.3);
            float coating=1.-.14*smoothstep(.40,.80,frost)-.18*fracture;
            float verticalGrad=exp(-reflectedY*.058);
            float radialGrad=1.-smoothstep(14.,46.,rad);
            float edgeFade=smoothstep(0.,.02,uv.x)*(1.-smoothstep(.98,1.,uv.x));
            float reflection=.48*grazing*verticalGrad*radialGrad*edgeFade*uReflect*coating;
            vec3 mirrorTint=mix(vec3(.86,.93,1.),vec3(.56,.74,.92),smoothstep(4.,32.,rad));
            ground+=mirror*reflection*mirrorTint;
          }
          ground=mix(ground,vec3(.004,.010,.021),fog*.90);
          gl_FragColor=vec4(ground,1.-smoothstep(48.,112.,dist));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    };
    const floor = new Reflector(new T.PlaneGeometry(257, 257), {
      shader, textureWidth: quality.mobile ? 512 : 1536, textureHeight: quality.mobile ? 512 : 1536,
      clipBias: .002, multisample: 0,
    });
    floor.camera.layers.enable(1);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.06;
    floor.material.transparent = true;
    floor.renderOrder = -90;
    const target = floor.getRenderTarget();
    target.depthTexture = new T.DepthTexture(target.width, target.height, T.UnsignedIntType);
    const uniforms = floor.material.uniforms;
    uniforms.uDepth.value = target.depthTexture;
    uniforms.uFootLight.value = footLight.position;
    const inverse = new T.Matrix4();
    const lastCamera = V(Infinity, 0, 0);
    const renderReflection = floor.onBeforeRender.bind(floor);
    let lastReflection = -10;
    floor.onBeforeRender = () => {};
    floor.updateReflection = (renderer, world, camera, forceEveryFrame = false) => {
      uniforms.uReflect.value = quality.level === 0 ? .84 : 1;
      const interval = quality.level === 2 ? .014 : quality.level === 1 ? .045 : .10;
      const moved = lastCamera.distanceToSquared(camera.position) > (quality.level === 2 ? .21 : .54);
      if (!forceEveryFrame && !floor.forceUpdate && clock.value - lastReflection < interval && !moved) return;
      floor.forceUpdate = false;
      lastReflection = clock.value;
      const prevShift = camera.projectionMatrix.elements[8];
      camera.projectionMatrix.elements[8] = -prevShift;
      try {
        renderReflection(renderer, world, camera);
      } finally {
        camera.projectionMatrix.elements[8] = prevShift;
      }
      lastCamera.copy(camera.position);
      inverse.copy(floor.camera.projectionMatrix).invert();
      uniforms.uReflectedWorld.value.multiplyMatrices(floor.camera.matrixWorld, inverse);
    };
    scene.add(floor);
    return floor;
  }

  function studioLight(renderer) {
    const textureCanvas = document.createElement('canvas');
    textureCanvas.width = 512;
    textureCanvas.height = 256;
    const context = textureCanvas.getContext('2d');
    const base = context.createLinearGradient(0, 0, 0, 256);
    base.addColorStop(0, '#527bad');
    base.addColorStop(.37, '#203c67');
    base.addColorStop(.62, '#09203a');
    base.addColorStop(1, '#0a1429');
    context.fillStyle = base;
    context.fillRect(0, 0, 512, 256);
    const strips = [
      [95, 58, -18, 88, 29, '#ffffff'], [301, 95, 22, 104, 40, '#9eeeff'],
      [460, 76, -26, 82, 24, '#c0caff'], [207, 136, 10, 66, 12, '#4295d6'],
    ];
    for (const [x, y, angle, w, h, color] of strips) {
      context.save();
      context.translate(x, y);
      context.rotate(angle / 180 * Math.PI);
      context.scale(w, h);
      const highlight = context.createRadialGradient(0, 0, 0, 0, 0, 1);
      highlight.addColorStop(0, color);
      highlight.addColorStop(.34, color);
      highlight.addColorStop(1, '#00000000');
      context.fillStyle = highlight;
      context.fillRect(-1, -1, 2, 2);
      context.restore();
    }
    const source = new T.CanvasTexture(textureCanvas);
    source.colorSpace = T.SRGBColorSpace;
    source.mapping = T.EquirectangularReflectionMapping;
    const generator = new T.PMREMGenerator(renderer);
    const environment = generator.fromEquirectangular(source);
    source.dispose();
    generator.dispose();
    return environment;
  }

  function glowTexture() {
    const image = document.createElement('canvas');
    image.width = image.height = 96;
    const context = image.getContext('2d');
    const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [stop, alpha] of [[0, .91], [.11, .51], [.30, .18], [.55, .05], [1, 0]]) {
      gradient.addColorStop(stop, `rgba(255,255,255,${alpha})`);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, 96, 96);
    return new T.CanvasTexture(image);
  }

  function glow(texture, color, opacity, size) {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: texture, color, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    sprite.scale.set(size, size, 1);
    return sprite;
  }

  function flareTexture() {
    const image = document.createElement('canvas');
    image.width = image.height = 128;
    const brush = image.getContext('2d');
    const halo = brush.createRadialGradient(64, 64, 0, 64, 64, 42);
    halo.addColorStop(0, '#ffffff');
    halo.addColorStop(.12, '#fffefaad');
    halo.addColorStop(.35, '#d3f0ff38');
    halo.addColorStop(1, '#a8d8ff00');
    brush.fillStyle = halo;
    brush.fillRect(0, 0, 128, 128);
    brush.translate(64, 64);
    for (const [angle, radius, broad, white] of [[0, 60, 5, .95], [Math.PI / 2, 52, 5, .92], [Math.PI / 4, 32, 3, .56], [-Math.PI / 4, 29, 3, .53]]) {
      brush.save();
      brush.rotate(angle);
      const ray = brush.createLinearGradient(-radius, 0, radius, 0);
      ray.addColorStop(0, '#b0e2ff00');
      ray.addColorStop(.5, `rgba(235,248,255,${white})`);
      ray.addColorStop(1, '#b0e2ff00');
      brush.fillStyle = ray;
      brush.beginPath();
      brush.moveTo(-radius, 0); brush.lineTo(0, -broad); brush.lineTo(radius, 0); brush.lineTo(0, broad);
      brush.fill();
      brush.restore();
    }
    return new T.CanvasTexture(image);
  }

  function ignitionPath(at, out) {
    const u = clamp((at - sequence.departure) / Math.max(.05, sequence.spiralEnd - sequence.departure), 0, 1);
    const v=smooth(u,0,1), cone=1.85*Math.sin(Math.PI*v);
    const angle=-1.15+v*TAU*1.18;
    const y=mix(1.06,7.45,v);
    return out.set(Math.sin(angle) * cone, y, Math.cos(angle) * cone);
  }

  function makeIgnition(scene, pixel, softLight, flare) {
    const count = 420;
    const rand = random(61401);
    const path = new T.BufferGeometry();
    const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
    const alpha = new T.BufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage);
    const spread = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, r = Math.pow(rand(), 1.35) * .68;
      spread[i * 3] = Math.cos(a) * r;
      spread[i * 3 + 1] = (rand() - .5) * .56;
      spread[i * 3 + 2] = Math.sin(a) * r;
      seeds[i] = rand();
    }
    path.setAttribute('position', position);
    path.setAttribute('aRadiance', alpha);
    path.setAttribute('aSpread', new T.BufferAttribute(spread, 3));
    path.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
    const vertex = /* glsl */`
      uniform float uPixel;
      attribute float aRadiance,aSeed;
      attribute vec3 aSpread;
      varying float vRadiance,vSeed;
      void main() {
        vec3 p=position+aSpread*(1.35-min(1.,aRadiance)*.95);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        float sz=mix(55.,130.,pow(aSeed,1.8));
        gl_PointSize=clamp(sz/max(1.,-view.z),2.4,16.)*uPixel;
        vRadiance=aRadiance;
        vSeed=aSeed;
      }`;
    const ribbonPath = new T.BufferGeometry();
    const center = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
    const next = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
    const radiance = new T.BufferAttribute(new Float32Array(count * 2), 1).setUsage(T.DynamicDrawUsage);
    const sides = new Float32Array(count * 2);
    const indices = [];
    for (let i = 0; i < count; i++) {
      sides[i * 2] = -1;
      sides[i * 2 + 1] = 1;
      if (i) indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1);
    }
    ribbonPath.setIndex(indices);
    ribbonPath.setAttribute('position', center);
    ribbonPath.setAttribute('aNext', next);
    ribbonPath.setAttribute('aRadiance', radiance);
    ribbonPath.setAttribute('aSide', new T.BufferAttribute(sides, 1));
    const screen = new T.Vector2(1, 1);
    const lineMaterial = new T.ShaderMaterial({
      uniforms:{uScreen:{value:screen}}, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec3 aNext;
        attribute float aRadiance,aSide;
        uniform vec2 uScreen;
        varying float vRadiance,vSide;
        void main() {
          vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
          vec4 ahead=projectionMatrix*modelViewMatrix*vec4(aNext,1.);
          vec2 direction=(ahead.xy/max(.01,ahead.w)-clip.xy/max(.01,clip.w))*uScreen;
          direction=normalize(direction+vec2(.00001));
          vec2 tangent=vec2(-direction.y,direction.x);
          clip.xy+=tangent*aSide*(4.4+5.2*aRadiance)*clip.w/uScreen;
          gl_Position=clip; vRadiance=aRadiance; vSide=aSide;
        }`,
      fragmentShader: /* glsl */`
        varying float vRadiance,vSide;
        void main(){
          float core=exp(-vSide*vSide*21.);
          float plume=exp(-vSide*vSide*5.)*(1.-smoothstep(.53,1.,abs(vSide)));
          gl_FragColor=vec4(1.,.74,.32,min(.72,vRadiance*(core+.35*plume)));
        }`,
    });
    const dustMaterial = new T.ShaderMaterial({
      uniforms:{uPixel:pixel}, vertexShader:vertex, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
      fragmentShader:`varying float vRadiance,vSeed; void main(){
        vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.;
        float a=exp(-d*4.6)*.78+exp(-d*20.)*.88;
        if(vSeed>.82) a+=.44*(exp(-abs(q.x)*26.-abs(q.y)*4.2)+exp(-abs(q.y)*26.-abs(q.x)*4.2));
        vec3 col=mix(vec3(1.,.55,.18),vec3(1.,.90,.66),smoothstep(.76,.98,vSeed));
        gl_FragColor=vec4(col,vRadiance*a*(1.-smoothstep(.74,1.,d)));
      }`,
    });
    const trail = new T.Mesh(ribbonPath, lineMaterial);
    const dust = new T.Points(path, dustMaterial);
    const head = glow(flare, 0xfff2bf, .98, 1.55);
    const spill = glow(softLight, 0xffb443, .84, 3.6);
    const headFlare = glow(softLight, 0xffdc88, .82, 1);
    headFlare.scale.set(7.8, .46, 1);
    const objects = [trail, dust, head, spill, headFlare];
    for (const object of objects) {
      object.frustumCulled = false;
      object.layers.set(1);
      scene.add(object);
    }
    const point = V(), ahead = V();
    return function updateIgnition(time) {
      const visible = time > sequence.departure && time < sequence.spiralEnd + .52;
      for (const object of objects) object.visible = visible;
      if (!visible) return;
      screen.set(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight));
      const headAt = Math.min(time, sequence.spiralEnd);
      const timeSinceEnd = Math.max(0, time - sequence.spiralEnd);
      const headFade = (1 - smooth(timeSinceEnd, .01, .28)) * smooth(time, sequence.departure, sequence.departure + .12);
      ignitionPath(headAt, head.position);
      spill.position.copy(head.position);
      headFlare.position.copy(head.position);
      head.material.opacity = headFade;
      spill.material.opacity = headFade * .82;
      headFlare.material.opacity = headFade * .76;
      const start = Math.max(sequence.departure, headAt - 2.05);
      for (let i = 0; i < count; i++) {
        const at = mix(start, headAt, i / (count - 1));
        ignitionPath(at, point);
        const last = at >= headAt - .006;
        ignitionPath(last ? at - .006 : at + .006, ahead);
        if (last) ahead.multiplyScalar(-1).addScaledVector(point, 2);
        position.setXYZ(i, point.x, point.y, point.z);
        const age = time - at;
        const flash = Math.exp(-age * 5.2) * .74;
        const wake = .58 * Math.exp(-age * .82) * (1 - smooth(age, 1.25, 2.05));
        const shine = (.6*flash + .38*wake)*(1-smooth(timeSinceEnd,0,.50)) * smooth(at, sequence.departure, sequence.departure + .07);
        alpha.setX(i, shine);
        for (let side = 0; side < 2; side++) {
          const slot = i * 2 + side;
          center.setXYZ(slot, point.x, point.y, point.z);
          next.setXYZ(slot, ahead.x, ahead.y, ahead.z);
          radiance.setX(slot, shine);
        }
      }
      position.needsUpdate = alpha.needsUpdate = true;
      center.needsUpdate = next.needsUpdate = radiance.needsUpdate = true;
    };
  }

  function points(positions, scales, seeds, material, colors) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new T.Float32BufferAttribute(scales, 1));
    geometry.setAttribute('aSeed', new T.Float32BufferAttribute(seeds, 1));
    if (colors) geometry.setAttribute('aTint', new T.Float32BufferAttribute(colors, 3));
    return new T.Points(geometry, material);
  }

  function worldDust(scene, clock, pixel, motion, glowPhase, audioBeat) {
    const rand = random(73931);
    const positions = [], scales = [], seeds = [];
    for (let i = 0; i < settings.deepStars; i++) {
      const star = polar(mix(42, 111, rand()), rand() * TAU, mix(11, 70, rand()));
      positions.push(star.x, star.y, star.z);
      scales.push(rand() < .019 ? 3.2 : mix(.68, 1.68, rand()));
      seeds.push(rand());
    }
    const commonFragment = /* glsl */`
      varying float vAlpha,vSeed,vNear;
      void main() {
        vec2 p=gl_PointCoord-.5;
        float d=length(p)*2.;
        float blur=mix(19.,5.,vNear);
        float a=exp(-d*d*blur)*(.48+.52*(1.-vNear))+exp(-d*d*4.2)*.18;
        if(vSeed>.965) {
          float arms=exp(-abs(p.x)*37.-abs(p.y)*7.)+exp(-abs(p.y)*37.-abs(p.x)*7.);
          a+=arms*.32;
        }
        a*=1.-smoothstep(.67,1.0,d);
        vec3 c=mix(vec3(.29,.54,.87),vec3(.77,.93,1.),vSeed);
        gl_FragColor=vec4(c,a*vAlpha);
        #include <colorspace_fragment>
      }`;
    const starMaterial = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uBurst: glowPhase, uBeat: audioBeat }, fragmentShader: commonFragment,
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uBurst,uBeat;
        attribute float aSize,aSeed;
        varying float vAlpha,vSeed,vNear;
        void main() {
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=aSize*(1.+uBeat*(aSeed>.92 ? .28 : .08))*uPixel;
          vSeed=aSeed; vNear=0.;
          vAlpha=(.80+.34*uBurst+.26*uBeat)*(.26+.49*aSeed)*(.73+.27*sin(aSeed*91.+uTime*(.25+aSeed*.59)));
        }`,
    });
    const stars = points(positions, scales, seeds, starMaterial);
    stars.layers.set(2);
    scene.add(stars);
    positions.length = scales.length = seeds.length = 0;
    for (let i = 0; i < settings.snowParticles; i++) {
      positions.push(mix(-28, 28, rand()), rand() * 28, mix(-28, 28, rand()));
      const seed = rand();
      scales.push(seed > .991 ? mix(3.6, 5.7, rand()) : mix(.62, 1.66, rand()));
      seeds.push(seed);
    }
    const snowMaterial = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uTouch: motion, uBurst: glowPhase, uBeat: audioBeat }, fragmentShader: commonFragment,
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uBurst,uBeat;
        uniform vec4 uTouch;
        attribute float aSize,aSeed;
        varying float vAlpha,vSeed,vNear;
        ${quietSignature}
        void main() {
          vec3 p=position;
          p.y=mod(p.y-uTime*(.34+aSeed*.76),28.);
          p.x+=sin(uTime*.42+aSeed*30.+p.y*.14)*.73+p.y*.058;
          p.z+=cos(uTime*.28+aSeed*20.+p.y*.19)*.54;
          vec3 delta=p-uTouch.xyz;
          p+=normalize(delta+vec3(.0001))*exp(-dot(delta,delta)*.19)*uTouch.w*.69;
          vec4 view=modelViewMatrix*vec4(p,1.);
          float d=-view.z;
          vNear=1.-smoothstep(2.,10.,d);
          gl_PointSize=clamp(aSize*(1.+.16*uBeat)*187./max(1.,d),.9,26.)*uPixel;
          vSeed=aSeed*.94;
          vAlpha=smoothstep(.9,5.2,d)*smoothstep(.05,.80,p.y)*(1.-smoothstep(25.,28.,p.y));
          vAlpha*=(.66+.32*uBurst+.22*uBeat)*mix(.10,.44,aSeed)*(1.-smoothstep(36.,59.,d));
          gl_Position=projectionMatrix*view;
          vAlpha*=signatureMask(gl_Position.xy/max(.001,gl_Position.w));
        }`,
    });
    const snow = points(positions, scales, seeds, snowMaterial);
    snow.frustumCulled = false;
    snow.layers.set(2);
    scene.add(snow);
    return { snow, stars };
  }

  const facet = new T.CylinderGeometry(.055, 1, 1, 5, 1, false);
  const spindle = new T.OctahedronGeometry(1, 0);
  const unitY = V(0, 1, 0);
  const pose = new T.Object3D();
  const axis = V();
  const iceTints = [0x285985, 0x3b75a8, 0x579ec3, 0x8ad8ef, 0xafe8fa, 0x536fa7, 0x66cbd4];
  function crystalIce(color, options = {}) {
    return new T.MeshPhysicalMaterial({
      color, metalness: .33, roughness: .26, clearcoat: .92, clearcoatRoughness: .11,
      envMapIntensity: 1.13, flatShading: true, ...options,
    });
  }
  function addGlintEdges(mesh, tint, opacity) {
    const edges = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 19), new T.LineBasicMaterial({
      color: tint, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    mesh.add(edges);
    return edges.material;
  }
  function placeBranch(batch, index, start, end, width, height, color, roll) {
    axis.subVectors(end, start);
    pose.position.copy(start).lerp(end, .5);
    pose.quaternion.setFromUnitVectors(unitY, axis.clone().normalize());
    pose.rotateY(roll);
    pose.scale.set(width, axis.length(), height);
    pose.updateMatrix();
    batch.setMatrixAt(index, pose.matrix);
    batch.setColorAt(index, color);
  }

  function starGem(outer, inner, pointsCount, depth, material, crown = false) {
    const coords = [], count = pointsCount * 2;
    for (let i = 0; i < count; i++) {
      const angle = Math.PI / 2 + i * TAU / count;
      const northStar = crown && pointsCount === 8;
      const radius = i % 2 === 0 ? outer * (northStar && i % 4 ? .56 : 1) : inner;
      coords.push([Math.cos(angle) * radius, Math.sin(angle) * radius * (northStar ? 1.19 : 1)]);
    }
    const vertices = [], colors = [];
    for (const sign of [1, -1]) {
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count;
        const [a, b] = sign === 1 ? [coords[i], coords[next]] : [coords[next], coords[i]];
        vertices.push(0, 0, depth * sign, ...a, 0, ...b, 0);
        const tint = new T.Color(crown ? [0xe6ba7c, 0xa6c2d6, 0xffd798, 0x799cc2, 0xd9ae79][(i + (sign < 0 ? 2 : 0)) % 5]
          : i % 4 < 2 ? 0xc0e9ff : 0x6db4f5);
        for (let j = 0; j < 3; j++) colors.push(tint.r, tint.g, tint.b);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const star = new T.Mesh(geometry, material);
    addGlintEdges(star, crown ? settings.champagneHighlight : 0xa6e0ff, crown ? .26 : .36);
    return star;
  }

  function crystalShardGeometry(needle = false) {
    const rings = needle ? [[-.5,.42],[-.24,1],[.50,.025]] : [[-.5,.17],[-.36,.75],[.05,1],[.36,.75],[.50,.01]];
    const sides = needle ? 4 : 6;
    const points = [], tint = [], edge = [];
    function vertex(level, side, u, shade) {
      const [y, radius] = rings[level];
      const angle = side * TAU / sides + y * .068;
      points.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      tint.push(shade, shade * .98, mix(shade, 1, .11));
      edge.push(u);
    }
    for (let i = 0; i < sides; i++) {
      const shade = [.95, .67, .86, .54, .76, .61][i];
      for (let k = 0; k < rings.length - 1; k++) {
        vertex(k, i, 0, shade); vertex(k + 1, i, 0, shade); vertex(k, i + 1, 1, shade);
        vertex(k, i + 1, 1, shade); vertex(k + 1, i, 0, shade); vertex(k + 1, i + 1, 1, shade);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    geometry.setAttribute('aEdge', new T.Float32BufferAttribute(edge, 1));
    geometry.computeVertexNormals();
    return geometry;
  }

  function condensingMaterial(material, traveling, crystalline, formAlpha) {
    material.transparent = true;
    material.onBeforeCompile = shader => {
      shader.uniforms.uTravel = traveling; shader.uniforms.uBuild=traveling.build;
      shader.uniforms.uFormAlpha = formAlpha;
      const edgeVertex = crystalline ? 'attribute float aEdge; varying vec2 vIceEdge;' : '';
      shader.vertexShader = `uniform float uTravel,uBuild; attribute vec3 aOrigin; attribute float aGrowth; varying float vLit; varying float vWarm; ${edgeVertex}\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float lock=smoothstep(2.90,4.80,uBuild);
          float pulse=smoothstep(4.54,4.80,uBuild)*(1.-smoothstep(4.80,5.32,uBuild));
          vLit=smoothstep(.08,.98,lock);
          vWarm=pulse;
          ${crystalline ? 'vIceEdge=vec2(aEdge,position.y);' : ''}`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
          float arc=.85*lock;
          vec3 source=aOrigin;
          source.xz=mat2(cos(arc),sin(arc),-sin(arc),cos(arc))*source.xz;
          mvPosition.xyz+=(source-instanceMatrix[3].xyz)*(1.-lock);
          mvPosition=modelViewMatrix*mvPosition;
          gl_Position=projectionMatrix*mvPosition;`);
      const edgeFragment = crystalline ? 'varying vec2 vIceEdge;' : '';
      shader.fragmentShader = `uniform float uFormAlpha; varying float vLit; varying float vWarm; ${edgeFragment}\n${shader.fragmentShader}`
        .replace('#include <opaque_fragment>', `
        outgoingLight *= ${crystalline ? 'mix(.24,1.,vLit)' : 'mix(.19,.76,vLit)'};
        diffuseColor.a *= uFormAlpha; outgoingLight=outgoingLight*(1.+.20*vWarm)+vec3(.055,.095,.13)*vWarm;
        ${crystalline ? `
        float edge=min(vIceEdge.x,1.-vIceEdge.x);
        float outline=(1.-smoothstep(.006,.121,edge))*smoothstep(-.42,.32,vIceEdge.y);
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
          vec3 eye=normalize(vViewPosition);
          vec3 bend=refract(-eye,normal,1./1.31);
          vec3 interior=envMapRotation*inverseTransformDirection(bend,viewMatrix);
          vec3 transmitted=textureCubeUV(envMap,interior,.19).rgb;
          float rim=pow(1.-clamp(dot(normal,eye),0.,1.),3.0);
          outgoingLight+=transmitted*vec3(.27,.65,1.)*(.065+rim*.31)*diffuseColor.rgb*vLit;
        #endif
        outgoingLight+=vec3(.44,.68,.84)*outline*(.25*vLit+.70*vWarm);
        outgoingLight+=vec3(.073,.175,.29)*vWarm*smoothstep(-.22,.48,vIceEdge.y);
        diffuseColor.a*=mix(.63,.91,vLit);` : ''}
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => crystalline ? 'crystal growth and refraction' : 'crystal growth';
    return material;
  }

  function crownDust(clock, pixel, crownPhase, height) {
    const rand = random(96132);
    const coords = [], scales = [], seeds = [];
    for (let i = 0; i < 480; i++) {
      const wedge = Math.floor(rand() * 10);
      const a = Math.PI / 2 + wedge * TAU / 10;
      const b = a + TAU / 10;
      const r1 = wedge % 2 ? .35 : .85, r2 = wedge % 2 ? .85 : .35;
      const t = rand(), fill = mix(.35, 1.04, Math.sqrt(rand()));
      coords.push(mix(Math.cos(a) * r1, Math.cos(b) * r2, t) * fill,
        mix(Math.sin(a) * r1, Math.sin(b) * r2, t) * fill, mix(-.19, .19, rand()));
      scales.push(mix(1.5, 5.3, rand()));
      seeds.push(rand());
    }
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uCrown: crownPhase, uTime: clock, uPixel: pixel },
      vertexShader: /* glsl */`
        uniform float uCrown,uTime,uPixel;
        attribute float aSize,aSeed;
        varying float vAlpha;
        void main() {
          float s=smoothstep(.04+aSeed*.12,.70+aSeed*.12,uCrown);
          float sweep=aSeed*26.+uCrown*9.;
          vec3 scattered=vec3(cos(sweep)*(.36+aSeed*.95),-3.05+1.4*aSeed,sin(sweep)*(.36+aSeed*.95));
          vec3 p=mix(scattered,position,s);
          vec4 view=modelViewMatrix*vec4(p,1.);
          vAlpha=smoothstep(.025,.24,uCrown)*(1.-smoothstep(.65,.99,uCrown))*(.46+.54*aSeed);
          vAlpha*=.64+.36*sin(uTime*8.5+aSeed*113.);
          gl_PointSize=clamp(aSize*33./max(1.,-view.z),1.,12.)*uPixel;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader: /* glsl */`
        varying float vAlpha;
        void main(){
          float d=dot(gl_PointCoord-.5,gl_PointCoord-.5)*4.;
          gl_FragColor=vec4(.41,.76,1.,vAlpha*exp(-d*6.5)*(1.-smoothstep(.69,1.,d)));
          #include <colorspace_fragment>
        }`,
    });
    const dust = points(coords, scales, seeds, material);
    dust.position.y = height;
    dust.frustumCulled = false;
    dust.layers.set(1);
    return dust;
  }

  // A common ellipsoidal volume for both the crystal instances and the point cloud.
  function cloudPoint(rng,out,i){
    const phi=TAU*rng(), lat=rng()*2-1, r=.24+.76*Math.cbrt(rng());
    const w=r*Math.sqrt(1-lat*lat)*(1+.11*Math.sin(3*phi+5*lat));
    out[3*i]=9.25*w*Math.cos(phi);
    out[3*i+1]=6.8+6.4*r*lat;
    out[3*i+2]=6.8*w*Math.sin(phi);
  }
  function seedSnowflake(geo,count){
    const rng=random(22811), ice=new Float32Array(count*3), cloud=new Float32Array(count*3);
    for(let i=0;i<count;i++){
      cloudPoint(rng,cloud,i);
      const arm=i%6, kind=rng(), t=rng(), side=rng()<.5?-1:1;
      let angle=arm*TAU/6, x=0,y=0,z=(rng()+rng()-1)*.22;
      if(kind<.17){
        angle=TAU*t;
        y=(i%4===0?4.93:4.71)+(rng()-.5)*.068;
        z+=.16*Math.sin(angle*6);
      }else if(kind<.47){
        y=.14+4.29*t;
      }else if(kind<.87){
        const j=Math.floor(rng()*4), len=[.66,1.12,.95,.56][j];
        y=[1.06,1.87,2.62,3.42][j]+len*t*.83;
        x=side*len*t*.85;
        z+=side*t*.21;
      }else{
        const r=i%2===0?.98:1.28;
        x=side*t*r*.433; y=r*(1-.25*t);
      }
      const blur=(rng()+rng()-1)*(kind<.17?.038:.125);
      x+=blur;y+=(rng()+rng()-1)*.075;
      ice.set([x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),z],3*i);
    }
    geo.setAttribute('aIce',new T.BufferAttribute(ice,3));
    geo.setAttribute('aCloud',new T.BufferAttribute(cloud,3));
  }
  function makeTree(scene, clock, pixel, softLight, flare, glowPhase, audioBeat) {
    const tree = new T.Group();
    scene.add(tree);
    const rand = random(61982);
    const base = f => settings.radius * (1 - f) ** .97;
    const rise = { value: sequence.settled }; // Assembly time in seconds, independent of the ambient clock.
    const traveling = { value: 1.18, build:rise };
    const formAlpha = { value: 1 };
    const crownPhase = { value: 1 };
    const detailColor = new T.Color();
    const coreGeometry = new T.CylinderGeometry(.28, 1, 1, 7, 1);
    const frostGeometry = new T.CylinderGeometry(.11, 1, 1, 5, 1);
    const tipGeometry = crystalShardGeometry(true);
    const core = new T.InstancedMesh(coreGeometry, condensingMaterial(crystalIce(0xffffff, {
      metalness: .01, roughness: .55, clearcoat: .21, envMapIntensity: .53, emissive: 0x0a1b35, emissiveIntensity: .18,
    }), traveling, false, formAlpha), 1700);
    const mist = new T.InstancedMesh(frostGeometry, condensingMaterial(crystalIce(0xffffff, {
      metalness: .025, roughness: .43, clearcoat: .32, envMapIntensity: .82, emissive: 0x234c73, emissiveIntensity: .17,
    }), traveling, false, formAlpha), 6000);
    const glass = new T.InstancedMesh(tipGeometry, condensingMaterial(crystalIce(0xffffff, {
      metalness: .08, roughness: .213, clearcoat: .96, clearcoatRoughness: .08, ior: 1.31,
      envMapIntensity: 1.29, emissive: 0x0d2c4b, emissiveIntensity: .16,
      vertexColors: true, transparent: true, opacity: .94, depthWrite: true,
    }), traveling, true, formAlpha), 10240);
    const branches = [core, mist, glass];
    glass.layers.set(1);
    branches.forEach(batch => {
      batch.geometry.setAttribute('aGrowth', new T.InstancedBufferAttribute(new Float32Array(batch.count), 1));
      const origin=new Float32Array(batch.count*3);
      const rng=random(73412+batch.count);
      for(let i=0;i<batch.count;i++) cloudPoint(rng,origin,i);
      batch.geometry.setAttribute('aOrigin',new T.InstancedBufferAttribute(origin,3));
      batch.count = 0;
    });
    function segment(batch, start, end, width, thickness, tint, height, azimuth) {
      detailColor.setHex(tint).multiplyScalar(mix(.79, 1.15, rand()));
      const index = batch.count++;
      placeBranch(batch, index, start, end, width, thickness, detailColor, rand() * TAU);
      const elevation = clamp((height - .55) / (settings.height - .40), 0, 1);
      const atHeight = sequence.startAngle + elevation * sequence.turns * TAU;
      const phase = Math.atan2(Math.sin(azimuth - atHeight), Math.cos(azimuth - atHeight)) / TAU;
      batch.geometry.getAttribute('aGrowth').setX(index, clamp(elevation + phase * .18 + rand() * .014, .01, .986));
    }
    const innerTints = [0x13253e, 0x203753, 0x294461, 0x1b344e];
    const middleTints = [0x3f6d8e, 0x5483a6, 0x6992ae, 0x406585];
    const edgeTints = [0x6daed4, 0x8ac2e0, 0xa6d4ea, 0xc9e9f7, 0x6599c2, 0x8fb7d1];
    const interval = .716;
    for (let tier = 0; tier < settings.branches; tier++) {
      const f = tier / settings.branches;
      const n = Math.round(mix(24, 9, f));
      const offset = rand() * .35 + tier * .565;
      const nominalY = .88 + tier * interval;
      segment(core, V(0, tier * .755, 0), V(0, tier * .755 + .83, 0), .26 * (1 - f * .71), .23 * (1 - f * .69), 0x203b5b, nominalY - .55, offset);
      for (let j = 0; j < n; j++) {
        const a = j * TAU / n + offset + mix(-.07, .072, rand());
        const r = base(f) * mix(.81, 1.064, rand());
        const y = nominalY + Math.sin(a * 3 + tier * 1.6) * .139 + mix(-.151, .151, rand());
        const root = polar(r * .034, a, y + mix(.43, .64, rand()));
        const mid = polar(r * .52, a + .034, y + .19);
        const tip = polar(r, a + mix(-.047,.066,rand()), y - .14 + rand() * .19);
        const taper = 1 - f * .49;
        segment(core, root, mid, mix(.125,.189,rand()) * taper, .132 * taper, innerTints[j % 4], y, a);
        segment(mist, mid, tip, mix(.057,.116,rand()) * taper, .074 * taper, middleTints[(j+2)%4], y, a);
        const tangent = V(Math.cos(a), 0, -Math.sin(a));
        const outward = V(Math.sin(a), 0, Math.cos(a));
        for (let rank = 0; rank < 4; rank++) {
          const along = .29 + rank * .182;
          const fork = along < .52 ? root.clone().lerp(mid, along/.52) : mid.clone().lerp(tip, (along-.52)/.48);
          for (const sign of [-1,1]) {
            const start = fork.clone().addScaledVector(tangent, sign*.035);
            const reach = Math.min(r*.42+.20, mix(.49,.99,rand())*taper);
            const end = start.clone().addScaledVector(outward, reach*.69)
              .addScaledVector(tangent, sign*reach*mix(.61,1.0,rand())).add(V(0,mix(-.24,.28,rand())*taper,0));
            segment(mist,start,end,mix(.041,.074,rand())*taper,.048*taper,middleTints[(j+rank)%4],y,a);
            for (let k = 0; k < 5; k++) {
              const anchor = start.clone().lerp(end, .18+k*.185);
              const length = Math.min(.16+r*.19,mix(.21,.49,rand())*taper);
              const fan = (k%2 ? -1:1)*mix(.27,.75,rand()) + sign*.39;
              const needle = anchor.clone().addScaledVector(outward,length*mix(.68,1.12,rand()))
                .addScaledVector(tangent,length*fan).add(V(0,length*mix(-1,.91,rand()),0));
              const outer = rank > 1 || k > 2 || rand() > .60;
              const palette = outer ? edgeTints : middleTints;
              const color = palette[(j+rank+k+tier)%palette.length];
              const width = mix(.016,.043,rand())*taper;
              segment(outer?glass:mist,anchor,needle,width,width*mix(.62,.98,rand()),color,y+(outer?.10:0),a);
            }
          }
        }
        const subAzimuth = a + mix(.21,.41,rand());
        const fork = polar(r*.18,subAzimuth,y+.38), subTip=polar(r*mix(.48,.77,rand()),subAzimuth,y+.34);
        segment(core,fork,subTip,.105*taper,.082*taper,innerTints[(tier+j)%4],y,subAzimuth);
        for (let index=0; index<4; index++) {
          const baseNeedle=fork.clone().lerp(subTip,.39+index*.19);
          const point=baseNeedle.clone().addScaledVector(outward,.39*taper)
            .addScaledVector(tangent,(index%2?-.24:.24)*taper).add(V(0,mix(.05,.26,rand())*taper,0));
          segment(mist,baseNeedle,point,.036*taper,.041*taper,middleTints[index],y+.22,subAzimuth);
        }
        const leader = tip.clone().addScaledVector(outward,.17*taper).add(V(0,.117*taper,0));
        segment(glass,mid.clone().lerp(tip,.85),leader,.055*taper,.040*taper,edgeTints[(tier+j)%6],y+.16,a);
      }
    }
    segment(glass, V(0, 10.5, 0), V(0, settings.height, 0), .143, .136, 0x94bcd4, 11.0, 0);
    tree.add(...branches);
    const ribbon = makeSilverRibbon(traveling);
    const orbit = makeOrbitDust(clock, pixel, traveling, base, glowPhase, audioBeat);
    tree.add(ribbon.mesh, ribbon.light, makeTreeLights(clock, pixel, traveling, base), orbit);

    const positions = [], scales = [], seeds = [], colors = [];
    const cloudColors = [0x549abc, 0x74b6cc, 0x79a9d0, 0xa7d9ee, 0xcdebf6, 0x93cbdc];
    const diamondColors = [0x66f0ff, 0xff8fd4, 0xffd778, 0xb68eff];
    const garlandPoints = Math.floor(settings.treeParticles * .21);
    for (let i = 0; i < settings.treeParticles; i++) {
      const garland = i < garlandPoints;
      const u = rand();
      const h = garland ? u ** 1.36 : u ** 1.30;
      let a = rand() * TAU;
      let r = base(h) * (.33 + .72 * Math.sqrt(rand()));
      let y = .93 + h * (settings.height - .98);
      if (garland) {
        a = u * TAU * settings.spiralTurns + mix(-.060, .060, rand());
        r = (base(h) + .082 + Math.sin(h * TAU * 7.3) * .10) * mix(.92, 1.044, rand());
        y += mix(-.115, .115, rand()) * (1.07 - h * .62);
      } else {
        const tierPosition = Math.round((y - .88) / interval) * interval + .88;
        y = mix(y, tierPosition, .68) + mix(-.19, .25, rand());
      }
      const particle = polar(r, a, y);
      positions.push(particle.x, particle.y, particle.z);
      const seed = rand();
      const isDiamond = seed > .94;
      scales.push(isDiamond ? mix(2.6, 5.4, rand()) : mix(.73, garland ? 2.35 : 1.81, rand()));
      seeds.push(seed);
      if (isDiamond) {
        detailColor.setHex(diamondColors[i % 4]).multiplyScalar(1.38);
      } else {
        detailColor.setHex(cloudColors[Math.floor(rand() * cloudColors.length)]);
        detailColor.multiplyScalar(garland ? .88 : .55);
      }
      colors.push(detailColor.r, detailColor.g, detailColor.b);
    }
    const particleMaterial = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uAssemblyTime: rise, uScatter: { value: 0 }, uGalaxyBurst: { value: 0 }, uBeat: audioBeat },
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uAssemblyTime,uScatter,uGalaxyBurst,uBeat;
        attribute float aSize,aSeed;
        attribute vec3 aTint; attribute vec3 aIce,aCloud;
        varying vec3 vTint;
        varying float vAlpha,vSeed; varying vec4 vSnow;
        void main() {
          vec3 p=position;
          float unfold=smoothstep(1.4,1.60,uAssemblyTime);
          float spin=smoothstep(1.4,2.10,uAssemblyTime);
          float scatter=smoothstep(2.10,2.9,uAssemblyTime);
          float settled=smoothstep(2.9,4.8,uAssemblyTime);
          float stream=smoothstep(4.54,4.8,uAssemblyTime)*(1.-smoothstep(4.8,5.32,uAssemblyTime));
          float rot=spin*.98-.38;
          vec3 flake=aIce;
          flake.xy=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*flake.xy;
          float tilt=.38*sin(6.2831853*spin)+.12;
          flake.xz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*flake.xz;
          flake=vec3(0.,7.45,0.)+flake*unfold;
          vec3 origin=aCloud;
          float flight=smoothstep(2.10,2.82,uAssemblyTime)*(1.-smoothstep(3.86,4.75,uAssemblyTime));
          float id=aSeed*9500.;
          origin+=flight*vec3(.33*sin(id+2.*uAssemblyTime),.36*cos(id+1.6*uAssemblyTime),.32*sin(id));
          float swirl=.85*settled-.38*(1.-scatter);
          origin.xz=mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*origin.xz;
          float wave=uTime*.54+p.y*1.2+aSeed*3.;
          p.xz+=vec2(p.z,-p.x)*sin(wave)*.008;
          p.y+=sin(wave+aSeed*6.3)*.029;
          p=mix(mix(flake,origin,scatter),p,settled);
          if(uScatter>0.){
            if(aSeed>=.64){
              float theta=aSeed*427.+uTime*.036+uScatter*.61;
              float latitude=fract(aSeed*739.3)*2.-1.;
              float radius=4.2+fract(aSeed*1937.6)*13.5;
              vec3 ray=vec3(cos(theta),latitude*.77,sin(theta));
              ray.xz*=sqrt(max(0.,1.-latitude*latitude));
              p=mix(p,vec3(0.,5.62,0.)+ray*radius,uScatter);
            }
          }
          if(uGalaxyBurst>0.){
            float gSwirl=aSeed*613.+uTime*(.055+fract(aSeed*31.7)*.04)+uGalaxyBurst*1.45;
            vec3 gPos;
            if(aSeed<.28){
              float rCore=.4+pow(fract(aSeed*89.1),1.6)*4.2;
              gPos=vec3(cos(gSwirl)*rCore,(fract(aSeed*197.3)-.5)*6.8,sin(gSwirl)*rCore);
              gPos.y+=gPos.x*.22;
            } else {
              float gLat=fract(aSeed*739.3)*2.-1.;
              float gArm=sin(gSwirl*2.0+gLat*3.2)*.24;
              float gRad=3.2+pow(fract(aSeed*1937.6),.85)*19.5;
              vec3 gRay=vec3(cos(gSwirl+gArm),gLat*.86,sin(gSwirl+gArm));
              gRay.xz*=sqrt(max(0.,1.-gLat*gLat));
              gPos=gRay*gRad;
            }
            p=mix(p,vec3(0.,5.62,0.)+gPos,uGalaxyBurst);
          }
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          float dBoost=aSeed>.94 ? 1.28 : 1.0;
          float gSize=1.+uGalaxyBurst*(aSeed>.88 ? .85 : .42);
          gl_PointSize=clamp(aSize*dBoost*gSize*(mix(.35,1.,settled)+uBeat*(aSeed>.85 ? .34 : .12))*30./-view.z,.68,14.5)*uPixel;
          vAlpha=(.34+.66*pow(.5+.5*sin(uTime*(.7+aSeed*1.8)+aSeed*43.+p.y*.72),2.));
          float crossStar=step(.94,aSeed);
          float live=smoothstep(1.405,1.61,uAssemblyTime);
          float sparkle=(.67+.33*sin(aSeed*195.+uTime*2.1));
          // The large snowflake separates into rotating crystals on the same paths as the tree lights.
          float crystal=step(.982,aSeed);
          float depth=clamp(26./max(1.,-view.z),.6,1.6);
          float sizeSeed=.5+.5*sin(id*3.47);
          float theta=id+uAssemblyTime*(.45+.7*sizeSeed)*sign(cos(id));
          float morph=flight*crystal;
          vSnow=vec4(cos(theta),sin(theta),morph,.78+.22*cos(id+uAssemblyTime*2.));
          float baseSize=mix((2.45+aSeed*1.55+crossStar*4.4)*uPixel,gl_PointSize,settled);
          float diameter=(12.+20.*sizeSeed*sizeSeed)*depth*uPixel;
          gl_PointSize=mix(baseSize,clamp(diameter,10.,72.),morph);
          float baseAlpha=mix((.135+.075*smoothstep(1.,1.9,uPixel))*sparkle*(1.+.35*crossStar),vAlpha*mix(.38,.92,crossStar),settled);
          float snowAlpha=crystal*(.43+.23*sizeSeed)*min(depth,1.);
          vAlpha=live*mix(baseAlpha,snowAlpha,flight)*(1.+.48*stream);
          vAlpha*=mix(aSeed>=.64 ? (1.+uScatter*(aSeed>.96 ? .85 : -.12)) : mix(1.,.34,uScatter), 1.+uGalaxyBurst*(aSeed>.85 ? 1.15 : .55), uGalaxyBurst);
          vAlpha*=1.+uBeat*(aSeed>.85 ? .42 : .18);
          vec3 ice=mix(vec3(.156,.855,1.),vec3(.91,.98,1.),smoothstep(.49,.98,aSeed));
          vec3 frost=mix(vec3(.19,.69,1.),vec3(.89,.98,1.),sizeSeed);
          vSeed=aSeed; vTint=mix(mix(ice,aTint,settled),frost,morph)+vec3(.22,.26,.28)*stream;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vTint;
        varying float vAlpha,vSeed; varying vec4 vSnow;
        void main() {
          vec2 p=gl_PointCoord-.5;
          float d=length(p)*2.;
          float core=exp(-d*d*22.);
          float a=exp(-d*d*5.2)*.78+core*.74;
          vec3 col=vTint;
          if(vSeed>.94) {
            float crossArms=exp(-abs(p.x)*26.-abs(p.y)*3.6)+exp(-abs(p.y)*26.-abs(p.x)*3.6);
            float diag=exp(-abs(p.x+p.y)*22.-abs(p.x-p.y)*8.)+exp(-abs(p.x-p.y)*22.-abs(p.x+p.y)*8.);
            a+=crossArms*.56+diag*.16;
            col=mix(vTint,vec3(1.0,.99,1.0),clamp(core*.75+crossArms*.22,0.,1.));
          }
          if(vSnow.z>.001){
            vec2 q=mat2(vSnow.x,vSnow.y,-vSnow.y,vSnow.x)*(2.*p);
            q.y/=vSnow.w;
            // Fold into one of six sectors, then draw the stem and three pairs of barbs.
            vec2 u=abs(q);
            vec2 axis=vec2(.5,.8660254);
            if(dot(u,axis)>u.x)u=vec2(dot(u,axis),abs(dot(u,vec2(-axis.y,axis.x))));
            float dist=length(u-vec2(clamp(u.x,0.,.89),0.));
            vec2 dir=vec2(.66,.751266);
            for(int j=0;j<3;j++){
              float t=float(j);
              vec2 k=u-vec2(.22+.206*t,0.);
              dist=min(dist,length(k-dir*clamp(dot(k,dir),0.,.245-.049*t)));
            }
            float aa=max(.024,fwidth(dist)*.8);
            float ink=1.-smoothstep(.026-aa,.04+aa,dist);
            float frost=ink+.22*exp(-dist*12.)+.15*exp(-d*d*5.);
            a=mix(a,frost,vSnow.z);
            col=mix(col,vTint,vSnow.z);
          }
          gl_FragColor=vec4(min(col,vec3(1.55)),min(.84,a*vAlpha*(1.-smoothstep(.72,1.,d))));
          #include <colorspace_fragment>
        }`,
    });
    const particles = points(positions, scales, seeds, particleMaterial, colors);
    // Fine crystalline ribs stay legible between the grains, even without Bloom.
    const filigree=new T.Mesh(new T.PlaneGeometry(10.6,10.6),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
      uniforms:{uBuild:rise},
      vertexShader:`uniform float uBuild;
        varying vec2 vLocal;
        void main(){
          float spin=smoothstep(1.4,2.10,uBuild);
          float rot=spin*.98-.38, tilt=.38*sin(6.2831853*spin)+.12;
          vec3 q=position;
          vLocal=q.xy;
          q.xy=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*q.xy;
          q.xz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*q.xz;
          q*=smoothstep(1.4,1.60,uBuild);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
        }`,
      fragmentShader:`uniform float uBuild;
        varying vec2 vLocal;
        float edge(vec2 p,vec2 a,vec2 b){
          vec2 v=b-a;
          return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
        }
        void main(){
          vec2 p=abs(vLocal);
          vec2 axis=vec2(.8660254,.5);
          if(dot(p,axis)>p.y)p=vec2(abs(dot(p,vec2(.5,-.8660254))),dot(p,axis));
          float r=length(p), aa=clamp(fwidth(r),.006,.085);
          float d=edge(p,vec2(0.),vec2(0.,4.45));
          d=min(d,edge(p,vec2(0.,1.06),vec2(.561,1.608)));
          d=min(d,edge(p,vec2(0.,1.87),vec2(.952,2.80)));
          d=min(d,edge(p,vec2(0.,2.62),vec2(.808,3.409)));
          d=min(d,edge(p,vec2(0.,3.42),vec2(.476,3.885)));
          float hex=dot(p,vec2(.5,.8660254));
          float lace=min(abs(hex-.85),abs(hex-1.11));
          lace=min(lace,edge(p,vec2(0.,.16),vec2(.41,.76)));
          lace=min(lace,edge(p,vec2(.41,.76),vec2(0.,1.66)));
          lace=min(lace,edge(p,vec2(0.,3.70),vec2(.17,4.06)));
          lace=min(lace,edge(p,vec2(.17,4.06),vec2(0.,4.45)));
          float ring=min(abs(r-4.71),abs(r-4.93));
          float spine=1.-smoothstep(.012,.038+aa,d);
          float fine=1.-smoothstep(.002,.016+aa,lace);
          float aura=.27*exp(-d*11.)+.15*exp(-lace*16.)+.45*exp(-r*2.6);
          float rim=.18*exp(-ring*26.)+.58*exp(-length(p-vec2(0.,4.71))*13.);
          float light=.54*spine+.39*fine+aura+rim;
          float fade=smoothstep(1.42,1.61,uBuild)*(1.-smoothstep(2.07,2.34,uBuild));
          vec3 tint=mix(vec3(.085,.67,1.),vec3(.87,1.,1.),.68*spine+.18*fine);
          gl_FragColor=vec4(tint,fade*min(.84,light));
          #include <colorspace_fragment>
        }`
    }));
    filigree.position.y=7.45;
    filigree.layers.set(1);
    filigree.frustumCulled=false;
    scene.add(filigree);
    seedSnowflake(particles.geometry,seeds.length);
    // Blend flakes behind the translucent facets before those facets write depth.
    particles.renderOrder=-2;
    particles.frustumCulled = false;
    particles.layers.set(1);
    tree.add(particles);

    const top = new T.Group();
    top.position.y = settings.height + .49;
    const starMaterial = crystalIce(0xf4eee2, {
      emissive: settings.champagne, emissiveIntensity: .44 * settings.warmGlowGain, roughness: .20, metalness: .08,
      vertexColors: true, envMapIntensity: 1.34, clearcoatRoughness: .09,
    });
    const topper = new T.Group();
    const mainStar = starGem(.93, .209, 8, .29, starMaterial, true);
    topper.add(mainStar);
    const transverse = starGem(.71, .166, 8, .20, starMaterial, true);
    transverse.rotation.y = Math.PI / 2;
    topper.add(transverse);
    top.add(topper);
    const halo = glow(softLight, settings.champagne, .44, 3.65);
    halo.layers.set(1);
    top.add(halo);
    const outerHalo = glow(softLight, settings.champagneHighlight, .24, 5.6);
    outerHalo.layers.set(1);
    top.add(outerHalo);
    const glint = glow(flare, settings.champagneHighlight, .42, 2.45);
    glint.layers.set(1);
    top.add(glint);
    const burst = glow(flare, settings.champagneHighlight, 0, 4.1);
    burst.layers.set(1);
    top.add(burst);
    const starLight = new T.PointLight(0xffd796, 1.9, 13.5, 1.75);
    top.add(starLight);
    const starHit = new T.Mesh(
      new T.SphereGeometry(1.38, 12, 10),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    starHit.layers.set(1);
    topper.add(starHit);
    const rays = makeStarRays(softLight);
    topper.add(rays);
    const starRings = new T.Group();
    const ringSpecs = [
      { r: 1.24, tilt: [.55, .20, .18], speed: .78, color: 0xffdaa0 },
      { r: 1.48, tilt: [-.62, .85, -.24], speed: -.62, color: 0x8be4ff },
      { r: 1.72, tilt: [1.05, -.42, .35], speed: .48, color: 0xffe4b8 },
    ];
    const starRingItems = ringSpecs.map(spec => {
      const holder = new T.Group();
      holder.rotation.set(...spec.tilt);
      const ringMesh = new T.Mesh(
        new T.TorusGeometry(spec.r, .011, 8, 72),
        new T.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: .58, depthWrite: false, blending: T.AdditiveBlending })
      );
      ringMesh.layers.set(1);
      holder.add(ringMesh);
      const bPos = [], bSize = [], bSeed = [];
      for (let k = 0; k < 56; k++) {
        const ang = (k / 56) * TAU;
        bPos.push(Math.cos(ang) * spec.r, Math.sin(ang) * spec.r, 0);
        bSize.push(k % 7 === 0 ? 3.2 : 1.7);
        bSeed.push(k / 56);
      }
      const bMat = new T.ShaderMaterial({
        uniforms: { uTime: clock, uPixel: pixel, uColor: { value: new T.Color(spec.color) } },
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uTime,uPixel; attribute float aSize,aSeed; varying float vA;
          void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v;
            gl_PointSize=clamp(aSize*28./max(1.,-v.z),1.,9.)*uPixel;
            vA=.45+.55*sin(uTime*3.6+aSeed*42.); }`,
        fragmentShader: `uniform vec3 uColor; varying float vA;
          void main(){ float d=dot(gl_PointCoord-.5,gl_PointCoord-.5)*4.;
            gl_FragColor=vec4(uColor,vA*exp(-d*6.5)*(1.-smoothstep(.65,1.,d)));
            #include <colorspace_fragment> }`,
      });
      const beads = points(bPos, bSize, bSeed, bMat);
      beads.layers.set(1);
      holder.add(beads);
      starRings.add(holder);
      return { group: holder, speed: spec.speed };
    });
    starRings.layers.set(1);
    top.add(starRings);
    tree.add(top);
    const crown = crownDust(clock, pixel, crownPhase, top.position.y);
    tree.add(crown);

    const ornaments = [], balls = [], decorationBlockers = [];
    const gemMaterial = crystalIce(0x98dbff, {
      roughness: .18, metalness: .08, emissive: 0x2b5a77, emissiveIntensity: .17, envMapIntensity: 1.26,
      transparent: true, opacity: .73, depthWrite: false,
    });
    const wire = new T.MeshBasicMaterial({ color: 0x9fd5f2, transparent: true, opacity: .46 });
    const filament = new T.CylinderGeometry(.007, .007, .36, 4);
    const snowflake = flakeGeometry(gemMaterial, .37);
    const pendant = crystalShardGeometry();
    const globe = new T.IcosahedronGeometry(1,1);
    const frostSilver = crystalIce(0xbde3f6, {
      roughness: .18, metalness: .38, clearcoat: .84, emissive: 0x467795, emissiveIntensity: .21,
    });
    const frontOrnaments = [[.21, .38], [.39, -.54], [.60, .56], [.73, -.36]];
    // Alternating faces at successive heights keep each outlet clear of its neighbours.
    const ballSlots = new Map([
      [4,[.83,-.42]], [7,[.74,2.28]], [10,[.66,.97]], [13,[.58,-1.64]],
      [19,[.50,.09]], [22,[.43,-2.81]], [23,[.36,1.94]], [24,[.29,-.79]],
      [25,[.20,.72]], [26,[.14,-1.98]],
    ]);
    for (let i = 0; i < 27; i++) {
      const f = mix(.045, .83, rand());
      const angle = i * 2.39996 + rand() * .5;
      const [tier, azimuth] = ballSlots.get(i) ?? frontOrnaments[i] ?? [f, angle];
      const hangingGlobe = ballSlots.has(i);
      const hangingFlake = !hangingGlobe && (i < frontOrnaments.length || i % 8 === 0);
      const anchor = polar(base(tier) * mix(.96, 1.06, rand()) + (hangingGlobe ? .32 : 0), azimuth, 1.06 + tier * 10.3);
      const group = new T.Group();
      group.position.copy(anchor);
      const string = new T.Mesh(filament, wire);
      string.position.y = -.135;
      group.add(string);
      const crystal = new T.Mesh(hangingFlake ? snowflake : hangingGlobe ? globe : pendant, hangingFlake ? frostSilver : gemMaterial);
      crystal.position.y = hangingFlake ? -.45 : -.53;
      const scale = mix(.076, .145, rand());
      if (hangingFlake) crystal.scale.setScalar(mix(.77, 1.27, rand()));
      else if (hangingGlobe) crystal.scale.setScalar(mix(.202,.26,rand()));
      else {
        crystal.rotation.x = Math.PI;
        crystal.scale.set(scale, mix(.41, .67, rand()), scale);
      }
      crystal.rotation.y = azimuth + mix(-.34, .34, rand());
      if (hangingGlobe) {
        crystal.material = gemMaterial.clone();
        crystal.material.color.setHex(0xbfd2d9);
        crystal.material.emissive.setHex(0x6b9bbd);
        const sweep = { value: 0 }, shine = { value: 0 };
        crystal.material.onBeforeCompile = shader => {
          shader.uniforms.uFacetSweep = sweep;
          shader.uniforms.uFacetShine = shine;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uFacetSweep, uFacetShine;')
            .replace('#include <emissivemap_fragment>', `
              #include <emissivemap_fragment>
              vec3 facetLight = normalize(vec3(mix(-.95, .95, uFacetSweep), .44, .98));
              float facet = pow(max(0., dot(normal, facetLight)), 19.);
              totalEmissiveRadiance += vec3(.59, .85, 1.) * facet * uFacetShine;
            `);
        };
        const edge = addGlintEdges(crystal, 0xd4efff, .41);
        const core = glow(softLight, 0xb2e3ff, .32, 2.62);
        const glint = glow(flare, 0xceeeff, 0, 2.36);
        core.layers.set(1);
        glint.layers.set(1);
        glint.visible = false;
        crystal.add(core, glint);
        balls.push({
          mesh: crystal, edge, core, glint, sweep, shine, photo: photos[balls.length],
          y: crystal.position.y, yaw: crystal.rotation.y, age: Infinity, hover: 0,
        });
      } else {
        decorationBlockers.push(crystal);
        if (i % 7 === 2) crystal.add(glow(softLight, settings.ice, .19, 1.96));
      }
      group.add(crystal);
      tree.add(group);
      ornaments.push(group);
    }

    const star = { root: top, targets: [mainStar, transverse, starHit], glintTargets: [mainStar, transverse], material: starMaterial, rays, glint, outerHalo, light: starLight, age: Infinity, hover: 0 };
    return { filigree, branches, particles, orbit, topper, halo, outerHalo, burst, ornaments, balls, decorationBlockers, star, starRings, starRingItems, ribbon, rise, traveling, formAlpha, crown, crownPhase };
  }

  function makeStarRays(softLight) {
    const position = [], light = [];
    for (const plane of [0, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 2 + i * TAU / 8;
        const finish = (i % 2 ? .78 : 1.38) * (plane ? .78 : 1);
        const x = Math.cos(a), y = Math.sin(a);
        const point = (distance, width, brightness) => {
          const sx = x * distance - y * width, sy = y * distance + x * width;
          position.push(plane ? 0 : sx, sy * 1.19, plane ? -sx : 0);
          light.push(brightness);
        };
        for (const sign of [-1, 1]) {
          point(.16, 0, .08); point(.38, 0, .86); point(.42, sign * .034, 0);
          point(.38, 0, .86); point(finish, 0, 0); point(.42, sign * .034, 0);
        }
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aLight', new T.Float32BufferAttribute(light, 1));
    const material = new T.ShaderMaterial({
      uniforms: { uPower: { value: 0 } }, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: `attribute float aLight; varying float vLight;
        void main(){vLight=aLight; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float uPower; varying float vLight;
        void main(){gl_FragColor=vec4(1.,.83,.56,vLight*uPower);}`,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.layers.set(1);
    const center = glow(softLight, settings.champagneHighlight, 0, 1.26);
    center.layers.set(1);
    mesh.add(center);
    mesh.userData.center = center;
    mesh.visible = false;
    return mesh;
  }

  function ribbonPoint(t, strip, out) {
    const angle = sequence.startAngle + t * TAU * sequence.turns;
    const radius = settings.radius * (.93 - .82 * t) ** 1.01 + .24 + .37 * Math.sin(angle * 1.72 + .8);
    const width = (.49 - .23 * t) * (.89 + .11 * Math.cos(angle * 1.3));
    const curl = .087 * Math.cos(strip * Math.PI) * Math.sin(angle * 1.91) + strip * .16 * Math.cos(angle * 1.53);
    const y = 1.03 + t * 9.82 + .137 * Math.sin(angle * 1.8) + strip * width;
    return out.set(Math.sin(angle + strip * .025) * (radius + curl), y, Math.cos(angle + strip * .025) * (radius + curl));
  }

  function makeSilverRibbon(traveling) {
    const geometry = new T.BufferGeometry();
    const vertices = [], texels = [], indices = [];
    const count = 350, across = 5;
    const p = V();
    for (let i=0; i<=count; i++) {
      const t = i/count;
      for (let j=0; j<=across; j++) {
        const s=j/across;
        ribbonPoint(t, s - .5, p);
        vertices.push(p.x,p.y,p.z);
        texels.push(t,s);
        if(i && j){
          const next=i*(across+1)+j, back=next-across-1;
          indices.push(back-1,next-1,back,back,next-1,next);
        }
      }
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(texels,2));
    geometry.setIndex(indices);
    const flow = { value: -1 };
    const material=new T.ShaderMaterial({
      uniforms:{uTravel:traveling,uFlow:flow},transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:/* glsl */`
        varying vec2 vCloth;
        varying vec3 vWorld;
        void main(){vCloth=uv;vWorld=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:/* glsl */`
        uniform float uTravel,uFlow;
        varying vec2 vCloth;
        varying vec3 vWorld;
        void main(){
          float phase=smoothstep(vCloth.x*.85+.02,vCloth.x*.85+.18,uTravel);
          float edge=1.-smoothstep(.018,.134,min(vCloth.y,1.-vCloth.y));
          vec3 normal=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
          float sheen=pow(abs(dot(normal,normalize(cameraPosition-vWorld))),2.2);
          float ribs=.5+.5*sin(vCloth.y*77.+sin(vCloth.x*112.)*1.7);
          float mesh=(.5+.5*cos(vCloth.x*865.))*(.5+.5*cos(vCloth.y*150.));
          float tips=smoothstep(0.,.046,vCloth.x)*(1.-smoothstep(.95,1.,vCloth.x));
          vec3 dye=mix(vec3(.19,.33,.55),vec3(.83,.91,1.),sheen*.78+edge*.22);
          float delta=vCloth.x-uFlow;
          float sweep=exp(-pow(abs(delta)/(delta<0.?.067:.024),2.));
          float foil=pow(.5+.5*sin(vCloth.x*68.+vCloth.y*2.1),9.)*pow(sheen,1.6);
          float warmth=clamp(phase*(.32+.08*sheen+.66*edge+.31*foil+sweep*(.14+.32*edge)),0.,.96);
          dye=mix(dye,vec3(1.,.62,.24),warmth);
          dye+=vec3(.33,.20,.060)*${settings.warmGlowGain.toFixed(1)}*phase*(.53*edge+.54*foil+sweep*(.42+.59*edge));
          float cloth=.087+.215*sheen+.52*edge+.05*ribs+.034*mesh+.14*foil;
          gl_FragColor=vec4(dye,tips*(phase*.973)*(cloth+sweep*(.071+.19*edge)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh=new T.Mesh(geometry,material);
    mesh.layers.set(1);
    mesh.renderOrder=3;
    const light = new T.PointLight(settings.champagne, 0, 2.05, 2);
    return { mesh, light, flow };
  }

  function makeTreeLights(clock,pixel,traveling,base) {
    const rng=random(46715);
    const centers=[], sizes=[], seeds=[];
    for(let i=0;i<43;i++){
      const f=i/44, a=i*2.39996+mix(-.37,.38,rng());
      centers.push(...polar(base(f)*mix(.78,1.01,rng()),a,.97+f*10.3).toArray());
      sizes.push(mix(1.3,5.7,rng()));
      seeds.push(rng());
    }
    const material=new T.ShaderMaterial({
      uniforms:{uTime:clock,uPixel:pixel,uTravel:traveling},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:/* glsl */`
        uniform float uTime,uPixel,uTravel;
        attribute float aSize,aSeed;
        varying float vLight;
        void main(){
          vec4 view=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*75./max(-view.z,1.),2.,17.)*uPixel;
          float atH=-.61+clamp(position.y/11.65,0.,1.)*4.42*6.2831853;
          float ang=atan(position.z,position.x);
          float dAng=atan(sin(ang-atH),cos(ang-atH))/6.2831853;
          float g=.85*clamp((position.y-1.03)/9.82,0.,1.)+.08;
          vLight=smoothstep(g-.06,g+.14,uTravel)*(.45+.46*pow(.5+.5*sin(uTime*1.45+aSeed*89.),3.));
        }`,
      fragmentShader:/* glsl */`
        varying float vLight;
        void main(){
          vec2 p=abs(gl_PointCoord-.5)*2.; float r=dot(p,p);
          float core=exp(-r*22.);
          float crossLight=exp(-p.x*23.-p.y*3.8)+exp(-p.y*23.-p.x*3.8);
          gl_FragColor=vec4(mix(vec3(.95,.64,.31),vec3(1.,.96,.77),core),vLight*(core*.85+exp(-r*5.)*.27+.24*crossLight)*(1.-smoothstep(.62,1.,r)));
        }`,
    });
    const glow=points(centers,sizes,seeds,material);
    glow.layers.set(1);
    glow.renderOrder=4;
    return glow;
  }

  function makeOrbitDust(clock, pixel, traveling, base, glowPhase, audioBeat) {
    const rng = random(39867);
    const centers = [], sizes = [], seeds = [];
    const count = settings.orbitParticles;
    for (let i = 0; i < count; i++) {
      const t = ((i*269)%count + rng()*.68) / count;
      const angle = -.96 + t * TAU * 2.72 + (i%4 ? rng()*TAU : 0);
      const radius = base(.075 + t * .78) * 1.20 + .65 + (i%4 ? mix(.12,6.2,rng()) : mix(-.12,.22,rng()));
      centers.push(...polar(radius, angle, 1.15 + t * 9.8 + mix(-.12, .12, rng())).toArray());
      const seed = rng();
      seeds.push(seed);
      sizes.push(seed > .945 ? mix(2.1, 3.5, rng()) : mix(.76, 1.48, rng()));
    }
    const material = new T.ShaderMaterial({
      uniforms: { uTime: clock, uPixel: pixel, uTravel: traveling, uBurst: glowPhase, uBeat: audioBeat },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uTravel,uBurst,uBeat;
        attribute float aSize,aSeed;
        varying float vLight,vSeed;
        void main(){
          float turn=uTime*(.065+.105*aSeed)+.53*uBurst;
          float s=sin(turn),c=cos(turn);
          vec3 p=position;
          p.xz=mat2(c,-s,s,c)*p.xz*(1.+.37*uBurst+.055*uBeat);
          p.y+=sin(turn*1.48+aSeed*17.)*.065+uBeat*(aSeed-.5)*.14;
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*(1.+.24*uBeat)*66./max(1.,-view.z),1.1,12.5)*uPixel;
          vSeed=aSeed;
          float atH=-.61+clamp(position.y/11.65,0.,1.)*4.42*6.2831853;
          float ang=atan(position.z,position.x);
          float dAng=atan(sin(ang-atH),cos(ang-atH))/6.2831853;
          float g=.85*clamp((position.y-1.03)/9.82,0.,1.)+.08;
          vLight=(.72+.46*uBurst+.36*uBeat)*smoothstep(g-.06,g+.14,uTravel)
            *(.60+.40*pow(.5+.5*sin(uTime*1.8+aSeed*83.),2.));
        }`,
      fragmentShader: /* glsl */`
        varying float vLight,vSeed;
        void main(){
          vec2 p=abs(gl_PointCoord-.5)*2.;
          float r=dot(p,p), core=exp(-r*13.);
          float gleam=vSeed>.93 ? .29*(exp(-p.x*24.-p.y*4.4)+exp(-p.y*24.-p.x*4.4)) : 0.;
          vec3 tint=vSeed>.87 ? vec3(1.,.72,.38) : mix(vec3(.25,.56,.92),vec3(.63,.84,1.),vSeed);
          float glowGain=vSeed>.87 ? ${settings.warmGlowGain.toFixed(1)} : 1.;
          gl_FragColor=vec4(tint,glowGain*vLight*(core*.89+exp(-r*5.4)*.21+gleam)*(1.-smoothstep(.65,1.,r)));
          #include <colorspace_fragment>
        }`,
    });
    const dust = points(centers, sizes, seeds, material);
    dust.frustumCulled = false;
    dust.layers.set(1);
    dust.renderOrder = 4;
    return dust;
  }

  function makeGalaxyBase(scene, clock, pixel, decor, audioBeat, softLight) {
    const count = 3600;
    const rand = random(91823);
    const settledPos = new Float32Array(count * 3);
    const armillaryPos = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4);
    const tints = new Float32Array(count * 3);
    const c = new T.Color();
    const ringTilts = [
      new T.Euler(.55, .20, .18),
      new T.Euler(-.62, .85, -.24),
      new T.Euler(1.05, -.42, .35),
    ];
    const tmp = V();
    const ringCount = Math.floor(count * .30);
    const armCount = Math.floor(count * .62);
    for (let i = 0; i < count; i++) {
      const seed = rand();
      let sx = 0, sy = .04, sz = 0, armType = 0;
      if (i < ringCount) {
        const a = (i / ringCount) * TAU + mix(-.015, .015, rand());
        const r = mix(7.35, 8.35, rand());
        sx = Math.cos(a) * r;
        sz = Math.sin(a) * r;
        sy = .04 + mix(0, .05, rand());
        c.setHex(i % 3 === 0 ? 0xd8f3ff : 0xf4faff).multiplyScalar(mix(.75, 1.15, rand()));
        armType = 0;
      } else if (i < ringCount + armCount) {
        const arm = i % 2;
        const u = Math.pow(rand(), .78);
        const r = mix(1.15, 7.75, u);
        const spread = mix(-.42, .42, rand()) * (1 - u * .28);
        const theta = arm * Math.PI + r * .72 + spread;
        sx = Math.cos(theta) * r;
        sz = Math.sin(theta) * r;
        sy = .04 + mix(0, .07, 1 - u);
        c.setHex(arm === 0 ? (rand() > .45 ? 0x67ccff : 0x9ae4ff) : (rand() > .45 ? 0xffcb7e : 0xffe6b8))
          .multiplyScalar(mix(.72, 1.24, rand()));
        armType = arm + 1;
      } else {
        const r = mix(.12, 1.35, Math.sqrt(rand()));
        const theta = rand() * TAU;
        sx = Math.cos(theta) * r;
        sz = Math.sin(theta) * r;
        sy = .05 + mix(0, .06, rand());
        c.setHex(0xfff8ec).multiplyScalar(mix(.95, 1.35, rand()));
        armType = 3;
      }
      settledPos[i * 3] = sx; settledPos[i * 3 + 1] = sy; settledPos[i * 3 + 2] = sz;
      tints[i * 3] = c.r; tints[i * 3 + 1] = c.g; tints[i * 3 + 2] = c.b;

      let ringId = -1;
      if (i < count * .12) {
        const r = mix(.15, 1.05, Math.sqrt(rand()));
        const phi = Math.acos(2 * rand() - 1), th = rand() * TAU;
        tmp.set(Math.sin(phi) * Math.cos(th) * r, 4.8 + Math.cos(phi) * r, Math.sin(phi) * Math.sin(th) * r);
      } else {
        ringId = i % 3;
        const r = [4.4, 5.6, 6.8][ringId] + mix(-.22, .22, rand());
        const th = rand() * TAU;
        tmp.set(Math.cos(th) * r, Math.sin(th) * r, mix(-.10, .10, rand())).applyEuler(ringTilts[ringId]);
        tmp.y += 4.8;
      }
      armillaryPos[i * 3] = tmp.x; armillaryPos[i * 3 + 1] = tmp.y; armillaryPos[i * 3 + 2] = tmp.z;
      const szPx = seed > .94 ? mix(2.8, 4.8, rand()) : mix(1.0, 2.5, rand());
      meta[i * 4] = ringId; meta[i * 4 + 1] = seed; meta[i * 4 + 2] = szPx; meta[i * 4 + 3] = armType;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(settledPos, 3));
    geo.setAttribute('aArmillary', new T.BufferAttribute(armillaryPos, 3));
    geo.setAttribute('aMeta', new T.BufferAttribute(meta, 4));
    geo.setAttribute('aTint', new T.BufferAttribute(tints, 3));
    const uCollapse = { value: 0 }, uCorePulse = { value: 0 };
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uReveal:{value:0}, uCollapse, uCorePulse, uDecor: decor, uBeat: audioBeat },
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uReveal,uCollapse,uCorePulse,uDecor,uBeat;
        attribute vec3 aArmillary,aTint;
        attribute vec4 aMeta;
        varying vec3 vTint;
        varying float vAlpha,vSeed;
        void main(){
          float ringId=aMeta.x, seed=aMeta.y, sz=aMeta.z;
          vec3 arm=aArmillary-vec3(0.,4.8,0.);
          float spin=(ringId<0. ? .6 : (mod(ringId,2.)<.5 ? 2.8 : -2.3))*uTime;
          float cs=cos(spin), sn=sin(spin);
          arm.xz=mat2(cs,-sn,sn,cs)*arm.xz;
          arm.y+=4.8;

          float baseTurn=uTime*.095;
          float bc=cos(baseTurn), bs=sin(baseTurn);
          vec3 dst=position;
          dst.xz=mat2(bc,-bs,bs,bc)*dst.xz*(1.+.024*uBeat);
          dst.y+=.02*sin(uTime*1.4+seed*25.);

          float c=smoothstep(seed*.22,.78+seed*.22,uCollapse);
          vec3 p=mix(arm,dst,c);
          float arc=sin(3.1415926*c);
          float sw=arc*(1.1+seed*.9);
          float sc=cos(sw), ss=sin(sw);
          p.xz=mat2(sc,-ss,ss,sc)*p.xz;
          p.y+=arc*.45;

          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          float rad=length(dst.xz);
          float pulseBoost=1.+uCorePulse*(1.-smoothstep(0.,3.2,rad))*1.6;
          gl_PointSize=clamp(sz*pulseBoost*(1.+.16*uBeat)*42./max(1.,-view.z),1.1,16.)*uPixel;
          float twinkle=.62+.38*sin(uTime*(1.4+seed*2.2)+seed*53.);
          float fade=mix(1.,mix(.16,1.,uDecor),smoothstep(.45,1.,uCollapse));
          float mirrorClear=mix(1.,aMeta.w<.5 ? .88 : .56,smoothstep(.82,1.,uCollapse)*(1.-uCorePulse));
          vAlpha=uReveal*twinkle*fade*mirrorClear*mix(.85,1.,uCollapse)*(1.+.35*uCorePulse*(1.-smoothstep(0.,3.,rad)));
          vSeed=seed; vTint=aTint;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vTint;
        varying float vAlpha,vSeed;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=length(p)*2.;
          float a=exp(-d*d*6.8)*.75+exp(-d*d*24.)*.70;
          if(vSeed>.94) a+=.35*(exp(-abs(p.x)*26.-abs(p.y)*4.5)+exp(-abs(p.y)*26.-abs(p.x)*4.5));
          gl_FragColor=vec4(min(vTint,vec3(1.55)),min(.84,a*vAlpha*(1.-smoothstep(.72,1.,d))));
          #include <colorspace_fragment>
        }`,
    });
    const basePts = new T.Points(geo, mat);
    basePts.frustumCulled = false;
    basePts.layers.set(1);
    const coreFlash = glow(softLight, 0xfff2d2, 0, 5.8);
    coreFlash.position.set(0, .22, 0);
    coreFlash.layers.set(1);
    coreFlash.visible = false;
    scene.add(basePts, coreFlash);
    return { points: basePts, uCollapse, uCorePulse, coreFlash };
  }

  function makeOpeningEffects(scene, clock, pixel, softLight, flare) {
    const rand = random(55431);
    const heroGift = new T.Group();
    const boxMat = crystalIce(0x365d88, {
      metalness: .14, roughness: .48, clearcoat: .58, clearcoatRoughness: .08, envMapIntensity: 1.85,
      emissive: 0x102848, emissiveIntensity: .16, transparent: true, opacity: 1,
    });
    const ribMat = crystalIce(0xdcf1ff, {
      metalness: .38, roughness: .16, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 2.1,
      emissive: 0x5ab2e8, emissiveIntensity: .24, transparent: true, opacity: 1,
    });
    const gBody = boxMesh(heroGift, boxMat, 1.24, .96, 1.24, 0, .48, 0, null, .10);
    const bodyEdge = addGlintEdges(gBody, 0xb8ebff, .42);
    boxMesh(heroGift, ribMat, 1.28, .98, .20, 0, .48, 0, null, .03);
    boxMesh(heroGift, ribMat, .20, .98, 1.28, 0, .48, 0, null, .03);
    const lidGroup = new T.Group();
    lidGroup.position.set(0, .96, -.586);
    const lining=new T.MeshBasicMaterial({color:0xffd589,transparent:true,opacity:0,depthWrite:false});
    boxMesh(heroGift,lining,1.10,.016,1.10,0,.985,0,null,.005);
    boxMesh(lidGroup,lining,1.13,.014,1.13,0,-.008,.64,null,.004);
    const gLid = boxMesh(lidGroup, boxMat, 1.34, .26, 1.34, 0, .13, .64, null, .08);
    const lidEdge = addGlintEdges(gLid, 0xd8f5ff, .48);
    boxMesh(lidGroup, ribMat, 1.37, .28, .21, 0, .13, .64, null, .03);
    boxMesh(lidGroup, ribMat, .21, .28, 1.37, 0, .13, .64, null, .03);
    const bowGeo = new T.TorusGeometry(.22, .052, 10, 24);
    for (const [bx, bz, ry, rz] of [[-.20, .58, .35, .58], [.20, .58, -.35, -.58], [-.14, .72, -.45, .42], [.14, .72, .45, -.42]]) {
      const loop = new T.Mesh(bowGeo, ribMat);
      loop.position.set(bx, .34, bz);
      loop.rotation.set(.38, ry, rz);
      lidGroup.add(loop);
    }
    const knot = new T.Mesh(new T.SphereGeometry(.095, 16, 12), ribMat);
    knot.scale.set(1.15, .82, 1.15);
    knot.position.set(0, .33, .64);
    lidGroup.add(knot);
    const tailGeo = new T.BoxGeometry(.12, .025, .42);
    for (const side of [-1, 1]) {
      const tail = new T.Mesh(tailGeo, ribMat);
      tail.position.set(side * .18, .28, .82);
      tail.rotation.set(.22, side * -.36, side * -.12);
      lidGroup.add(tail);
    }
    const giftHalo = glow(softLight, 0x52beff, .85, 4.4);
    giftHalo.position.set(0, 1.12, 0);
    const giftCore = glow(flare, 0xffe5a0, 0, 2.8);
    giftCore.position.set(0, 1.12, 0);
    const giftFlare = glow(softLight, 0xffb553, .55, 1);
    giftFlare.position.set(0, .82, 0);
    giftFlare.scale.set(7.6, .68, 1);
    heroGift.add(lidGroup, giftHalo, giftCore, giftFlare);
    heroGift.traverse(n => n.layers.set(1));
    heroGift.visible = false;
    scene.add(heroGift);

    const uDropRing = { value: 0 };
    const dropRing = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uRing: uDropRing },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uRing; varying vec2 vUv;
        void main(){
          float r=length(vUv); if(r>1.) discard;
          float rad=mix(.08,.92,1.-pow(1.-uRing,2.2));
          float ring=exp(-pow(abs(r-rad)/.055,2.));
          float env=smoothstep(0.,.12,uRing)*(1.-smoothstep(.35,1.,uRing));
          gl_FragColor=vec4(1.,.71,.28,env*ring*(.46+.38*pow(.5+.5*cos(48.*atan(vUv.y,vUv.x)),5.)));
          #include <colorspace_fragment>
        }`,
    }));
    dropRing.rotation.x = -Math.PI / 2;
    dropRing.position.y = .05;
    dropRing.layers.set(1);
    dropRing.visible = false;
    scene.add(dropRing);

    const c=new T.Color(), rp=V();
    // Swept volume with a dense braided core and a wider halo of free grains.
    const bandPos=[],bandMeta=[],bandColor=[],head={value:0},bandFade={value:0};
    for(let i=0;i<12500;i++){
      const u=rand(), t=clamp((u-.085)/.915,0,1), start=smooth(u,0,.085);
      const gold=i%5<2, phi=rand()*TAU, radius=(.075+.48*rand()**2)*(1-.38*t);
      const twist=t*TAU*7+(gold?Math.PI:0);
      ribbonPoint(t,.35*Math.cos(twist),rp);
      const a=sequence.startAngle+t*TAU*sequence.turns;
      const offset=radius*Math.cos(phi)+.14*Math.sin(twist);
      bandPos.push((rp.x+Math.sin(a)*offset)*start,mix(1.04,rp.y,start)+radius*Math.sin(phi),
                   (rp.z+Math.cos(a)*offset)*start);
      bandMeta.push(u,rand(),radius);
      c.setHex(gold?(i%2?0xffb457:0xffde9d):(i%3?0x7aeaff:0xedffff));
      bandColor.push(c.r,c.g,c.b);
    }
    const bg=new T.BufferGeometry();
    for(const [name,data] of [['position',bandPos],['aMeta',bandMeta],['aTint',bandColor]])
      bg.setAttribute(name,new T.Float32BufferAttribute(data,3));
    const band=new T.Points(bg,new T.ShaderMaterial({
      uniforms:{head,bandFade,uPixel:pixel},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`uniform float head,bandFade,uPixel;
        attribute vec3 aMeta,aTint; varying vec3 vTint; varying float vAlpha;
        void main(){
          float age=head-aMeta.x;
          float wake=smoothstep(-.035,.025,age)*(1.-smoothstep(.19,.72,age));
          float k=smoothstep(-.04,.09,age);
          vec3 p=position;
          p.y+=.14*sin(23.*age+32.*aMeta.y)*(1.-k);
          vec4 v=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((1.6+3.5*aMeta.y)*27./max(1.,-v.z),1.3,8.)*uPixel;
          vTint=min(aTint*(1.32-.30*k),vec3(1.36));
          vAlpha=bandFade*wake*(.18+.35*aMeta.y)*(.32+.68*smoothstep(0.,.09,aMeta.x));
        }`,
      fragmentShader:`varying vec3 vTint; varying float vAlpha;
        void main(){
          vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);
          gl_FragColor=vec4(vTint,min(.58,vAlpha*exp(-4.8*r)*(1.-smoothstep(.6,1.,r))));
          #include <colorspace_fragment>
        }`
    }));
    band.renderOrder=3;band.frustumCulled=false;band.layers.set(1);scene.add(band);

    const pCount = 1800;
    const pPos = new Float32Array(pCount * 3);
    const pSeed = new Float32Array(pCount);
    const pSize = new Float32Array(pCount);
    const pTint = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = rand() * TAU;
      pPos[i * 3 + 1] = mix(.95, 4.45, Math.sqrt(rand()));
      pPos[i * 3 + 2] = rand();
      pSeed[i] = rand();
      pSize[i] = mix(2.0, 5.4, rand());
      c.setHex(i%3 ? 0xffb444 : 0xffedbc);
      pTint[i * 3] = c.r; pTint[i * 3 + 1] = c.g; pTint[i * 3 + 2] = c.b;
    }
    const pGeo = new T.BufferGeometry();
    pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSeed', new T.BufferAttribute(pSeed, 1));
    pGeo.setAttribute('aSize', new T.BufferAttribute(pSize, 1));
    pGeo.setAttribute('aTint', new T.BufferAttribute(pTint, 3));
    const uPillar = { value: 0 };
    const pMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uPillar },
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uPillar;
        attribute float aSeed,aSize;
        attribute vec3 aTint;
        varying vec3 vTint;
        varying float vAlpha;
        void main(){
          float h=position.z*smoothstep(0.,.67,uPillar)*(.62+.38*aSeed);
          float r=position.y*.092*(1.-h*.73);
          float a=position.x+uPillar*2.2+h*4.4;
          vec3 p=vec3(cos(a)*r,.98+h*3.8,sin(a)*r);
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*24./max(1.,-view.z),1.5,16.)*uPixel;
          float env=smoothstep(0.,.14,uPillar)*(1.-smoothstep(.58,1.,uPillar));
          vAlpha=env*(1.-smoothstep(.40,.96,h))*(.55+.45*sin(uTime*5.+aSeed*40.))*.15;
          vTint=min(aTint,vec3(1.45));
        }`,
      fragmentShader: `varying vec3 vTint; varying float vAlpha;
        void main(){ float d=dot(gl_PointCoord-.5,gl_PointCoord-.5)*4.;
          gl_FragColor=vec4(vTint,vAlpha*(exp(-d*5.5)*.78+exp(-d*20.)*.65)*(1.-smoothstep(.7,1.,d)));
          #include <colorspace_fragment> }`,
    });
    const pillar = new T.Points(pGeo, pMat);
    pillar.frustumCulled = false;
    pillar.layers.set(1);
    pillar.visible = false;
    scene.add(pillar);

    const sCount = 1200;
    const sPos = new Float32Array(sCount * 3);
    const sVel = new Float32Array(sCount * 3);
    const sSeed = new Float32Array(sCount);
    const sSize = new Float32Array(sCount);
    const sTint = new Float32Array(sCount * 3);
    const palette = [0xe8f9ff, 0x76d8ff, 0x4ca6ff];
    for (let i = 0; i < sCount; i++) {
      const fromTop = i < sCount * .65;
      sPos[i * 3] = 0; sPos[i * 3 + 1] = fromTop ? settings.height + .49 : 6.8; sPos[i * 3 + 2] = 0;
      const phi = Math.acos(2 * rand() - 1);
      const th = rand() * TAU;
      const spd = mix(14, 44, rand());
      sVel[i * 3] = Math.sin(phi) * Math.cos(th) * spd;
      sVel[i * 3 + 1] = Math.cos(phi) * spd * .72;
      sVel[i * 3 + 2] = Math.sin(phi) * Math.sin(th) * spd + (rand() > .35 ? 6.5 : 0);
      sSeed[i] = rand();
      sSize[i] = mix(2.2, 7.5, rand());
      c.setHex(palette[i % 3]).multiplyScalar(mix(1.0, 1.45, rand()));
      sTint[i * 3] = c.r; sTint[i * 3 + 1] = c.g; sTint[i * 3 + 2] = c.b;
    }
    const sGeo = new T.BufferGeometry();
    sGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
    sGeo.setAttribute('aVel', new T.BufferAttribute(sVel, 3));
    sGeo.setAttribute('aSeed', new T.BufferAttribute(sSeed, 1));
    sGeo.setAttribute('aSize', new T.BufferAttribute(sSize, 1));
    sGeo.setAttribute('aTint', new T.BufferAttribute(sTint, 3));
    const uShock = { value: 0 };
    const sMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uPixel: pixel, uShock },
      vertexShader: /* glsl */`
        uniform float uPixel,uShock;
        attribute vec3 aVel,aTint;
        attribute float aSeed,aSize;
        varying vec3 vTint;
        varying float vAlpha;
        void main(){
          float travel=smoothstep(0.,.84,uShock);
          vec3 p=position+aVel*travel;
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*27./max(1.,-view.z),1.,8.)*uPixel;
          vAlpha=.39*smoothstep(0.,.15,uShock)*(1.-smoothstep(.36,1.,uShock))*(.55+.45*aSeed);
          vTint=min(aTint,vec3(1.45));
        }`,
      fragmentShader: `varying vec3 vTint; varying float vAlpha;
        void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.;
          float a=exp(-d*4.5)*.72+exp(-d*18.)*.65;
          gl_FragColor=vec4(vTint,a*vAlpha*(1.-smoothstep(.75,1.,d)));
          #include <colorspace_fragment> }`,
    });
    const shockwave = new T.Points(sGeo, sMat);
    shockwave.frustumCulled = false;
    shockwave.layers.set(1);
    shockwave.visible = false;
    scene.add(shockwave);

    const uRing = { value: 0 };
    const fCount = 3400;
    const fPos = new Float32Array(fCount * 3);
    const fSeed = new Float32Array(fCount);
    const fSize = new Float32Array(fCount);
    const fTint = new Float32Array(fCount * 3);
    const outerCols = [0xffe08a, 0xfff5d6, 0xffc95c];
    const innerCols = [0xfff2cc, 0xd6f3ff, 0xffe39a];
    for (let i = 0; i < fCount; i++) {
      const isInner = i >= Math.floor(fCount * .62);
      const lobes = isInner ? 12 : 18;
      const baseAng = (i % lobes) / lobes * TAU;
      const ang = baseAng + (rand() - .5) * (.18 + rand() * .16);
      fPos[i * 3] = ang;
      fPos[i * 3 + 1] = isInner ? 1 : 0;
      fPos[i * 3 + 2] = Math.pow(rand(), 1.35);
      const sd = rand();
      fSeed[i] = sd;
      fSize[i] = sd > .90 ? mix(4.2, 6.8, rand()) : mix(2.0, 4.4, rand());
      const pal = isInner ? innerCols : outerCols;
      c.setHex(pal[i % pal.length]).multiplyScalar(mix(1.35, 2.05, rand()));
      fTint[i * 3] = c.r; fTint[i * 3 + 1] = c.g; fTint[i * 3 + 2] = c.b;
    }
    const rGeo = new T.BufferGeometry();
    rGeo.setAttribute('position', new T.BufferAttribute(fPos, 3));
    rGeo.setAttribute('aSeed', new T.BufferAttribute(fSeed, 1));
    rGeo.setAttribute('aSize', new T.BufferAttribute(fSize, 1));
    rGeo.setAttribute('aTint', new T.BufferAttribute(fTint, 3));
    const rMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: clock, uPixel: pixel, uRing },
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uRing;
        attribute float aSeed,aSize;
        attribute vec3 aTint;
        varying vec3 vTint;
        varying float vAlpha,vSeed;
        void main(){
          float ang=position.x;
          float inner=position.y;
          float off=position.z;
          float prog=1.-pow(1.-uRing,2.2);
          float swirl=inner>.5 ? -uTime*.35-prog*.9 : uTime*.25+prog*.65;
          float a=ang+swirl;
          float lobes=inner>.5 ? 12. : 18.;
          float rayCluster=.88+.12*sin(ang*lobes);
          float r=inner>.5
            ? (mix(.8,10.6,prog)-off*(.9+prog*2.0))*rayCluster
            : (mix(1.8,16.5,prog)-off*(1.4+prog*3.2))*rayCluster;
          float y=.08+off*.32+sin(a*6.+uTime*2.)*.07;
          vec3 p=vec3(cos(a)*r,y,sin(a)*r);
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*54./max(1.,-view.z),1.6,18.)*uPixel;
          float env=smoothstep(0.,.10,uRing)*(1.-smoothstep(.56,1.,uRing));
          float twinkle=.65+.35*sin(uTime*9.+aSeed*54.);
          vAlpha=env*twinkle*(1.-off*.32)*1.38;
          vTint=min(aTint,vec3(1.45));
          vSeed=aSeed;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vTint;
        varying float vAlpha,vSeed;
        void main(){
          vec2 q=gl_PointCoord-.5;
          float d=dot(q,q)*4.;
          float a=exp(-d*4.2)*.92+exp(-d*18.)*1.15;
          if(vSeed>.90) a+=.48*(exp(-abs(q.x)*26.-abs(q.y)*4.2)+exp(-abs(q.y)*26.-abs(q.x)*4.2));
          gl_FragColor=vec4(vTint,a*vAlpha*(1.-smoothstep(.76,1.,d)));
          #include <colorspace_fragment>
        }`,
    });
    const finaleRing = new T.Points(rGeo, rMat);
    finaleRing.frustumCulled = false;
    finaleRing.layers.set(1);
    finaleRing.visible = false;
    scene.add(finaleRing);

    let finaleT = -1;
    return {
      pillar, shockwave, finaleRing, uPillar, uShock, heroGift, band,
      updateHeroGift(time) {
        heroGift.visible=time<4.65;
        uDropRing.value=smooth(time,.29,1.08);
        dropRing.visible=time>.29&&time<1.08;
        const openP=smooth(time,.33,sequence.giftOpen);
        const arrive=smooth(time,0,.30);
        const bounce=smooth(time,.30,.365)*(1-smooth(time,.365,.46));
        const settle=smooth(time,.26,.33)*(1-smooth(time,.33,.43));
        heroGift.position.set(-.55*(1-arrive),2.45*(1-arrive)+.09*bounce,.32*(1-arrive));
        heroGift.rotation.z=.13*(1-arrive);
        heroGift.rotation.y=mix(-.68,.38,smooth(time,0,.38));
        heroGift.scale.set(1.08+.035*settle,1.08-.06*settle,1.08+.035*settle);
        const fadeOut=1-smooth(time,3.78,4.65);
        
        boxMat.depthWrite=ribMat.depthWrite=fadeOut>.999;
        lidGroup.rotation.x = -openP * 1.45;
        lidGroup.position.y = .96 - .025*openP;
        boxMat.opacity = fadeOut;
        ribMat.opacity = fadeOut;
        bodyEdge.opacity = .55 * fadeOut;
        lidEdge.opacity = .62 * fadeOut;
        const landGlow=.42*arrive+.58*openP;
        lining.opacity=.78*openP*fadeOut*(1-.64*smooth(time,.82,1.47));
        const burst=smooth(time,.34,.61)*(1-smooth(time,.67,1.17));
        giftHalo.material.opacity = (.28 * landGlow + burst * .18) * fadeOut;
        giftHalo.scale.setScalar(2.25 + burst * .65);
        giftCore.material.opacity = burst * .68;
        giftCore.scale.setScalar(1.45 + burst * 1.05);
        giftFlare.material.opacity = (.38 * landGlow + burst * .58) * fadeOut;
        giftFlare.scale.set(6.2 + burst * 6.5, .42 + burst * .55, 1);
      },
      updateBand(time,progress) {
        head.value=progress;
        bandFade.value=smooth(time,2.90,3.07)*(1-smooth(time,4.62,5.08));
        band.visible=bandFade.value>.0001;
      },
      triggerFinale() {
        finaleT = 0;
        finaleRing.visible = true;
        shockwave.visible = true;
      },
      updateFinale(dt) {
        if (finaleT < 0) return;
        finaleT += dt / 2.8;
        if (finaleT >= 1) {
          finaleT = -1;
          uRing.value = 0;
          finaleRing.visible = false;
          shockwave.visible = false;
          uShock.value = 0;
          return;
        }
        uRing.value = finaleT;
        uShock.value = clamp(finaleT * 1.15, 0, 1);
        shockwave.visible = finaleT < .92;
      },
      resetFinale() {
        finaleT = -1;
        uRing.value = 0;
        finaleRing.visible = false;
      },
    };
  }

  function makeSkyFireworks(scene, clock, pixel, decor, mobile) {
    const shells = mobile ? 2 : 4;
    const perShell = mobile ? 260 : 420;
    const raysPerShell = mobile ? 64 : 96;
    const total = shells * perShell;
    const rand = random(77401);
    const pos = new Float32Array(total * 3);
    const shellAttr = new Float32Array(total);
    const seedAttr = new Float32Array(total);
    const sizeAttr = new Float32Array(total);
    const metaAttr = new Float32Array(total * 2);

    const rayPos = new Float32Array(shells * raysPerShell * 2 * 3);
    const rayShell = new Float32Array(shells * raysPerShell * 2);
    const rayEnd = new Float32Array(shells * raysPerShell * 2);
    const rayLen = new Float32Array(shells * raysPerShell * 2);

    for (let s = 0; s < shells; s++) {
      for (let i = 0; i < perShell; i++) {
        const idx = s * perShell + i;
        const isTrail = i < 16;
        const isCore = i >= 16 && i < 40;
        const phi = Math.acos(2 * rand() - 1);
        const th = rand() * TAU;
        pos[idx * 3] = Math.sin(phi) * Math.cos(th);
        pos[idx * 3 + 1] = Math.cos(phi);
        pos[idx * 3 + 2] = Math.sin(phi) * Math.sin(th);
        shellAttr[idx] = s;
        seedAttr[idx] = rand();
        sizeAttr[idx] = isTrail ? mix(2.6, 4.5, rand()) : isCore ? mix(6.5, 11.5, rand()) : mix(2.4, 5.8, rand());
        metaAttr[idx * 2] = isTrail ? i / 16 : isCore ? mix(.08, .28, rand()) : mix(.52, 1.24, rand());
        metaAttr[idx * 2 + 1] = isTrail ? 1 : isCore ? 2 : 0;
      }
      for (let r = 0; r < raysPerShell; r++) {
        const phi = Math.acos(2 * rand() - 1);
        const th = rand() * TAU;
        const dx = Math.sin(phi) * Math.cos(th);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(th);
        const len = mix(.62, 1.22, rand());
        for (let e = 0; e < 2; e++) {
          const v = (s * raysPerShell + r) * 2 + e;
          rayPos[v * 3] = dx;
          rayPos[v * 3 + 1] = dy;
          rayPos[v * 3 + 2] = dz;
          rayShell[v] = s;
          rayEnd[v] = e;
          rayLen[v] = len;
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aShell', new T.BufferAttribute(shellAttr, 1));
    geo.setAttribute('aSeed', new T.BufferAttribute(seedAttr, 1));
    geo.setAttribute('aSize', new T.BufferAttribute(sizeAttr, 1));
    geo.setAttribute('aMeta', new T.BufferAttribute(metaAttr, 2));
    const palettes = [0xffe082, 0xffcc4d, 0xfff0b8, 0xffb833, 0xffe8a3];
    const centers = Array.from({ length: 5 }, () => new T.Vector3(0, 22, -42));
    const colors = Array.from({ length: 5 }, (_, i) => new T.Color(palettes[i]).multiplyScalar(1.85));
    const phases = [0, 0, 0, 0, 0];
    let volley=0;
    const sizes=[1,.75,.67,.9,1];
    const uEnable = { value: 0 }, uTitleBox={value:new T.Vector4(-3,-3,0,0)}, uTitleFade={value:0};
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: {
        uTime: clock, uPixel: pixel, uDecor: decor, uEnable, uTitleBox, uTitleFade,
        uSizes:{value:sizes},uCenters: { value: centers }, uColors: { value: colors }, uPhases: { value: phases },
      },
      vertexShader: /* glsl */`
        uniform float uTime,uPixel,uDecor,uEnable;
        uniform vec4 uTitleBox;
        uniform float uTitleFade;
        uniform vec3 uCenters[5],uColors[5];
        uniform float uPhases[5],uSizes[5];
        attribute float aShell,aSeed,aSize;
        attribute vec2 aMeta;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          int s=int(aShell+.5);
          vec3 center=uCenters[0];
          vec3 col=uColors[0];
          float phase=uPhases[0];
          for(int i=1;i<5;i++){
            if(s==i){ center=uCenters[i]; col=uColors[i]; phase=uPhases[i]; }
          }
          vec3 p=center;
          float alpha=0.;
          float maxPt=16.0;
          if(aMeta.y>.5 && aMeta.y<1.5){
            if(phase>=0. && phase<.18){
              float u=phase/.18;
              p.y-=mix(13.,0.,u)+aMeta.x*1.8;
              alpha=sin(3.1415926*u)*(1.-aMeta.x*.65)*1.2;
            }
          } else if(aMeta.y>=1.5){
            if(phase>=.16 && phase<.44){
              float u=(phase-.16)/.28;
              p+=position*(u*2.4*aMeta.x);
              alpha=sin(3.1415926*u)*1.45;
              col=mix(col,vec3(1.,.98,.9),.55);
              maxPt=28.0;
            }
          } else if(phase>=.18){
            float t=(phase-.18)/.82;
            float spread=1.-exp(-t*4.2);
            p+=position*(spread*10.7*uSizes[s]*aMeta.x);
            p.y-=4.2*t*t;
            float sparkle=.58+.42*sin(uTime*15.+aSeed*92.);
            alpha=smoothstep(0.,.07,t)*(1.-smoothstep(.44,1.,t))*sparkle*1.25;
          }
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*70./max(1.,-view.z),1.4,min(12.,maxPt))*uPixel;
          vColor=col*(aSeed>.82 ? 1.25 : 1.0);
          vec2 gap=abs(gl_Position.xy/max(.01,gl_Position.w)-uTitleBox.xy)-uTitleBox.zw;
          float quiet=1.-smoothstep(.0,.16,length(max(gap,vec2(0.))));
          vAlpha=alpha*uEnable*smoothstep(.38,.92,uDecor)*(1.-.85*quiet*uTitleFade);
        }`,
      fragmentShader: `varying vec3 vColor; varying float vAlpha;
        void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.;
          float a=exp(-d*5.2)*.92+exp(-d*22.)*.85;
          gl_FragColor=vec4(min(vColor,vec3(1.40)),min(.60,a*vAlpha*(1.-smoothstep(.74,1.,d))));
          #include <colorspace_fragment> }`,
    });
    const fw = new T.Points(geo, mat);
    fw.frustumCulled = false;
    fw.layers.set(2);
    scene.add(fw);

    const rGeo = new T.BufferGeometry();
    rGeo.setAttribute('position', new T.BufferAttribute(rayPos, 3));
    rGeo.setAttribute('aShell', new T.BufferAttribute(rayShell, 1));
    rGeo.setAttribute('aEnd', new T.BufferAttribute(rayEnd, 1));
    rGeo.setAttribute('aLen', new T.BufferAttribute(rayLen, 1));
    const rMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: {
        uDecor: decor, uEnable, uTitleBox, uTitleFade,
        uSizes:{value:sizes},uCenters: { value: centers }, uColors: { value: colors }, uPhases: { value: phases },
      },
      vertexShader: /* glsl */`
        uniform float uDecor,uEnable;
        uniform vec4 uTitleBox;
        uniform float uTitleFade;
        uniform vec3 uCenters[5],uColors[5];
        uniform float uPhases[5],uSizes[5];
        attribute float aShell,aEnd,aLen;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          int s=int(aShell+.5);
          vec3 center=uCenters[0];
          vec3 col=uColors[0];
          float phase=uPhases[0];
          for(int i=1;i<5;i++){
            if(s==i){ center=uCenters[i]; col=uColors[i]; phase=uPhases[i]; }
          }
          vec3 p=center;
          float alpha=0.;
          if(phase>=.18){
            float tHead=clamp((phase-.18)/.82,0.,1.);
            float tTail=max(0.,tHead-mix(.105,.035,tHead));
            float t=mix(tTail,tHead,aEnd);
            float spread=1.-exp(-t*4.2);
            p+=position*(spread*10.7*uSizes[s]*aLen);
            p.y-=4.2*t*t;
            float fade=smoothstep(0.,.06,tHead)*(1.-smoothstep(.42,.92,tHead));
            alpha=fade*mix(.02,.84,aEnd);
          }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          vColor=mix(col,vec3(1.,.98,.88),aEnd*.5);
          vec2 gap=abs(gl_Position.xy/max(.01,gl_Position.w)-uTitleBox.xy)-uTitleBox.zw;
          float quiet=1.-smoothstep(.0,.16,length(max(gap,vec2(0.))));
          vAlpha=alpha*uEnable*smoothstep(.38,.92,uDecor)*(1.-.85*quiet*uTitleFade);
        }`,
      fragmentShader: `varying vec3 vColor; varying float vAlpha;
        void main(){
          gl_FragColor=vec4(min(vColor,vec3(1.5)),min(.70,vAlpha));
          #include <colorspace_fragment>
        }`,
    });
    const fwLines = new T.LineSegments(rGeo, rMat);
    fwLines.frustumCulled = false;
    fwLines.layers.set(2);
    scene.add(fwLines);
    const periods = [4.6, 5.2, 5.8, 6.3, 6.9];
    const state = [
      { timer: .2, az: 2.4, col: 0 },
      { timer: 1.4, az: 3.5, col: 1 },
      { timer: 2.7, az: 1.8, col: 2 },
      { timer: 3.9, az: 4.1, col: 3 },
      { timer: 5.1, az: 2.9, col: 4 },
    ];
    function placeShell(s) {
      const st = state[s];
      sizes[s]=.56+.49*rand();
      st.az += 1.25 + (s * .45);
      st.col = (st.col + 2) % palettes.length;
      const r = 30 + ((s * 5 + st.col * 3) % 14);
      const y = 13.5 + ((s * 3.5 + st.col * 2) % 10);
      centers[s].set(Math.sin(st.az) * r, y, Math.cos(st.az) * r);
      colors[s].setHex(palettes[st.col]).multiplyScalar(1.85);
    }
    for (let s = 0; s < shells; s++) placeShell(s);
    return {
      points: fw, titleBox:uTitleBox.value, titleFade:uTitleFade,
      update(dt, enableTarget) {
        uEnable.value = T.MathUtils.damp(uEnable.value, enableTarget, 3.2, dt);
        for (let s = 0; s < shells; s++) {
          const st = state[s];
          st.timer += dt;
          if (st.timer >= periods[s]) {
            st.timer %= periods[s];
            placeShell(s);
          }
          phases[s] = st.timer / periods[s];
        }
      },
      salvo(camYaw = 0) {
        const backAz = camYaw + Math.PI;
        // Independent launch delays in seconds, with a different composition for each cue.
        const layouts=[
          [[-.52,22,11.2,0xffbf64,0,1.04],[.39,27,16.6,0xffe3ad,.31,.78],
           [-.29,30,19.3,0xffd58a,.88,.53],[.84,24,9.6,0xffa55d,1.28,.69]],
          [[.73,23,12.4,0xffd889,0,.88],[-.37,26,17.2,0xffaf63,.46,.67],
           [-.81,22,8.9,0xffe7b0,.74,.83],[.26,31,18.6,0xffbd72,1.18,.55]],
          [[-.69,25,15.2,0xffdc96,.27,.79],[.54,23,10.6,0xffb767,0,1.08],
           [.27,28,18.8,0xffe9c1,.66,.58],[-.37,24,12.8,0xffbc71,1.03,.64]]
        ];
        const specs=layouts[volley++ % layouts.length].map(([a,r,y,col,delay,size],k)=>{
          sizes[k]=size;
          return {az:backAz+a*(mobile?.72:1),r,y,col,t:.18-delay/periods[k]};
        });
        uEnable.value = 1;
        for (let s = 0; s < shells; s++) {
          const sp = specs[s], st = state[s];
          st.az = sp.az;
          st.timer = periods[s] * sp.t;
          centers[s].set(Math.sin(sp.az) * sp.r, sp.y, Math.cos(sp.az) * sp.r);
          colors[s].setHex(sp.col).multiplyScalar(1.20);
          phases[s] = sp.t;
        }
      },
      reset() {
        volley=0;
        uEnable.value = 0;
        const initTimers = [.2, 1.4, 2.7, 3.9, 5.1];
        for (let s = 0; s < shells; s++) {
          state[s].timer = initTimers[s];
          phases[s] = state[s].timer / periods[s];
        }
      },
    };
  }

  function makeLakeDetail(scene, softLight) {
    const rand = random(30711);
    const rocks = new T.InstancedMesh(spindle, crystalIce(0xffffff, {
      roughness: .21, emissive: 0x142b50, emissiveIntensity: .17, envMapIntensity: 1.44,
    }), 109);
    const color = new T.Color();
    const largeClusters = [polar(6.2, .82, .03), polar(5.94, -1.29, .035), polar(6.21, 2.6, .03), polar(6.0, -2.8, .03)];
    for (let i = 0; i < rocks.count; i++) {
      const cluster = largeClusters[i % largeClusters.length];
      pose.position.copy(i < 19 ? cluster.clone().add(polar(rand() * .59, rand() * TAU, .05)) : polar(mix(4.76, 13.2, rand()), rand() * TAU, .015));
      const scale = i < 19 ? mix(.074, .22, rand()) : mix(.025, .095, rand());
      const height = i < 19 ? mix(.17, .68, rand()) : mix(.06, .19, rand());
      pose.position.y += height * .52;
      pose.rotation.set(mix(-.52, .52, rand()), rand() * TAU, mix(-.54, .54, rand()));
      pose.scale.set(scale, height, scale * .83);
      pose.updateMatrix();
      rocks.setMatrixAt(i, pose.matrix);
      rocks.setColorAt(i, color.setHex(iceTints[2 + i % 5]));
    }
    scene.add(rocks);
    const floaters = [];
    for (let i = 0; i < 9; i++) {
      const crystal = new T.Mesh(spindle, crystalIce(i % 2 ? 0xaddef9 : 0x65b4e6, {
        emissive: 0x254970, emissiveIntensity: .36, envMapIntensity: 1.24,
        transparent: true, opacity: .77, depthWrite: false,
      }));
      const s = mix(.060, .135, rand());
      crystal.scale.set(s, s * mix(1.69, 2.31, rand()), s);
      const p = polar(mix(4.65, 7.26, rand()), .8 + i * 2.399 + rand() * .6, mix(1.2, 6.6, rand()));
      crystal.position.copy(p);
      if (i % 3 === 0) crystal.add(glow(softLight, settings.ice, .33, 3.8));
      scene.add(crystal);
      floaters.push({ crystal, p, phase: rand() * TAU, rate: mix(.19, .42, rand()) });
    }
    return { floaters, rocks };
  }

  function makeGroundDecor(scene) {
    const decor = new T.Group();
    decor.name = 'Gift-side spruce and bells';
    const positions = [[-4.47, 5.64, -.31], [4.36, 5.55, .52], [-4.56, -4.39, 2.7]];
    const randomDetail = random(82211);
    const needle = new T.CylinderGeometry(.11, 1, 1, 5);
    const needleMaterial = crystalIce(0xffffff, { metalness: .08, roughness: .49, envMapIntensity: .72 });
    const berryGeometry = new T.IcosahedronGeometry(1, 1);
    const berryMaterial = crystalIce(0x923e52, {
      emissive: 0x562033, emissiveIntensity: .18, metalness: .02, roughness: .40,
    });
    const brass = crystalIce(0xefc68a, {
      emissive: 0xad6b28, emissiveIntensity: .12, metalness: .51, roughness: .27, envMapIntensity: 1.15,
    });
    const bellGeometry = new T.LatheGeometry([
      [.151, 0], [.151, .018], [.132, .024], [.108, .067], [.087, .146], [.054, .205], [.019, .224], [0, .225],
    ].map(([radius, height]) => new T.Vector2(radius, height)), 20);
    const lipGeometry = new T.TorusGeometry(.145, .009, 6, 20);
    const crownGeometry = new T.TorusGeometry(.025, .008, 6, 12);
    const shadowGeometry = new T.PlaneGeometry(1.86, .96);
    const shadowMaterial = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v; void main(){
        float a=(1.-smoothstep(.13,1.,length((v-.5)*2.)))*.35;
        gl_FragColor=vec4(.001,.005,.012,a);
      }`,
    });
    const tint = new T.Color();
    for (const [zone, [x, z, heading]] of positions.entries()) {
      const arrangement = new T.Group();
      arrangement.position.set(x, 0, z);
      arrangement.rotation.y = heading;
      decor.add(arrangement);

      const shadow = new T.Mesh(shadowGeometry, shadowMaterial);
      shadow.position.y = -.048;
      shadow.rotation.x = -Math.PI / 2;
      shadow.layers.set(1);
      arrangement.add(shadow);

      const sprigs = new T.InstancedMesh(needle, needleMaterial, 39);
      let index = 0;
      for (const a of [-1.25, -.41, 1.48]) {
        const stem = V(0, -.005, 0);
        const tip = polar(mix(.64, .91, randomDetail()), a, .106);
        placeBranch(sprigs, index++, stem, tip, .020, .020, tint.setHex(0x435f65), 0);
        for (let step = 0; step < 6; step++) {
          const start = stem.clone().lerp(tip, .20 + step * .128);
          for (const sign of [-1, 1]) {
            const length = mix(.23, .095, step / 5) * mix(.86, 1.15, randomDetail());
            const end = start.clone().add(polar(length, a + sign * .93, mix(-.018, .064, randomDetail())));
            const tone = step % 3 === 1 ? 0x86aead : sign < 0 ? 0x31596b : 0x527e83;
            placeBranch(sprigs, index++, start, end, .020, .013, tint.setHex(tone), .1 * sign);
          }
        }
      }
      arrangement.add(sprigs);

      const berries = new T.InstancedMesh(berryGeometry, berryMaterial, 5);
      for (let i = 0; i < berries.count; i++) {
        pose.position.copy(polar(mix(.13, .30, randomDetail()), i * 2.4, .045 + randomDetail() * .049));
        pose.rotation.set(0, 0, 0);
        pose.scale.setScalar(mix(.044, .065, randomDetail()));
        pose.updateMatrix();
        berries.setMatrixAt(i, pose.matrix);
      }
      arrangement.add(berries);

      const bells = zone === 2 ? [[.27, .13, .93]] : [[.29, .14, 1.1], [.50, -.075, .84]];
      for (const [bx, bz, size] of bells) {
        const bell = new T.Group();
        bell.position.set(bx, -.031, bz);
        bell.rotation.set(-.14, -.24, -.16);
        bell.scale.setScalar(size);
        const lip = new T.Mesh(lipGeometry, brass);
        lip.rotation.x = Math.PI / 2;
        const crown = new T.Mesh(crownGeometry, brass);
        crown.position.y = .245;
        bell.add(new T.Mesh(bellGeometry, brass), lip, crown);
        arrangement.add(bell);
      }
    }
    scene.add(decor);
    return decor;
  }

  function boxMesh(group, material, w, h, d, x, y, z, targets, radius = 0) {
    let geometry;
    if (radius > 0) {
      const bevel = Math.min(w * .22, h * .22, d * .22, radius);
      const x = w / 2 - bevel, y = h / 2 - bevel;
      const shape = new T.Shape();
      shape.moveTo(-x, -y);
      shape.lineTo(x, -y);
      shape.lineTo(x, y);
      shape.lineTo(-x, y);
      shape.closePath();
      geometry = new T.ExtrudeGeometry(shape, {
        depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1,
      });
      geometry.translate(0, 0, -d / 2 + bevel);
    } else geometry = new T.BoxGeometry(w, h, d);
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    targets?.push(mesh);
    return mesh;
  }

  function ribbon(curve, width, material) {
    const vertices = [], indices = [], texels = [];
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const angle = .55 * Math.sin(t * TAU);
      const side = V(0, 0, 1).applyAxisAngle(tangent, angle).multiplyScalar(width * (.38 + .62 * Math.sin(t * Math.PI)));
      const offset = tangent.clone().cross(side).normalize().multiplyScalar(.0115);
      const section = [[-1,-1],[1,-1],[1,1],[-1,1]];
      section.forEach(([x,y]) => {
        vertices.push(...p.clone().addScaledVector(side,x).addScaledVector(offset,y).toArray());
        texels.push(t,(x+1)/2);
      });
      if (i) {
        const k = i * 4;
        for(let edge=0;edge<4;edge++) {
          const next=(edge+1)%4;
          indices.push(k-4+edge,k+edge,k-4+next,k-4+next,k+edge,k+next);
        }
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(texels, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return new T.Mesh(geometry, material);
  }

  function flakeShape(material, radius = .57) {
    const shape = new T.Group();
    const add = (a, b, width) => {
      const prism = new T.Mesh(facet, material);
      prism.position.copy(a).lerp(b, .5);
      prism.quaternion.setFromUnitVectors(unitY, b.clone().sub(a).normalize());
      prism.scale.set(width, a.distanceTo(b), width * .69);
      shape.add(prism);
    };
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      const dir = V(Math.cos(a), Math.sin(a), 0);
      add(V(), dir.clone().multiplyScalar(radius), .060);
      for (const sign of [-1, 1]) {
        const branch = V(Math.cos(a + sign * .54), Math.sin(a + sign * .54), .09);
        add(dir.clone().multiplyScalar(radius * .47), dir.clone().multiplyScalar(radius * .47).addScaledVector(branch, radius * .37), .040);
      }
    }
    const center = new T.Mesh(spindle, material);
    center.scale.set(.117, .117, .095);
    shape.add(center);
    return shape;
  }

  function flakeGeometry(material, radius) {
    const geometry = new T.BufferGeometry();
    const prototype = flakeShape(material, radius);
    const vertices = [];
    const vertex = V();
    for (const crystal of prototype.children) {
      crystal.updateMatrix();
      const source = crystal.geometry;
      const position = source.getAttribute('position');
      const indices = source.getIndex();
      const count = indices ? indices.count : position.count;
      for (let i = 0; i < count; i++) {
        vertex.fromBufferAttribute(position, indices ? indices.getX(i) : i).applyMatrix4(crystal.matrix);
        vertices.push(vertex.x, vertex.y, vertex.z);
      }
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  function makeFallingFlakes(scene, softLight, mobile) {
    const material = crystalIce(0xb6e5f6, {
      metalness: .06, roughness: .20, clearcoat: 1, clearcoatRoughness: .08,
      envMapIntensity: 1.54, emissive: 0x245e7e, emissiveIntensity: .24,
      transparent: true, opacity: .77, depthWrite: false,
    });
    const geometry = flakeGeometry(material, .71);
    const rand = random(82452);
    const seeds = Array.from({ length: mobile ? 36 : 52 }, (_, i) => {
      const spot = i < 10
        ? V((i % 2 ? 1 : -1) * mix(4.3, 8.7, rand()), 0, mix(4.2, 14.7, rand()))
        : polar(mix(5.1, 25.0, rand()), i * 2.39996 + rand() * .66, 0);
      const start = rand() * 15, slow = mix(.24, .57, rand());
      const size = i < 6 ? mix(.46, .72, rand()) : mix(.14, i < 10 || i % 8 === 0 ? .47 : .32, rand());
      return { spot, start, slow, size, phase: rand() * TAU };
    });
    const fade = new T.InstancedBufferAttribute(new Float32Array(seeds.length), 1).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('flakeFade', fade);
    material.onBeforeCompile = shader => {
      shader.vertexShader = `attribute float flakeFade; varying float vFlakeFade; varying vec2 vFlakeNdc;\n${shader.vertexShader}`
        .replace('#include <project_vertex>', `#include <project_vertex>
          vFlakeFade=flakeFade;
          vFlakeNdc=gl_Position.xy/max(.001,gl_Position.w);`);
      shader.fragmentShader = `varying float vFlakeFade; varying vec2 vFlakeNdc;\n${quietSignature}\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>
          float side=mix(.56,1.,smoothstep(.17,.53,abs(vFlakeNdc.x-.13)));
          float clearCode=mix(.39,1.,smoothstep(-.92,-.44,vFlakeNdc.x));
          float clearStar=1.-(1.-smoothstep(.16,.31,abs(vFlakeNdc.x-.15)))*smoothstep(.52,.84,vFlakeNdc.y)*.56;
          diffuseColor.a*=vFlakeFade*side*clearCode*clearStar*signatureMask(vFlakeNdc);`);
    };
    const mesh = new T.InstancedMesh(geometry, material, seeds.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.layers.set(1);
    scene.add(mesh);
    const bokeh = Array.from({ length: 4 }, () => {
      const sprite = glow(softLight, 0x91c3e2, 0, .72);
      sprite.layers.set(1);
      scene.add(sprite);
      return sprite;
    });
    const view = V(), ndc = V();
    return function tickFlakes(time, camera, disturbance) {
      let focused = 0;
      for (const [i, seed] of seeds.entries()) {
        const y = ((seed.start - time * seed.slow) % 15 + 15) % 15;
        const sway = time * .42 + seed.phase;
        pose.position.set(seed.spot.x + Math.sin(sway) * .55, y, seed.spot.z + Math.cos(sway * .78) * .57);
        const dx = pose.position.x - disturbance.x, dy = pose.position.y - disturbance.y, dz = pose.position.z - disturbance.z;
        const lift = Math.exp(-(dx * dx + dy * dy + dz * dz) * .65) * disturbance.w * .36;
        pose.position.addScaledVector(view.set(dx, dy, dz), lift);
        pose.rotation.set(Math.sin(sway) * .73 + time * .25, sway * .39, Math.sin(sway * .8) * .50 + seed.phase);
        pose.scale.setScalar(seed.size);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        const d = -view.copy(pose.position).applyMatrix4(camera.matrixWorldInverse).z;
        const lifecycle = smooth(y, .18, 1.35) * (1 - smooth(y, 13.1, 15));
        const blur = 1 - smooth(d, 3.6, 5.8);
        fade.setX(i, lifecycle * smooth(d, 1.3, 3.1) * (1 - smooth(d, 27, 41)) * (1 - blur * .87));
        if (blur > .07 && d > 1.3 && focused < bokeh.length) {
          ndc.copy(pose.position).project(camera);
          if (Math.abs(ndc.x) > 1.05 || Math.abs(ndc.y) > 1.05 || (Math.abs(ndc.x) < .47 && ndc.y < -.67)) continue;
          const sprite = bokeh[focused++];
          sprite.position.copy(pose.position);
          sprite.scale.set(seed.size * 3.3, seed.size * 3.3, 1);
          sprite.material.opacity = blur * lifecycle * smooth(d, 1.3, 2.8) * .27;
          sprite.visible = true;
        }
      }
      for (let i = focused; i < bokeh.length; i++) bokeh[i].visible = false;
      fade.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    };
  }

  function makeSurprise(name) {
    const material = crystalIce(0xc1f0ff, { roughness: .16, emissive: 0x50a7dc, emissiveIntensity: .39 });
    const darkIce = crystalIce(0x72d7ef, { roughness: .23, emissive: 0x468fad, emissiveIntensity: .28 });
    const display = new T.Group();
    const pieces = [];
    const rand = random(27133);
    if (name === 'snowflake') display.add(flakeShape(material, .68));
    if (name === 'crystals') {
      for (let i = 0; i < 9; i++) {
        const shard = new T.Mesh(spindle, i % 3 ? material : darkIce);
        shard.scale.set(.10 + rand() * .075, .16 + rand() * .29, .10 + rand() * .069);
        const position = polar(.22 + rand() * .48, i * 2.399, mix(-.25, .4, rand()));
        display.add(shard);
        pieces.push({ mesh: shard, position });
      }
    }
    if (name === 'star') {
      material.vertexColors = true;
      display.add(starGem(.59, .275, 5, .17, material));
      for (let i = 0; i < 3; i++) {
        const satellite = starGem(.16, .067, 5, .07, material);
        display.add(satellite);
        pieces.push({ mesh: satellite, position: polar(.85, i * TAU / 3, (i - 1) * .27) });
      }
    }
    if (name === 'firework') {
      for (let i = 0; i < 12; i++) {
        const spark = new T.Mesh(spindle, material);
        spark.scale.set(.045, .12, .045);
        display.add(spark);
        pieces.push({ mesh: spark, position: polar(.38 + rand() * .32, i * 2.399, mix(-.50, .55, rand())) });
      }
    }
    if (name === 'heart') {
      const heart = new T.Shape();
      heart.moveTo(0, -.57);
      heart.bezierCurveTo(-.27, -.34, -.65, -.05, -.60, .27);
      heart.bezierCurveTo(-.53, .67, -.15, .62, 0, .30);
      heart.bezierCurveTo(.15, .62, .53, .67, .60, .27);
      heart.bezierCurveTo(.65, -.05, .27, -.34, 0, -.57);
      const gem = new T.Mesh(new T.ExtrudeGeometry(heart, {
        depth: .14, curveSegments: 8, bevelSize: .099, bevelThickness: .093, bevelSegments: 1,
      }), material);
      gem.position.z = -.07;
      addGlintEdges(gem, 0x98d8ff, .40);
      display.add(gem);
    }
    if (name === 'tree') {
      for (let tier = 0; tier < 5; tier++) {
        const size = .60 - tier * .092;
        const band = new T.Mesh(new T.ConeGeometry(size, .5, 7, 1), tier % 2 ? material : darkIce);
        band.position.y = -.34 + tier * .19;
        band.rotation.y = tier * .25;
        display.add(band);
      }
      const top = starGem(.19, .085, 5, .077, crystalIce(0xe1faff, {
        emissive: 0x61b8ed, emissiveIntensity: .8, vertexColors: true,
      }));
      top.position.y = .84;
      display.add(top);
    }
    if (name === 'aurora') {
      for (let strip = 0; strip < 3; strip++) {
        const vertices = [], colors = [], indices = [];
        for (let i = 0; i <= 64; i++) {
          const a = i * TAU / 64;
          const low = -.31 + strip * .265 + Math.sin(a * 3 + strip) * .11;
          const radius = .68 - strip * .071 + Math.cos(a * 3) * .058;
          const p = polar(radius, a, low);
          const high = p.clone().multiplyScalar(1.11);
          high.y += .12 + .19 * (.5 + .5 * Math.sin(a * 5));
          vertices.push(...p.toArray(), ...high.toArray());
          const color = new T.Color(settings.teal).lerp(new T.Color(settings.violet), .5 + .5 * Math.sin(a + strip));
          colors.push(color.r, color.g, color.b, color.r * .22, color.g * .37, color.b * .49);
          if (i) indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        const veil = new T.Mesh(geo, new T.MeshBasicMaterial({
          vertexColors: true, opacity: .62, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
        }));
        display.add(veil);
        pieces.push({ mesh: veil, position: V() });
      }
    }
    if (name === 'butterfly') {
      const wing = new T.Shape();
      wing.moveTo(.04, -.17);
      wing.bezierCurveTo(.34, -.63, .84, -.40, .56, -.10);
      wing.bezierCurveTo(1.05, .14, .89, .64, .62, .60);
      wing.bezierCurveTo(.38, .58, .16, .27, .04, .03);
      wing.closePath();
      const geometry = new T.ExtrudeGeometry(wing, {
        depth: .025, curveSegments: 6, bevelSegments: 1, bevelThickness: .033, bevelSize: .038,
      });
      for (const sign of [-1, 1]) {
        const panel = new T.Mesh(geometry, sign < 0 ? material : darkIce);
        panel.scale.x = sign;
        addGlintEdges(panel, 0x9cd5ff, .30);
        display.add(panel);
        pieces.push({ mesh: panel, position: V() });
      }
      const body = new T.Mesh(spindle, material);
      body.scale.set(.068, .36, .07);
      display.add(body);
    }
    return { display, pieces };
  }

  function sparkMaterial(pixel) {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uPixel: pixel },
      vertexShader: /* glsl */`
        uniform float uPixel;
        attribute float aLife,aSize,aSeed;
        varying float vLife,vSeed;
        void main() {
          vec4 view=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(aSize*38./max(-view.z,1.),.8,18.)*uPixel;
          vLife=aLife; vSeed=aSeed;
        }`,
      fragmentShader: /* glsl */`
        varying float vLife,vSeed;
        void main() {
          vec2 p=gl_PointCoord-.5;
          float d=dot(p,p)*4.;
          float a=(exp(-d*6.)+exp(-d*24.)*.75)*(1.-smoothstep(.75,1.,d));
          vec3 tint=mix(vec3(.20,.59,.98),vec3(.79,1.,1.),min(vSeed,1.));
          if (vSeed>1.) tint=mix(vec3(.89,.51,.18),vec3(1.,.95,.79),fract(vSeed));
          gl_FragColor=vec4(tint,a*vLife);
          #include <colorspace_fragment>
        }`,
    });
  }

  function sparkPool(scene, pixel) {
    const capacity = 750;
    const live = [];
    const xyz = new Float32Array(capacity * 3), sizes = new Float32Array(capacity);
    const life = new Float32Array(capacity), seeds = new Float32Array(capacity);
    const geometry = new T.BufferGeometry();
    for (const [name, data, stride] of [['position', xyz, 3], ['aSize', sizes, 1], ['aLife', life, 1], ['aSeed', seeds, 1]]) {
      geometry.setAttribute(name, new T.BufferAttribute(data, stride).setUsage(T.DynamicDrawUsage));
    }
    geometry.setDrawRange(0, 0);
    const cloud = new T.Points(geometry, sparkMaterial(pixel));
    cloud.frustumCulled = false;
    scene.add(cloud);
    const free = Array.from({ length: capacity }, () => ({ x: 0, y: 0, z: 0, age: 0 }));
    const rand = random(70955);
    function emit(point, count, type, champagne = false) {
      for (let i = 0; i < count && free.length; i++) {
        const p = free.pop();
        const angle = (i + rand() * .7) / count * TAU;
        const speed = type === 'trail' ? mix(.06, .35, rand()) : mix(.53, 1.63, rand());
        const strength = type === 'burst' ? 1.42 : 1;
        p.x = point.x; p.y = point.y; p.z = point.z;
        p.vx = Math.cos(angle) * speed * strength;
        p.vz = Math.sin(angle) * speed * strength;
        p.vy = type === 'ring' ? mix(.04, .29, rand()) : mix(.17, 1.06, rand()) * strength;
        p.age = 0;
        p.ttl = type === 'trail' ? mix(.27, .81, rand()) : mix(.56, 1.42, rand());
        p.size = mix(1.15, 3.9, rand()) * strength;
        p.seed = rand() + (champagne && i % 3 === 0 ? 1 : 0);
        p.gravity = type === 'ring' ? .24 : .57;
        live.push(p);
      }
    }
    function update(dt) {
      for (let i = 0; i < live.length;) {
        const p = live[i];
        p.age += dt;
        if (p.age >= p.ttl) {
          free.push(p);
          live[i] = live.at(-1);
          live.pop();
          continue;
        }
        const j = i * 3;
        xyz[j] = p.x + p.vx * p.age;
        xyz[j + 1] = p.y + p.vy * p.age - p.gravity * p.age * p.age * .5;
        xyz[j + 2] = p.z + p.vz * p.age;
        const phase = p.age / p.ttl;
        life[i] = (1 - phase) ** 1.56 * Math.min(1, p.age * 47) * .82;
        sizes[i] = p.size;
        seeds[i] = p.seed;
        i++;
      }
      geometry.setDrawRange(0, live.length);
      if (live.length) for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    }
    function clear() {
      free.push(...live);
      live.length=0;
      geometry.setDrawRange(0,0);
    }
    return { emit, update, clear };
  }

  function wrappingTexture(material, satin = false) {
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 vWrap;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWrap=uv;');
      shader.fragmentShader = 'varying vec2 vWrap;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        ${satin ? `float weave=sin(vWrap.x*354.)*sin(vWrap.y*93.);
        diffuseColor.rgb*=.957+weave*.051+.08*pow(.5+.5*cos(vWrap.y*173.),9.);` : `
        vec2 motif=fract(vWrap*4.7)-.5;
        float r=length(motif), a=atan(motif.y,motif.x);
        float branch=pow(abs(cos(a*3.)),16.)*(1.-smoothstep(.35,.46,r));
        float loops=1.-smoothstep(.014,.039,abs(r-.27-.087*cos(a*6.)));
        float frost=(branch*.28+loops*.19)*smoothstep(.001,.065,r);
        float grain=sin(vWrap.x*450.)*sin(vWrap.y*394.);
        diffuseColor.rgb=diffuseColor.rgb*(.92+grain*.023)+frost*vec3(.13,.18,.23);`}`);
    };
    material.customProgramCacheKey = () => satin ? 'gift-woven-satin' : 'gift-embossed-paper';
    return material;
  }

  function makeGift(scene, spec, index, softLight) {
    const root = new T.Group();
    root.position.set(spec.x, giftBase, spec.z);
    root.rotation.y = spec.turn;
    scene.add(root);
    const targets = [];
    const width = spec.size, depth = width * (index % 3 === 0 ? .88 : .96);
    const height = width * spec.ratio * .69;
    const body = wrappingTexture(crystalIce(spec.tint, {
      emissive: spec.tint, emissiveIntensity: .04, roughness: .40, metalness: .10, clearcoat: .46,
      envMapIntensity: .97,
    }));
    const inside = crystalIce(0x82929b, { emissive: settings.champagne, emissiveIntensity: .12, roughness: .34 });
    const satin = wrappingTexture(crystalIce(index % 3 === 1 ? 0x9bbeda : 0xd1dded, {
      metalness: .42, roughness: .33, envMapIntensity: 1.49, side: T.DoubleSide, flatShading: false,
      clearcoat: 1, clearcoatRoughness: .075, sheen: .44, sheenRoughness: .39, sheenColor: new T.Color(0x6da9d0),
      emissive: 0x8ac6e2, emissiveIntensity: .044,
    }), true);
    const wall = width * .108;
    for (const sign of [-1, 1]) {
      boxMesh(root, body, width, height, wall, 0, height / 2, sign * (depth - wall) / 2, targets, .024);
      boxMesh(root, body, wall, height, depth - wall * 2, sign * (width - wall) / 2, height / 2, 0, targets, .018);
      boxMesh(root, satin, width * .17, height, .025, 0, height / 2, sign * (depth / 2 + .010), null, .006);
      boxMesh(root, satin, .025, height, depth * .17, sign * (width / 2 + .010), height / 2, 0, null, .006);
    }
    boxMesh(root, inside, width - wall, Math.min(.091, height * .22), depth - wall, 0, height * .22, 0, targets);
    const lightLevel = { value: 0 };
    const opening = new T.Mesh(new T.PlaneGeometry(width - wall * 2, depth - wall * 2), new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { strength: lightLevel },
      vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float strength; varying vec2 v; void main(){
        vec2 p=abs(v-.5)*2.;
        float rim=1.-smoothstep(.76,1.,max(p.x,p.y));
        float core=exp(-dot(p,p)*1.85);
        float alpha=rim*strength*(.48+.49*core);
        gl_FragColor=vec4(1.,.81,.49,1.-pow(1.-alpha,${settings.warmGlowGain.toFixed(1)}));
      }`,
    }));
    opening.rotation.x = -Math.PI / 2;
    opening.position.y = height - .018;
    opening.visible = false;
    root.add(opening);

    const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(width, height, depth)), new T.LineBasicMaterial({
      color: 0xa8d4e7, transparent: true, opacity: .13, blending: T.AdditiveBlending,
    }));
    frame.material.userData.fastFade = true;
    frame.position.y = height / 2;
    root.add(frame);
    const engraving = [];
    for (const sign of [-1, 1]) {
      for (let line = 0; line < 3; line++) {
        const x = width * (.25 + .068 * line) * sign;
        const a = height * (.16 + .078 * line);
        const b = height * (.68 - .097 * line);
        for (const face of [-1, 1]) {
          engraving.push(x, a, face * (depth * .5 + .014), x + .061 * sign, b, face * (depth * .5 + .014));
          engraving.push(face * (width * .5 + .014), a, x * .79, face * (width * .5 + .014), b, (x + .061 * sign) * .79);
        }
      }
    }
    const etchedGeometry = new T.BufferGeometry();
    etchedGeometry.setAttribute('position', new T.Float32BufferAttribute(engraving, 3));
    const etchedMat = new T.LineBasicMaterial({ color: 0xb8eeff, transparent: true, opacity: .19 });
    etchedMat.userData.fastFade = true;
    root.add(new T.LineSegments(etchedGeometry, etchedMat));

    const lid = new T.Group();
    lid.position.y = height + width * .06;
    root.add(lid);
    const cap = boxMesh(lid, body, width * 1.082, width * .161, depth * 1.09, 0, 0, 0, targets, .042);
    const capEdge = addGlintEdges(cap, 0xc5e5f6, .18);
    capEdge.userData.fastFade = true;
    const liner = new T.Mesh(new T.PlaneGeometry(width * .91, depth * .92), inside.clone());
    inside.userData.fastFade = true;
    liner.material.userData.fastFade = true;
    liner.rotation.x = Math.PI / 2;
    liner.position.y = -width * .083;
    lid.add(liner);
    boxMesh(lid, satin, width * .17, width * .167, depth * 1.097, 0, .008, 0, null, .014);
    boxMesh(lid, satin, width * 1.09, width * .168, depth * .17, 0, .012, 0, null, .014);
    const bow = new T.Group();
    bow.position.y = width * .103;
    bow.scale.setScalar(width);
    bow.rotation.y = index % 2 ? .4 : -.3;
    lid.add(bow);
    for (const sign of [-1, 1]) {
      const loop = new T.CubicBezierCurve3(V(0, .022, 0), V(.58 * sign, .57, -.02), V(.58 * sign, .025, .074), V(0, .015, 0));
      bow.add(ribbon(loop, .092, satin));
      const tail = new T.CubicBezierCurve3(V(0, .013, .032), V(.15 * sign, .16, .14), V(.32 * sign, .009, .18), V(.32 * sign, -.024, .29));
      bow.add(ribbon(tail, .064, satin));
    }
    const knot = new T.Mesh(spindle, satin);
    knot.scale.set(.107, .073, .109);
    knot.position.y = .044;
    bow.add(knot);
    targets.push(...bow.children);

    const floorHalo = glow(softLight, spec.tint, .10, width * 2.85);
    floorHalo.position.y = height * .25;
    floorHalo.layers.set(1);
    root.add(floorHalo);
    const revealHalo = glow(softLight, settings.champagne, 0, width * 2.72);
    revealHalo.position.y = height + .17;
    revealHalo.layers.set(1);
    root.add(revealHalo);
    const beam = new T.Mesh(new T.CylinderGeometry(width * .76, width * .34, 1.28, 24, 1, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { strength: lightLevel },
      vertexShader: `varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float strength; varying vec2 v; void main(){
        float a=(1.-v.y)*(1.-v.y)*(.42+.58*pow(.5+.5*sin(v.x*151.),3.));
        gl_FragColor=vec4(1.,.84,.53,a*strength*.14*${settings.warmGlowGain.toFixed(1)});
      }`,
    }));
    beam.position.y = height + .575;
    beam.visible = false;
    root.add(beam);
    const effect = makeSurprise(spec.effect);
    effect.display.visible = false;
    root.add(effect.display);
    return {
      root, lid, targets, body, inside, liner, opening, frame, floorHalo, revealHalo, beam, effect, spec, height,
      progress: 0, age: 0, nextSpark: 0, active: false, boost: 0, hover: 0, open: false,
      effectScale: index < settings.gifts.length ? 1 : .61 + width * .18,
    };
  }

  function tickGift(gift, hovered, dt, time, sparks, strength) {
    const { root, lid, effect, spec, height, effectScale, open } = gift;
    if (open !== gift.active) {
      gift.active = open;
      if (open) {
        gift.age = 0;
        gift.nextSpark = .22;
      }
    }
    gift.age += dt;
    gift.hover = T.MathUtils.damp(gift.hover, hovered ? 1 : 0, 10, dt);
    gift.progress = T.MathUtils.damp(gift.progress, open ? 1 : 0, open ? 6.6 : 7.2, dt);
    gift.boost = T.MathUtils.damp(gift.boost, 0, 1.9, dt);
    const p = clamp((gift.progress - .045) / .95, 0, 1);
    const lift = p * p * (3 - 2 * p);
    const glimmer = lift * (.88 + .12 * Math.sin(time * 3.8));
    root.position.y = giftBase + gift.hover * .11 * (1 - p) + p * (.16 + .047 * Math.sin(time * 2.4) * strength);
    lid.position.set(-.48 * lift * effectScale, height + spec.size * .06 + 1.17 * lift * effectScale, -.38 * lift * effectScale);
    lid.rotation.set(-.82 * lift, .37 * lift, .29 * lift);
    gift.body.emissiveIntensity = .04 + glimmer * .17 + gift.hover * .17;
    gift.inside.emissiveIntensity = .12 + glimmer * 1.36 * settings.warmGlowGain;
    gift.liner.material.emissiveIntensity = .12 + glimmer * .38 * settings.warmGlowGain;
    gift.frame.material.opacity = .13 + glimmer * .32 + gift.hover * .22;
    gift.floorHalo.material.opacity = .10 + glimmer * .29 + gift.hover * .09;
    gift.revealHalo.material.opacity = warmGlowAlpha(glimmer * .59);
    gift.beam.material.uniforms.strength.value = glimmer;
    gift.beam.visible = p > 0;
    gift.opening.visible = p > .07;
    const display = effect.display;
    const reveal = clamp((p - .08) / .82, 0, 1);
    display.visible = reveal > 0;
    if (!display.visible) return;
    display.position.set(.21 * lift, height + .34 * effectScale + lift * (1.24 + .11 * Math.sin(time * 2.9) * strength) * effectScale, .12 * lift);
    display.scale.setScalar(Math.max(.015, reveal * (1 + gift.boost * .17) * effectScale));
    display.rotation.y = time * .52;
    display.rotation.x = Math.sin(time * .94) * .16;
    for (const [i, piece] of effect.pieces.entries()) {
      const { mesh, position } = piece;
      if (spec.effect === 'butterfly') {
        mesh.rotation.y = Math.sin(time * 8.4) * (i === 0 ? .63 : -.63) * strength;
      } else if (spec.effect === 'aurora') {
        mesh.rotation.y = time * (.21 + i * .11);
        mesh.rotation.x = Math.sin(time * 1.2 + i) * .25;
        mesh.material.opacity = .46 + .14 * Math.sin(time * 2 + i);
      } else {
        const pulse = spec.effect === 'firework' ? .48 + .70 * (.5 + .5 * Math.sin(gift.age * 3.2)) : 1;
        mesh.position.copy(position).multiplyScalar(pulse);
        mesh.position.y += .10 * Math.sin(time * 2.2 + i) * strength;
        mesh.rotation.x = time * .60 + i;
        mesh.rotation.y = -time * .73;
      }
    }
    if (open && gift.age >= gift.nextSpark && strength > .3) {
      const initial = gift.nextSpark < .3;
      gift.nextSpark = gift.age + (spec.effect === 'firework' ? 1.8 : .49);
      sparks.emit(V(root.position.x, root.position.y + height + .45, root.position.z),
        Math.round((spec.effect === 'firework' ? 32 : initial ? 23 : 4) * effectScale),
        initial || spec.effect === 'firework' ? 'burst' : 'trail');
    }
  }

  function isVisible(mesh) {
    for (let part = mesh; part; part = part.parent) if (!part.visible) return false;
    return true;
  }

  function makeBranchOcclusion(branches, traveling) {
    const matrix = new T.Matrix4(), condensation = new T.Matrix4(), center = V();
    const results = [];
    const batches = branches.map((batch, kind) => {
      const mesh = new T.Mesh(batch.geometry, batch.material);
      batch.geometry.computeBoundingSphere();
      const bounds = new Float32Array(batch.count * 4);
      const sphere = new T.Sphere();
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, matrix);
        sphere.copy(batch.geometry.boundingSphere).applyMatrix4(matrix);
        sphere.center.toArray(bounds, i * 4);
        bounds[i * 4 + 3] = sphere.radius;
      }
      return { batch, mesh, bounds, growth: batch.geometry.getAttribute('aGrowth').array, crystalline: kind === 2 };
    });
    return raycaster => {
      const { ray, far } = raycaster;
      for (const { batch, mesh, bounds, growth, crystalline } of batches) {
        for (let i = 0; i < batch.count; i++) {
          center.fromArray(bounds, i * 4);
          const radius = bounds[i * 4 + 3];
          const depth = center.sub(ray.origin).dot(ray.direction);
          if (depth - radius > far || depth + radius < 0) continue;
          center.addScaledVector(ray.direction, -Math.max(0, depth));
          if (center.lengthSq() > radius * radius) continue;
          batch.getMatrixAt(i, matrix);
          if (crystalline && traveling.value - growth[i] < .107) {
            const solid = smooth(traveling.value - growth[i], .006, .107);
            const height = mix(.78, 1, solid), width = mix(.61, 1, solid);
            condensation.makeScale(width, height, width).setPosition(0, -.5 * (1 - height), 0);
            matrix.multiply(condensation);
          }
          mesh.matrixWorld.multiplyMatrices(batch.matrixWorld, matrix);
          results.length = 0;
          mesh.raycast(raycaster, results);
          if (results.length) return true;
        }
      }
      return false;
    };
  }

  function makePhotoGalaxy(scene, camera, star, balls, quality, renderer) {
    const MAX_CARDS = 100;
    const group = new T.Group();
    group.name = 'photoGalaxyGroup';
    group.visible = false;
    scene.add(group);
    const turn = Math.PI * (3 - Math.sqrt(5));
    const ballOrigins = balls.map(ball => ball.mesh.getWorldPosition(V()));
    const tierSpecs = [
      { y: 8.65, r: 8.35, offset: .18 },
      { y: 5.55, r: 10.45, offset: .00 },
      { y: 2.45, r: 9.20, offset: .50 },
    ];
    let photoList = photos, uniqueCount = 1, columns = 1, rows = 1, cell = 240, count = 0, cards = [];
    const maxTex = renderer?.capabilities.maxTextureSize || 4096;
    const atlasCanvas = document.createElement('canvas');

    function buildLayout(list) {
      photoList = list.length ? list : defaultPhotos;
      uniqueCount = photoList.length;
      columns = Math.ceil(Math.sqrt(uniqueCount));
      rows = Math.ceil(uniqueCount / columns);
      cell = Math.min(uniqueCount <= 16 ? 480 : 240, Math.floor(maxTex / Math.max(columns, rows)));
      atlasCanvas.width = columns * cell;
      atlasCanvas.height = rows * cell;
      count = uniqueCount < 30
        ? Math.min(48, Math.ceil(36 / uniqueCount) * uniqueCount)
        : Math.min(MAX_CARDS, uniqueCount);
      const rand = random(59371);
      const ballQuota = Math.ceil(count / balls.length);
      const ballCounts = new Array(balls.length).fill(0);
      const tierCounts = [
        Math.round(count * .28),
        Math.round(count * .38),
        count - Math.round(count * .28) - Math.round(count * .38),
      ];
      cards = Array.from({ length: count }, (_, i) => {
        const photoIndex = i % uniqueCount;
        const photo = photoList[photoIndex];
        const spread = 1 - 2 * (i + .5) / count;
        const ring = Math.sqrt(1 - spread ** 2);
        const angle = turn * i;
        const radius = mix(4.6, 12.6, Math.sqrt(rand()));
        const galaxyY = clamp(5.75 + spread * Math.min(radius * .52, 4.75), 1.25, 10.65);
        const galaxyPos = V(Math.cos(angle) * ring * radius, galaxyY, Math.sin(angle) * ring * radius);
        let tierIdx = 0, slot = i;
        if (i >= tierCounts[0] + tierCounts[1]) { tierIdx = 2; slot = i - tierCounts[0] - tierCounts[1]; }
        else if (i >= tierCounts[0]) { tierIdx = 1; slot = i - tierCounts[0]; }
        const tSpec = tierSpecs[tierIdx];
        const carouselAngle = ((slot + tSpec.offset) / Math.max(1, tierCounts[tierIdx])) * TAU;
        const carouselPos = V(Math.cos(carouselAngle) * tSpec.r, tSpec.y, Math.sin(carouselAngle) * tSpec.r);
        const ratio = photo.width / photo.height;
        const size = mix(1.24, 1.92, rand());
        const cSize = 1.34;
        return {
          index: i, photoIndex, photo, ballIndex: -1, travel: 0, roll: 0, swing: 0, scale: 0,
          galaxyPos, carouselPos, carouselAngle,
          w: size * Math.min(1, ratio), h: size * Math.min(1, 1 / ratio),
          cw: cSize * Math.min(1, ratio), ch: cSize * Math.min(1, 1 / ratio),
          delay: rand() * .16, twist: mix(-.46, .46, rand()), phase: rand() * TAU,
          priority: rand(), density: 1, alpha: 0, hover: 0, distance: 0, position: V(),
        };
      });
      // Assign nearby outlets first, then exchange pairs to shorten long routes
      // without changing quotas. Penalize flights across the trunk.
      const costs = cards.map(({ galaxyPos: p }) => ballOrigins.map(o => {
        const cosine = (o.x * p.x + o.z * p.z) / Math.max(.001, Math.hypot(o.x, o.z) * Math.hypot(p.x, p.z));
        return o.distanceToSquared(p) + 24 * (1 - cosine);
      }));
      for (const card of cards) {
        let best = Infinity;
        for (let b = 0; b < balls.length; b++) {
          if (ballCounts[b] < ballQuota && costs[card.index][b] < best) {
            best = costs[card.index][b];
            card.ballIndex = b;
          }
        }
        ballCounts[card.ballIndex]++;
      }
      for (let pass = 0; pass < 12; pass++) {
        let changed = false;
        for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
          const a = cards[i].ballIndex, b = cards[j].ballIndex;
          if (a === b || costs[i][b] + costs[j][a] >= costs[i][a] + costs[j][b]) continue;
          cards[i].ballIndex = b;
          cards[j].ballIndex = a;
          changed = true;
        }
        if (!changed) break;
      }
      // Preserve the original ball previews by moving their destinations, not their atlas indices.
      for (let b = 0; b < Math.min(balls.length, count); b++) {
        const first = cards[b], match = cards.find(c => c.index >= b && c.ballIndex === b);
        if (!match) continue;
        [first.galaxyPos, match.galaxyPos] = [match.galaxyPos, first.galaxyPos];
        [first.ballIndex, match.ballIndex] = [match.ballIndex, first.ballIndex];
      }
      balls.forEach((ball, b) => {
        ball.photo = photoList[b % uniqueCount];
        const batch = cards.filter(card => card.ballIndex === b).sort((a, b) => a.priority - b.priority);
        batch.forEach((card, j) => { card.rank = j * balls.length + b; });
      });
    }
    buildLayout(photos);

    const active = [], hits = [];
    const geometry = new T.PlaneGeometry(1, 1);
    const atlasUV = new T.InstancedBufferAttribute(new Float32Array(MAX_CARDS * 4), 4).setUsage(T.DynamicDrawUsage);
    const fade = new T.InstancedBufferAttribute(new Float32Array(MAX_CARDS), 1).setUsage(T.DynamicDrawUsage);
    const hoverAttr = new T.InstancedBufferAttribute(new Float32Array(MAX_CARDS), 1).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('aPhotoAtlas', atlasUV);
    geometry.setAttribute('aPhotoFade', fade);
    geometry.setAttribute('aPhotoHover', hoverAttr);
    // Cards are sorted back to front in projected depth, independent of ice and branch depth.
    const material = new T.MeshBasicMaterial({ transparent: true, alphaTest: .018, toneMapped: false, side: T.DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false });
    material.onBeforeCompile = shader => {
      const varyings = 'varying vec2 vCard; varying vec4 vGrade; varying float vPhotoFade; varying float vPhotoHover;\n';
      shader.vertexShader = varyings + 'attribute vec4 aPhotoAtlas; attribute float aPhotoFade; attribute float aPhotoHover;\n' +
        shader.vertexShader.replace('#include <uv_vertex>', `
          #include <uv_vertex>
          vCard = uv;
          float depth = length((modelViewMatrix * instanceMatrix[3]).xyz);
          float focus = length(cameraPosition - vec3(0.,5.62,0.));
          float backFog = smoothstep(.6, 9.8, depth - focus);
          vGrade = vec4(1.04 - .48*smoothstep(-5.5, 9.5, depth - focus),
            step(.74,fract(dot(aPhotoAtlas.xy,vec2(17.3,29.1)))),
            length(instanceMatrix[0].xyz)/max(.001,length(instanceMatrix[1].xyz)),
            backFog);
          vMapUv = aPhotoAtlas.xy + vMapUv * aPhotoAtlas.zw;
          vPhotoFade = aPhotoFade * (1. - .52 * backFog);
          vPhotoHover = aPhotoHover;
        `);
      shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 size = max(vec2(1.),vec2(vGrade.z,1./vGrade.z));
        vec2 q = (abs(vCard-.5)-.5)*size+.052;
        float edge = .052-length(max(q,0.))-min(max(q.x,q.y),0.);
        float aa = max(.001,fwidth(edge));
        vec3 ice = mix(vec3(.67,.90,1.),vec3(1.,.79,.46),max(vGrade.y,vPhotoHover*.9));
        float rimWidth = .011 + vPhotoHover*.007;
        float rim = 1.-smoothstep(rimWidth-aa*.48,rimWidth+aa*.48,edge);
        vec3 cardCol = (mix(diffuseColor.rgb,ice,rim)+ice*(.17+vPhotoHover*.28)*exp(-max(edge,0.)*(51.-vPhotoHover*20.)))*(vGrade.x+vPhotoHover*.22);
        diffuseColor.rgb = mix(cardCol, vec3(.12,.26,.46), vGrade.w * .32 * (1. - vPhotoHover));
        diffuseColor.a *= vPhotoFade*smoothstep(-.5*aa,.5*aa,edge);
      `);
    };
    const mesh = new T.InstancedMesh(geometry, material, MAX_CARDS);
    mesh.renderOrder = 5;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.boundingSphere = new T.Sphere(V(0, 5.62, 0), 15);
    mesh.layers.set(3);
    group.add(mesh);

    let ready = false, loading = false, angle = 0, loadToken = 0;
    function decodeTile(src) {
      return new Promise(resolve => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }
    async function load() {
      if (ready || loading) return;
      loading = true;
      const token = ++loadToken;
      try {
        const ctx = atlasCanvas.getContext('2d');
        ctx.fillStyle = '#d3e1ec';
        ctx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);
        const batchSize = 10;
        for (let start = 0; start < uniqueCount; start += batchSize) {
          if (token !== loadToken) return;
          const end = Math.min(uniqueCount, start + batchSize);
          const imgs = await Promise.all(photoList.slice(start, end).map(p => decodeTile(p.src)));
          if (token !== loadToken) return;
          for (let j = 0; j < imgs.length; j++) {
            const img = imgs[j];
            if (!img) continue;
            const idx = start + j;
            const row = Math.floor(idx / columns), col = idx % columns;
            ctx.drawImage(img, col * cell, row * cell, cell, cell);
          }
          if (end < uniqueCount) await new Promise(resolve => setTimeout(resolve, 0));
        }
        if (token !== loadToken) return;
        const prevMap = material.map;
        const texture = new T.CanvasTexture(atlasCanvas);
        texture.colorSpace = T.SRGBColorSpace;
        texture.generateMipmaps = true;
        texture.minFilter = T.LinearMipmapLinearFilter;
        texture.magFilter = T.LinearFilter;
        texture.anisotropy = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 4;
        texture.needsUpdate = true;
        material.map = texture;
        material.needsUpdate = true;
        if (prevMap && prevMap !== texture) prevMap.dispose();
        ready = true;
        loading = false;
      } catch {
        if (token === loadToken) loading = false;
      }
    }

    const cardPose = new T.Object3D();
    const location = V(), carouselLoc = V(), screen = V(), starScreen = V(), worldPos = V(), treeDir = V();
    const liveOrigins = balls.map(() => V());
    const inverseYaw = new T.Quaternion(), facing = new T.Quaternion();
    const tilt = new T.Quaternion(), tiltEuler = new T.Euler();
    let previous = 0, outward = true, turningPoint = 0;
    function update(progress, dt, time, paused, aspect, expanding, hoveredIndex = -1, carouselMorph = 0, beat = 0) {
      if (!ready || (progress === 0 && previous === 0)) {
        mesh.count = 0;
        group.visible = false;
        return;
      }
      if (expanding !== outward) {
        turningPoint = previous;
        outward = expanding;
        for (const c of cards) {
          c.startTravel = c.travel || 0;
          c.startRoll = c.roll || 0;
          c.startSwing = c.swing || 0;
          c.startScale = c.scale || 0;
        }
      }
      previous = progress;
      group.visible = progress > 0;
      const cEase = carouselMorph * carouselMorph * (3 - 2 * carouselMorph);
      if (!paused) angle += dt * mix(.061, .148, cEase) * smooth(progress, .45, 1);
      group.rotation.y = angle;
      group.updateMatrixWorld();
      inverseYaw.setFromAxisAngle(unitY, -angle);
      facing.copy(inverseYaw).multiply(camera.quaternion);
      for (let b = 0; b < balls.length; b++) {
        balls[b].mesh.getWorldPosition(liveOrigins[b]).applyQuaternion(inverseYaw);
      }
      star.root.getWorldPosition(starScreen).project(camera);
      treeDir.set(camera.position.x, 0, camera.position.z).normalize();
      const budget = count;
      active.length = 0;
      const radial = clamp(aspect * 1.62, .66, 1);
      const cRadial = clamp(aspect * 1.48, .76, 1);
      for (const card of cards) {
        card.density = T.MathUtils.damp(card.density, card.rank < budget ? 1 : 0, 10, dt);
        // Rebase at the current pose if the star is tapped mid-flight.
        const start = Math.max(card.delay, turningPoint);
        const u = clamp(progress / Math.max(.0001, turningPoint), 0, 1);
        const stagger = card.delay * .85;
        const step = expanding ? clamp((progress - start) / Math.max(.0001, 1 - start), 0, 1)
          : clamp((u - stagger) / Math.max(.0001, 1 - stagger), 0, 1);
        const kick = Math.sin(Math.PI * step) * Math.exp(-3.2 * step);
        const baseExpo = (1 - 2 ** (-7.5 * step)) / (1 - 2 ** -7.5);
        const expo = baseExpo + .24 * kick;
        const home = step * step * (3 - 2 * step);
        const ease = expanding ? mix(card.startTravel || 0, 1, expo) : (card.startTravel || 0) * home;
        card.travel = ease;
        card.roll = expanding ? (card.startRoll || 0) * (1 - baseExpo) + kick * 5.2
          : (card.startRoll || 0) * home + .46 * Math.sin(Math.PI * step);
        card.swing = expanding ? (card.startSwing || 0) * (1 - baseExpo) + kick * 1.8 * card.twist
          : (card.startSwing || 0) * home + Math.sin(Math.PI * step) * .72 * card.twist;
        card.scale = expanding ? mix(card.startScale || 0, 1, baseExpo) + kick * .10 : (card.startScale || 0) * home;
        const swing = card.swing * (1 - cEase * .75);
        location.copy(card.galaxyPos).applyAxisAngle(unitY, swing);
        location.x *= radial;
        location.z *= radial;
        carouselLoc.copy(card.carouselPos);
        carouselLoc.x *= cRadial;
        carouselLoc.z *= cRadial;
        carouselLoc.y += Math.sin(card.carouselAngle * 3 + time * 1.15) * .16;
        location.lerp(carouselLoc, cEase);
        const origin = liveOrigins[card.ballIndex];
        card.position.copy(origin).lerp(location, ease);
        // After a long orbit, bend the return around the trunk on the way to the live socket.
        const radius = Math.max(.01,Math.hypot(origin.x,origin.z));
        const opposite = -(origin.x*location.x+origin.z*location.z)/(radius*Math.max(.01,Math.hypot(location.x,location.z)));
        const bend = smooth(opposite,.1,.95)*4*ease*(1-ease)*Math.sign(card.twist)*.92;
        card.position.x += origin.z*bend;
        card.position.z -= origin.x*bend;
        card.position.y += Math.sin(time * .9 + card.phase) * .17 * (1 - cEase * .65) * ease;
        worldPos.copy(card.position).applyAxisAngle(unitY, angle);
        screen.copy(worldPos).project(camera);
        const clearance = Math.hypot((screen.x - starScreen.x) * aspect, screen.y - starScreen.y);
        const behindTree = smooth(-(worldPos.x * treeDir.x + worldPos.z * treeDir.z), .6, 5.2);
        const coneY = clamp((worldPos.y - .7) / 10.9, 0, 1);
        const coneR = settings.radius * (1 - coneY) ** .95 * .92;
        const lateral = Math.abs(worldPos.x * treeDir.z - worldPos.z * treeDir.x);
        const behindCore = behindTree * (1 - smooth(lateral, coneR * .55, coneR * 1.25));
        card.alpha = card.density * smooth(card.scale, .005, .12)
          * smooth(clearance, .14, .28) * (1 - .52 * behindCore);
        if (card.alpha < .02) continue;

        card.hover = T.MathUtils.damp(card.hover, card.index === hoveredIndex && progress > .6 ? 1 : 0, 11, dt);
        card.distance = screen.z - card.hover * .002;
        active.push(card);
      }
      active.sort((a, b) => b.distance - a.distance);
      for (const [i, card] of active.entries()) {
        cardPose.position.copy(card.position);
        const flatten = (1 - card.hover * .68) * (1 - cEase * .76) * .76;
        tiltEuler.set(Math.sin(card.phase) * (.14 + card.roll * .72) * flatten,
          Math.cos(card.phase) * (.22 + card.roll * .98) * flatten, Math.sin(card.phase + 1) * (.16 + card.roll * .53) * flatten);
        cardPose.quaternion.copy(facing).multiply(tilt.setFromEuler(tiltEuler));
        const hoverScale = card.scale * (1 + card.hover * .14 + beat * .028);
        const cw = mix(card.w, card.cw, cEase), ch = mix(card.h, card.ch, cEase);
        cardPose.scale.set(cw * hoverScale, ch * hoverScale, 1);
        cardPose.updateMatrix();
        mesh.setMatrixAt(i, cardPose.matrix);
        const row = Math.floor(card.photoIndex / columns), col = card.photoIndex % columns;
        // Inset keeps mipmap linear filtering from bleeding adjacent atlas cells.
        const inset = 1.5 / cell;
        atlasUV.setXYZW(i, (col + inset) / columns, (rows - row - 1 + inset) / rows,
          (1 - inset * 2) / columns, (1 - inset * 2) / rows);
        fade.setX(i, card.alpha);
        hoverAttr.setX(i, Math.min(1, card.hover + beat * .14));
      }
      if (!progress) {
        // All cards are now coincident with their live ball. Start the next launch unrotated.
        angle = 0;
        turningPoint = 0;
      }
      mesh.count = active.length;
      mesh.instanceMatrix.needsUpdate = atlasUV.needsUpdate = fade.needsUpdate = hoverAttr.needsUpdate = true;
    }

    function pick(raycaster) {
      if (!group.visible || !mesh.count) return;
      hits.length = 0;
      raycaster.intersectObject(mesh, false, hits);
      const hit = hits.find(hit => active[hit.instanceId]?.alpha > .37);
      if (hit) return { distance: hit.distance, card: active[hit.instanceId] };
    }
    return {
      get cards() { return cards; }, group, load, update, pick,
      get ready() { return ready; },
      async rebuild(nextList) {
        loadToken++;
        ready = loading = false;
        buildLayout(nextList);
        mesh.count = 0;
        await load();
      },
      salvo(camYaw = 0) {
        const backAz = camYaw + Math.PI;
        const specs = [
          { az: backAz - .52, r: 25, y: 14.5, col: 0xffd888, t: .20 },
          { az: backAz + .50, r: 26, y: 16.2, col: 0xff94d2, t: .16 },
          { az: backAz + .08, r: 30, y: 18.8, col: 0x76e8ff, t: .12 },
        ];
        uEnable.value = 1;
        for (let s = 0; s < shells; s++) {
          const sp = specs[s], st = state[s];
          st.az = sp.az;
          st.timer = periods[s] * sp.t;
          centers[s].set(Math.sin(sp.az) * sp.r, sp.y, Math.cos(sp.az) * sp.r);
          colors[s].setHex(sp.col).multiplyScalar(1.55);
          phases[s] = sp.t;
        }
      },
      reset() {
        angle = previous = turningPoint = 0;
        outward = true;
        for (const c of cards) c.travel = c.startTravel = c.roll = c.startRoll = c.swing = c.startSwing = c.scale = c.startScale = c.hover = 0;
        mesh.count = 0;
        group.visible = false;
      },
    };
  }

  function makeDesktopBloom(renderer) {
    const hasFloat = renderer.extensions.has('EXT_color_buffer_float');
    const hasHalf = renderer.extensions.has('EXT_color_buffer_half_float');
    if (!renderer.capabilities.isWebGL2 || (!hasFloat && !hasHalf)) return null;
    const gl = renderer.getContext();
    const rtOpts = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false };
    let samples = hasFloat ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
    let sceneRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    const scales = [.5, .25, .125];
    const mips = scales.map(() => ({
      a: new T.WebGLRenderTarget(2, 2, rtOpts),
      b: new T.WebGLRenderTarget(2, 2, rtOpts),
      w: 2, h: 2,
    }));
    function isTargetComplete(rt) {
      renderer.setRenderTarget(rt);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      renderer.setRenderTarget(null);
      return ok;
    }
    if (samples > 0 && !isTargetComplete(sceneRT)) {
      sceneRT.dispose();
      samples = 0;
      sceneRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 0, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    }
    if (!isTargetComplete(sceneRT) || !isTargetComplete(mips[0].a)) {
      sceneRT.dispose();
      for (const mip of mips) { mip.a.dispose(); mip.b.dispose(); }
      return null;
    }
    const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new T.PlaneGeometry(2, 2);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    const prefilterMat = new T.ShaderMaterial({
      toneMapped: false, depthTest: false, depthWrite: false,
      uniforms: { tScene: { value: null }, uThreshold: { value: .85 }, uKnee: { value: .30 } },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D tScene; uniform float uThreshold, uKnee; varying vec2 vUv;
        void main(){
          vec3 raw = texture2D(tScene, vUv).rgb;
          vec3 c = vec3(raw.r >= 0.0 ? min(raw.r, 6.0) : 0.0, raw.g >= 0.0 ? min(raw.g, 6.0) : 0.0, raw.b >= 0.0 ? min(raw.b, 6.0) : 0.0);
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float rq = clamp(lum - uThreshold + uKnee, 0., 2. * uKnee);
          float soft = (rq * rq) / (4. * uKnee + 1e-5);
          float weight = max(soft, lum - uThreshold) / max(lum, 1e-5);
          gl_FragColor = vec4(c * weight, 1.0);
        }`,
    });
    const downsampleMat = new T.ShaderMaterial({
      toneMapped: false, depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new T.Vector2() } },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv + vec2(-uTexel.x, -uTexel.y)).rgb
                 + texture2D(tDiffuse, vUv + vec2( uTexel.x, -uTexel.y)).rgb
                 + texture2D(tDiffuse, vUv + vec2(-uTexel.x,  uTexel.y)).rgb
                 + texture2D(tDiffuse, vUv + vec2( uTexel.x,  uTexel.y)).rgb;
          gl_FragColor = vec4(c * 0.25, 1.0);
        }`,
    });
    const blurMat = new T.ShaderMaterial({
      toneMapped: false, depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, uDirection: { value: new T.Vector2() } },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDirection; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
          c += (texture2D(tDiffuse, vUv + uDirection).rgb + texture2D(tDiffuse, vUv - uDirection).rgb) * 0.1945946;
          c += (texture2D(tDiffuse, vUv + 2. * uDirection).rgb + texture2D(tDiffuse, vUv - 2. * uDirection).rgb) * 0.1216216;
          c += (texture2D(tDiffuse, vUv + 3. * uDirection).rgb + texture2D(tDiffuse, vUv - 3. * uDirection).rgb) * 0.054054;
          c += (texture2D(tDiffuse, vUv + 4. * uDirection).rgb + texture2D(tDiffuse, vUv - 4. * uDirection).rgb) * 0.016216;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const compositeMat = new T.ShaderMaterial({
      toneMapped: true, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: sceneRT.texture },
        tBloom0: { value: mips[0].a.texture },
        tBloom1: { value: mips[1].a.texture },
        tBloom2: { value: mips[2].a.texture },
        uStrength: { value: .38 },
      },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D tScene, tBloom0, tBloom1, tBloom2; uniform float uStrength; varying vec2 vUv;
        void main(){
          vec3 rawBase = texture2D(tScene, vUv).rgb;
          vec3 base = vec3(rawBase.r >= 0.0 ? min(rawBase.r, 12.0) : 0.0, rawBase.g >= 0.0 ? min(rawBase.g, 12.0) : 0.0, rawBase.b >= 0.0 ? min(rawBase.b, 12.0) : 0.0);
          vec3 rawB = texture2D(tBloom0, vUv).rgb * 0.22 + texture2D(tBloom1, vUv).rgb * 0.42 + texture2D(tBloom2, vUv).rgb * 0.62;
          vec3 b = vec3(rawB.r >= 0.0 ? min(rawB.r, 12.0) : 0.0, rawB.g >= 0.0 ? min(rawB.g, 12.0) : 0.0, rawB.b >= 0.0 ? min(rawB.b, 12.0) : 0.0);
          gl_FragColor = vec4(base + b * uStrength, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const quad = new T.Mesh(quadGeo, prefilterMat);
    const quadScene = new T.Scene();
    quadScene.add(quad);
    function pass(mat, target) {
      quad.material = mat;
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCam);
    }
    return {
      resize(pw, ph) {
        const w = Math.max(1, pw), h = Math.max(1, ph);
        sceneRT.setSize(w, h);
        for (let i = 0; i < mips.length; i++) {
          const mw = Math.max(1, Math.floor(w * scales[i])), mh = Math.max(1, Math.floor(h * scales[i]));
          mips[i].w = mw; mips[i].h = mh;
          mips[i].a.setSize(mw, mh);
          mips[i].b.setSize(mw, mh);
        }
      },
      render(scene, camera, strength) {
        const prevTone = renderer.toneMapping;
        const prevAutoClear = renderer.autoClear;
        try {
          renderer.toneMapping = T.NoToneMapping;
          renderer.autoClear = true;
          renderer.setRenderTarget(sceneRT);
          renderer.clear();
          renderer.render(scene, camera);

          prefilterMat.uniforms.tScene.value = sceneRT.texture;
          pass(prefilterMat, mips[0].a);
          for (let i = 1; i < mips.length; i++) {
            downsampleMat.uniforms.tDiffuse.value = mips[i - 1].a.texture;
            downsampleMat.uniforms.uTexel.value.set(1 / mips[i - 1].w, 1 / mips[i - 1].h);
            pass(downsampleMat, mips[i].a);
          }
          for (const mip of mips) {
            blurMat.uniforms.tDiffuse.value = mip.a.texture;
            blurMat.uniforms.uDirection.value.set(1.35 / mip.w, 0);
            pass(blurMat, mip.b);
            blurMat.uniforms.tDiffuse.value = mip.b.texture;
            blurMat.uniforms.uDirection.value.set(0, 1.35 / mip.h);
            pass(blurMat, mip.a);
          }
          renderer.toneMapping = prevTone;
          renderer.autoClear = true;
          compositeMat.uniforms.tScene.value = sceneRT.texture;
          compositeMat.uniforms.uStrength.value = strength;
          pass(compositeMat, null);
        } finally {
          renderer.toneMapping = prevTone;
          renderer.autoClear = prevAutoClear;
          renderer.setRenderTarget(null);
        }
      },
      dispose() {
        sceneRT.dispose();
        for (const mip of mips) { mip.a.dispose(); mip.b.dispose(); }
        quadGeo.dispose();
        prefilterMat.dispose(); downsampleMat.dispose(); blurMat.dispose(); compositeMat.dispose();
      },
    };
  }

  function explore() {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const memory = navigator.deviceMemory || 6;
    const quality = { mobile, level: mobile || memory < 5 ? 1 : 2 };
    const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', alpha: false });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    let bloom = !mobile ? makeDesktopBloom(renderer) : null;
    let bloomEnabled = !mobile;
    bloomRow.hidden = mobile || !bloom;
    cfgBloom.checked = bloomEnabled;
    bloomToggleHook = enabled => { bloomEnabled = enabled; };
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(39, 1, .14, 200);
    camera.layers.enable(1);
    camera.layers.enable(2);
    camera.layers.enable(3);
    const clock = { value: 0 };
    const pixel = { value: 1 };
    const pointerWorld = { value: new T.Vector4(0, 0, 0, 0) };
    let environment = studioLight(renderer);
    scene.environment = environment.texture;
    scene.add(new T.HemisphereLight(0xb8d5ec, 0x293f63, 1.32));
    const key = new T.DirectionalLight(0xdbecff, 1.99);
    key.position.set(-8, 15, 7);
    scene.add(key);
    const edge = new T.DirectionalLight(0x83e6ef, 1.46);
    edge.position.set(5, 8, -10);
    scene.add(edge);
    const blue = new T.DirectionalLight(0xa6aff5, .43);
    blue.position.set(8, 5, 6);
    scene.add(blue);
    const footLight = new T.PointLight(0x69bbff, .40, 8.3, 2);
    footLight.position.set(.25, .65, 1.04);
    const canopyLight = new T.PointLight(0x72bfff, .27, 5.8, 2);
    canopyLight.position.set(-.24, 5.38, .58);
    scene.add(footLight, canopyLight);

    const softLight = glowTexture();
    const flare = flareTexture();
    makeSky(scene, clock);
    const floor = makeFloor(scene, quality, clock, footLight);
    const decor = floor.material.uniforms.uDecor;
    const glowPhase = { value: 0 };
    const audioBeat = { value: 0 };
    const { snow, stars } = worldDust(scene, clock, pixel, pointerWorld, glowPhase, audioBeat);
    const tickFlakes = makeFallingFlakes(scene, softLight, mobile);
    const tree = makeTree(scene, clock, pixel, softLight, flare, glowPhase, audioBeat);
    const galaxyBase = makeGalaxyBase(scene, clock, pixel, decor, audioBeat, softLight);
    const openingFx = makeOpeningEffects(scene, clock, pixel, softLight, flare);
    const skyFireworks = makeSkyFireworks(scene, clock, pixel, decor, mobile);
    const photoGalaxy = makePhotoGalaxy(scene, camera, tree.star, tree.balls, quality, renderer);
    const tickIgnition = makeIgnition(scene, pixel, softLight, flare);
    const lake = makeLakeDetail(scene, softLight);
    const groundDecor = makeGroundDecor(scene);
    const gifts = giftSpecs.map((gift, index) => makeGift(scene, gift, index, softLight));
    // One shared fade so the tree stays visible as a soft translucent backdrop during photo burst.
    const ballMaterials = new Set(tree.balls.flatMap(ball => [ball.mesh.material, ball.edge, ball.core.material, ball.glint.material]));
    const treeBodyGroup = new T.Group();
    treeBodyGroup.add(...tree.star.root.parent.children.filter(node =>
      node !== tree.star.root && node !== tree.particles && node !== tree.orbit));
    const fadingRoots = [treeBodyGroup, groundDecor, ...gifts.map(g => g.root)];
    const decorGroup = new T.Group();
    scene.add(decorGroup);
    decorGroup.add(...fadingRoots);
    const fadeMaterials = new Set();
    for (const root of fadingRoots) root.traverse(node => {
      if (!node.material) return;
      for (const mat of [node.material].flat()) {
        if (!ballMaterials.has(mat)) fadeMaterials.add(mat);
      }
    });
    for (const mat of fadeMaterials) {
      if (!mat.transparent) {
        mat.transparent = true;
        mat.depthWrite = true;
      }
      const fast = !!mat.userData?.fastFade;
      const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
      mat.customProgramCacheKey = () => key + (fast ? ':tree-fade-fast' : ':tree-fade');
      mat.onBeforeCompile = function(shader, renderer) {
        compile.call(this, shader, renderer);
        shader.uniforms.uDecor = decor;
        shader.fragmentShader = 'uniform float uDecor;\n' +
          shader.fragmentShader.replace(/void\s+main\s*\(/, 'void drawDecor(') +
          (fast
            ? '\nvoid main(){ drawDecor(); float f = uDecor * uDecor * uDecor; gl_FragColor.rgb *= mix(.55, 1., uDecor); gl_FragColor.a *= f; }'
            : '\nvoid main(){ drawDecor(); gl_FragColor.rgb *= mix(.72, 1., uDecor); gl_FragColor.a *= uDecor; }');
      };
    }
    const interactives = [
      ...gifts.map(gift => ({ kind: 'gift', item: gift, meshes: gift.targets })),
      ...tree.balls.map(ball => ({ kind: 'ball', item: ball, meshes: [ball.mesh] })),
      { kind: 'star', item: tree.star, meshes: tree.star.targets },
    ];
    const starId = interactives.length - 1;
    const targets = interactives.flatMap(({ meshes }, index) => {
      for (const mesh of meshes) mesh.userData.interactive = index;
      return meshes;
    });
    const sparks = sparkPool(scene, pixel);
    const branchBlocks = makeBranchOcclusion(tree.branches, tree.traveling);
    const blockers = [lake.rocks, ...lake.floaters.map(item => item.crystal), ...tree.decorationBlockers];

    let width = 0, height = 0, framing = 0, frame = 0, initialized = false;
    let photoMode = 0, burstProgress = 0, carouselMix = 0, galaxyBurst = false, galaxyBurstMix = 0, replayAfterBurst = false, preloadedGalaxy = false, pendingOutletFlash = false;
    let demo = null, demoClosingPhoto = false;
    const drawBuf = new T.Vector2();
    const smoother = t => {
      const u = clamp(t, 0, 1);
      return u * u * u * (u * (u * 6 - 15) + 10);
    };
    let beatBass = 0, beatSparkle = 0;
    let yaw = .12, pitch = .138, zoom = 1, zoomTo = 1, yawSpeed = 0, pitchSpeed = 0, auto = 0;
    let opening = true, assembly = 0, aimY = 5.62, aimTarget = 5.62;
    let titleShown = false, quietSince = null;
    let titleWidth = 0, titleHeight = 0, safeTop = 0, safeLeft = 0, safeRight = 0;
    let elapsed = 0, lastFrame = 0, lastInput = performance.now(), trailAt = 0, lastHover = 0;
    let hovering = -1, selected = -1, contactMode = '', pinchDistance = 0;
    let longTimer = 0, contextLost = false, perfFrames = 0, perfTime = 0, samples = 0;
    // Opening downgrade needs several consecutive slow frames; upgrades back off after a failed attempt.
    let slowFrames = 0, slowestFrame = 0, upgradeNeed = 4, upgradedFrom = -1;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const contacts = new Map();
    const lifetime = new AbortController();
    const listen = (obj, type, handler, options = {}) => obj.addEventListener(type, handler, { ...options, signal: lifetime.signal });
    const raycaster = new T.Raycaster();
    raycaster.layers.enable(1);
    raycaster.layers.enable(3);
    const ndc = new T.Vector2();
    const hitPoint = V();
    const aim = V();
    const project = V();
    const pickScreen = new T.Vector2();
    const touchPlane = new T.Plane();
    const floorPlane = new T.Plane(V(0, 1, 0), -.06);
    const normal = V();
    const interactionPoint = V(), titlePoint = V(), starProjection = V(), triggerPoint = V();
    const rayOrientation = new T.Quaternion();
    const hits = [], obstructions = [];

    function openingPose() {
      const time = assembly * sequence.settled;
      const lift=smoother((time-.43)/1.06), widen=smoother((time-1.92)/1.2);
      const lock=smoother((time-2.90)/1.90), settle=smoother((time-4.80)/1.2);
      yaw=mix(-.22,.12,lift);
      pitch=mix(.19,.105,lift)+.033*widen;
      const endZoom=mix(1,.96,smooth(camera.aspect,.49,.88));
      zoom=zoomTo=mix(mix(.32,.72,lift)+.26*widen,endZoom,settle);
      aimY=mix(1.38,6.62,lift)+.68*(1-smooth(time,0,.33))-.64*widen-.36*lock;
    }

    function applyAssembly() {
      const time = assembly * sequence.settled;
      openingFx.updateHeroGift(time);
      const front=smooth(time,2.90,4.80);
      openingFx.updateBand(time,front);
      galaxyBase.uCollapse.value=1;
      const baseReveal=smooth(time,4.80,5.72);
      galaxyBase.points.material.uniforms.uReveal.value=baseReveal;
      galaxyBase.points.visible=baseReveal>.0001;
      const corePulse=baseReveal*(1-smooth(time,5.36,6));
      galaxyBase.uCorePulse.value=corePulse;
      galaxyBase.coreFlash.visible=corePulse>.001;
      galaxyBase.coreFlash.material.opacity=corePulse*.46;
      galaxyBase.coreFlash.scale.setScalar(3.2+corePulse*4.4);
      openingFx.uPillar.value=smooth(time,.355,1.13);
      openingFx.pillar.visible=time>.355&&time<1.13;

      const sProg = clamp((time - sequence.crown) / 1.22, 0, 1);
      openingFx.uShock.value = sProg;
      openingFx.shockwave.visible = time > sequence.crown && time < sequence.settled;

      tree.formAlpha.value=.12*smooth(time,3.14,3.78)+.88*smooth(time,3.66,4.8);
      treeBodyGroup.visible=time>3.14;
      treeBodyGroup.scale.set(1,1,1);
      tree.filigree.visible=time>1.4&&time<2.35;
      tree.particles.visible=time>1.4;
      tree.orbit.visible=time>2.9;
      tree.rise.value=time;
      tree.traveling.value=(front-.085)/.915*.85+.015+.315*smooth(time,4.54,4.96);
      const land=smoother((time-4.30)/.50);
      tree.star.root.position.set(0,settings.height+.49+15*(1-land),0);
      const star=smooth(time,4.30,4.48);
      tree.crownPhase.value=land;
      tree.crown.visible=false;
      tree.star.root.visible=true;
      tree.topper.visible=tree.starRings.visible=star>.001;
      tree.topper.scale.setScalar(star);
      tree.halo.visible = star > .001;
      tree.halo.material.opacity = warmGlowAlpha(star * (.30 + .05 * Math.sin(clock.value * 1.9)));
      tree.outerHalo.visible = star > .001;
      tree.outerHalo.material.opacity = warmGlowAlpha(star * (.19 + .035 * Math.sin(clock.value * 1.9)));
      tree.star.glint.visible = star > .001;
      tree.star.glint.material.opacity = warmGlowAlpha(star * .22);
      tree.star.light.intensity = star * 1.75;
      const flash = smooth(time, sequence.crown - .065, sequence.crown + .028)
        * (1 - smooth(time, sequence.crown + .096, sequence.crown + .68));
      tree.burst.visible = flash > .001;
      tree.burst.material.opacity = warmGlowAlpha(flash);
      tree.burst.scale.setScalar(2.14 + flash * 1.76);
      tree.burst.center.set(.5, .5);
      for (const ornament of tree.ornaments) {
        const ice=smooth(time,4.26,4.80);
        ornament.visible = ice > .006;
        ornament.scale.setScalar(Math.max(.001, ice));
      }
      const giftReveal=smooth(time,4.80,5.72);
      groundDecor.visible = giftReveal > .005;
      groundDecor.scale.setScalar(Math.max(.001, giftReveal));
      for (const gift of gifts) {
        gift.root.visible = giftReveal > .005;
        gift.root.scale.setScalar(Math.max(.001, giftReveal));
      }
      tickIgnition(time);
    }

    function syncGreetingState() {
      cardGreeting.classList.toggle('dimmed', photoMode > 0);
    }

    function showTitle(withCue) {
      if (titleShown) return;
      titleShown = true;
      placeTitle();
      stage.classList.add('title-visible');
      syncGreetingState();
      if (withCue) music.cue('title');
    }

    function handOff(zoomGesture = false) {
      if (!opening) return false;
      opening = false;
      zoomTo = zoomGesture ? zoom : Math.max(zoom, .94);
      return true;
    }

    function pickFrontBall() {
      let best = null, bestScore = Infinity;
      const bestWorld = V();
      for (const ball of tree.balls) {
        if (!isVisible(ball.mesh)) continue;
        ball.mesh.getWorldPosition(triggerPoint);
        project.copy(triggerPoint).project(camera);
        if (project.z <= -1 || project.z >= 1) continue;
        const score = project.x * project.x + project.y * project.y + Math.max(0, project.z) * .15;
        if (score < bestScore) {
          bestScore = score;
          best = ball;
          bestWorld.copy(triggerPoint);
        }
      }
      return best ? { ball: best, world: bestWorld } : null;
    }

    const gestureState = {
      holdGesture: '',
      holdSince: 0,
      latched: '',
      lastActionAt: 0,
      tracked: false,
      smoothX: .5,
      smoothScale: .18,
      prevX: .5,
      prevScale: .18,
      lastTime: 0,
      photoSwipeAnchorX: null,
      photoSmoothX: .5,
      lastPhotoSwipeAt: 0,
    };
    const gestureNames = {
      fist: '✊ 握拳 · 万照归树',
      palm: '🖐️ 张掌 · 三层旋转画廊',
      victory: '✌️ 剪刀手 · 树炸星河',
      pinch: '👌 捏合看图 · 左右晃切图',
      move: '👋 平推旋转 · 远近缩放',
    };
    function resetGestureTrack() {
      gestureState.tracked = false;
      gestureState.holdGesture = '';
      gestureState.holdSince = 0;
      gestureState.latched = '';
      gestureState.lastTime = 0;
      gestureState.photoSwipeAnchorX = null;
    }
    function applyGestureInput(info, now = performance.now(), instant = false) {
      if (!info) {
        resetGestureTrack();
        return { photoMode, modalOpen: photoFrame.open, yaw, zoomTo };
      }
      const dt = gestureState.lastTime ? clamp((now - gestureState.lastTime) / 1000, .016, .12) : .034;
      gestureState.lastTime = now;
      const g = info.gesture || 'move';
      if (handGesture) handGesture.setLabel(gestureNames[g] || gestureNames.move);

      if (demo) stopDemo(false);
      if (opening) handOff(false);
      aimTarget = 5.62;

      if (g !== gestureState.holdGesture) {
        gestureState.holdGesture = g;
        gestureState.holdSince = now;
        if (g !== gestureState.latched) gestureState.latched = '';
      }
      const heldMs = instant ? 999 : (now - gestureState.holdSince);
      const cooled = instant || (now - gestureState.lastActionAt >= 650);
      if (g !== 'move' && g !== gestureState.latched && heldMs >= 200 && cooled) {
        gestureState.latched = g;
        gestureState.lastActionAt = now;
        if (g === 'fist') {
          galaxyBurst = false;
          if (photoFrame.open) photoFrame.close();
          if (photoMode !== 0) {
            setPhotoMode(0);
            showToast('✊ 万照归树');
          } else {
            showToast('✊ 已归树');
          }
        } else if (g === 'palm') {
          galaxyBurst = false;
          if (photoFrame.open) photoFrame.close();
          if (photoMode !== 2) {
            setPhotoMode(2);
            showToast('🖐️ 张开手掌 · 三层旋转画廊');
          }
        } else if (g === 'victory') {
          if (photoFrame.open) photoFrame.close();
          galaxyBurst = true;
          if (photoMode !== 1) {
            setPhotoMode(1);
          } else {
            sparks.emit(tree.star.root.getWorldPosition(triggerPoint), 148, 'burst', true);
            music.cue('burst');
          }
          skyFireworks.salvo(yaw);
          showToast('✌️ 剪刀手 · 树炸漫天星河');
        } else if (g === 'pinch') {
          if (photoFrame.open) {
            if (photos.length > 1) stepPhoto(1);
          } else {
            if (photoMode > 0 && burstProgress > .25) {
              const chosen = pickDemoCard();
              if (chosen?.photo) {
                if (chosen.world) openPhotoAt(chosen.photo, chosen.world);
                else showPhoto(chosen.photo, 0, 0);
                music.firstTap();
                showToast('👌 捏合抓取 · 冰晶相框');
              }
            } else {
              const fb = pickFrontBall();
              if (fb?.ball) {
                fb.ball.age = 0;
                sparks.emit(fb.world, 12, 'trail');
                openPhotoAt(fb.ball.photo, fb.world);
                music.firstTap();
                showToast('👌 捏合抓取 · 冰晶相框');
              } else if (photos.length) {
                showPhoto(photos[0], 0, 0);
                showToast('👌 捏合抓取 · 冰晶相框');
              }
            }
            if (photoFrame.open) {
              gestureState.photoSwipeAnchorX = gestureState.photoSmoothX = typeof info.palmX === 'number' ? info.palmX : .5;
              gestureState.lastPhotoSwipeAt = now;
            }
          }
        }
      }

      if (photoFrame.open && photos.length > 1 && typeof info.palmX === 'number' && (g === 'pinch' || g === 'move')) {
        if (gestureState.photoSwipeAnchorX === null) {
          gestureState.photoSwipeAnchorX = gestureState.photoSmoothX = info.palmX;
        } else {
          gestureState.photoSmoothX = instant ? info.palmX : T.MathUtils.damp(gestureState.photoSmoothX, info.palmX, 14, dt);
          const swipeDx = gestureState.photoSmoothX - gestureState.photoSwipeAnchorX;
          if (Math.abs(swipeDx) >= .095 && (instant || now - gestureState.lastPhotoSwipeAt >= 480)) {
            const dir = swipeDx > 0 ? 1 : -1;
            stepPhoto(dir);
            gestureState.lastPhotoSwipeAt = now;
            gestureState.photoSwipeAnchorX = gestureState.photoSmoothX;
            showToast(dir > 0 ? '👌 右晃 · 下一张' : '👌 左晃 · 上一张');
          }
        }
      } else {
        gestureState.photoSwipeAnchorX = null;
      }

      if (typeof info.palmX === 'number' && typeof info.palmScale === 'number' && !photoFrame.open && !demo && !opening && g !== 'pinch') {
        if (!gestureState.tracked) {
          gestureState.tracked = true;
          gestureState.smoothX = gestureState.prevX = info.palmX;
          gestureState.smoothScale = gestureState.prevScale = info.palmScale;
        } else {
          gestureState.smoothX = instant ? info.palmX : T.MathUtils.damp(gestureState.smoothX, info.palmX, 14, dt);
          gestureState.smoothScale = instant ? info.palmScale : T.MathUtils.damp(gestureState.smoothScale, info.palmScale, 11, dt);
          const dx = gestureState.smoothX - gestureState.prevX;
          const ds = gestureState.smoothScale - gestureState.prevScale;
          gestureState.prevX = gestureState.smoothX;
          gestureState.prevScale = gestureState.smoothScale;
          if (Math.abs(dx) > .0016) {
            const stepYaw = -dx * 4.6;
            yaw += stepYaw;
            yawSpeed = clamp(mix(yawSpeed, stepYaw / dt, .45), -3.2, 3.2);
            activity();
          }
          if (Math.abs(ds) > .0018) {
            zoomTo = clamp(zoomTo * Math.exp(-ds * 4.8), .62, 1.71);
            activity();
          }
        }
      } else {
        gestureState.tracked = false;
      }
      return { photoMode, modalOpen: photoFrame.open, photoIndex: currentPhotoIndex, yaw, zoomTo };
    }
    const handGesture = createHandGestureController({
      onFrame: (info, now) => applyGestureInput(info, now, false),
      onStop: resetGestureTrack,
    });
    gestureStartHook = () => {
      if (demo) stopDemo(false);
      handGesture.start();
    };
    gestureStopHook = () => handGesture.stop();
    window.__testGesture = input => {
      if (!input) return applyGestureInput(null, performance.now(), true);
      const parsed = Array.isArray(input) ? classifyHand(input) : input;
      return applyGestureInput(parsed, performance.now(), true);
    };

    function pickDemoCard() {
      if (photoGalaxy.group.visible && photoGalaxy.cards.length) {
        let best = null, bestScore = Infinity;
        const bestWorld = V();
        for (const card of photoGalaxy.cards) {
          if (card.alpha <= .58) continue;
          photoGalaxy.group.localToWorld(triggerPoint.copy(card.position));
          project.copy(triggerPoint).project(camera);
          if (Math.abs(project.x) >= .58 || Math.abs(project.y) >= .46 || project.z <= -1 || project.z >= 1) continue;
          const score = project.x * project.x + project.y * project.y + Math.max(0, project.z) * .12 - card.alpha * .15;
          if (score < bestScore) {
            bestScore = score;
            best = card;
            bestWorld.copy(triggerPoint);
          }
        }
        if (best) return { photo: best.photo, world: bestWorld };
      }
      return photos.length ? { photo: photos[0], world: null } : null;
    }

    const carouselOrbitCurve = u => {
      const t = clamp(u, 0, 1);
      const a = 4.4 / 5.2, b = 0.8 / 5.2, v0 = 1 / (a + b * .5);
      if (t <= a) return v0 * t;
      const w = (t - a) / b;
      return v0 * (a + b * (w - .5 * w * w));
    };

    function closeDemoPhoto() {
      if (!photoFrame.open) return;
      demoClosingPhoto = true;
      photoFrame.close();
    }

    function stopDemo(closeModal = false) {
      if (!demo) return;
      const hadPhoto = demo.openedPhoto;
      demo = null;
      stage.classList.remove('demo-mode');
      yawSpeed = pitchSpeed = 0;
      auto = 0;
      zoomTo = clamp(zoom, .62, 1.71);
      activity();
      if (closeModal && hadPhoto) closeDemoPhoto();
    }

    function startDemo() {
      if (contextLost || canvas.hidden) return;
      if (cardStudio.open) cardStudio.close();
      if (handGesture.isActive()) handGesture.stop(true);
      closeDemoPhoto();
      replay();
      photoGalaxy.load();
      stage.classList.add('demo-mode');
      hovering = -1;
      canvas.style.cursor = '';
      demo = {
        started: false,
        postSettle: 0,
        t: 7.2,
        openedPhoto: false,
        fired: {
          gift0:false, gift1:false, gift2:false, gift3:false,
          mode1: false, mode2: false,
          modalOpen: false, modalFlip: false, modalClose: false,
          mode0: false,
          fwEnd1: false, fwEnd2: false,
        },
      };
    }

    function tickDemo(dt) {
      if (!demo) return;
      if (!demo.started) {
        if (!opening) {
          demo.postSettle += dt;
          if (!titleShown && demo.postSettle >= .35) showTitle(true);
          if ((titleShown && demo.postSettle >= .18) || demo.postSettle >= .90) {
            demo.started = true;
            demo.t = 7.2;
          }
        }
        return;
      }
      demo.t += dt;
      const orbitTime=demo.t-7.2;
      const cur=14.7+(orbitTime-3.6);
      let tYaw = yaw, tPitch = pitch, tZoom = zoom, tAimY = aimY;
      if (orbitTime<3.6) {
        const u=clamp(orbitTime/3.6,0,1);
        const dip=smooth(u,0,.51)*(1-smooth(u,.51,1));
        tYaw=mix(.12,1.08,smooth(u,0,1));
        tPitch=mix(.138,.165,smooth(u,0,1))-.043*dip;
        tZoom=mix(mix(1,.96,smooth(camera.aspect,.49,.88)),.90,smooth(u,0,1))-.077*dip;
        tAimY=5.62-.96*dip;
        for(const [index,delay] of [[0,.12],[2,.46],[1,.80],[3,1.14]]){
          const key='gift'+index;
          if(orbitTime>=delay&&!demo.fired[key]&&gifts[index]){
            demo.fired[key]=true;
            gifts[index].open=true;
            gifts[index].boost=.54;
          }
        }
      } else if (cur < 19.7) {
        if (!demo.fired.mode1) {
          demo.fired.mode1 = true;
          setPhotoMode(1);
        }
        const u4 = clamp((cur - 14.7) / 5.0, 0, 1);
        tYaw = mix(1.08, 1.92, u4);
        if (cur < 16.1) {
          const uA = smooth(cur, 14.7, 16.1);
          tZoom = mix(.90, 1.04, uA);
          tPitch = mix(.165, .145, uA);
        } else {
          const uB = smooth(cur, 16.1, 19.7);
          tZoom = mix(1.04, .75, uB);
          tPitch = mix(.145, .06, uB);
        }
        tAimY = 5.62;
      } else if (cur < 24.9) {
        if (!demo.fired.mode2) {
          demo.fired.mode2 = true;
          setPhotoMode(2);
        }
        const u5 = clamp((cur - 19.7) / 5.2, 0, 1);
        const uPull = smooth(cur, 19.7, 21.2);
        tYaw = mix(1.92, 3.55, carouselOrbitCurve(u5));
        tPitch = mix(.06, .19, uPull);
        tZoom = mix(.75, 1.04, uPull);
        tAimY = 5.62;
      } else {
        if (!demo.fired.mode0) {
          demo.fired.mode0 = true;
          closeDemoPhoto();
          demo.openedPhoto = false;
          setPhotoMode(0);
        }
        const u7A = smooth(cur, 24.9, 27.4);
        const u7B = smooth(cur, 27.4, 29.9);
        const s7 = smoother(clamp((cur - 24.9) / 5.0, 0, 1));
        tYaw = mix(3.55, 4.35, s7);
        tPitch = mix(.19, .56, u7A) + .02 * u7B;
        tZoom = mix(1.04, 1.24, u7A) + .04 * u7B;
        tAimY = mix(5.62, 5.05, u7A);
        if (cur >= 25.8 && !demo.fired.fwEnd1) {
          demo.fired.fwEnd1 = true;
          skyFireworks.salvo(yaw);
          openingFx.triggerFinale();
        }
        if (cur >= 28.0 && !demo.fired.fwEnd2) {
          demo.fired.fwEnd2 = true;
          skyFireworks.salvo(yaw + .25);
        }
      }
      const smoothRate = 7.5;
      yaw = T.MathUtils.damp(yaw, tYaw, smoothRate, dt);
      pitch = clamp(T.MathUtils.damp(pitch, tPitch, smoothRate, dt), -.097, .79);
      zoom = zoomTo = clamp(T.MathUtils.damp(zoom, tZoom, smoothRate, dt), .62, 1.71);
      aimY = clamp(T.MathUtils.damp(aimY, tAimY, smoothRate, dt), 1.50, 7.12);
      if (cur >= 29.9 && burstProgress === 0) {
        aimTarget = aimY;
        stopDemo(false);
      }
    }

    function replay() {
      stop();
      music.firstTap();
      photoMode = 0;
      aimTarget = 5.62;
      replayAfterBurst = pendingOutletFlash = false;
      burstProgress = carouselMix = galaxyBurstMix = 0;
      galaxyBurst = false;
      beatBass = beatSparkle = 0;
      audioBeat.value = 0;
      decor.value = 1;
      glowPhase.value = 0;
      tree.particles.material.uniforms.uScatter.value = 0;
      tree.particles.material.uniforms.uGalaxyBurst.value = 0;
      codeTexture.style.setProperty('--code-fade', '1');
      photoGalaxy.reset();
      stage.classList.remove('title-visible');
      titleShown=false;
      syncGreetingState();
      quietSince=null;
      selected = hovering = -1;
      auto=0;
      elapsed=0;
      clock.value=0;
      pointerWorld.value.w=0;
      sparks.clear();
      skyFireworks.reset();
      skyFireworks.titleFade.value=0;
      openingFx.resetFinale();
      opening = true;
      assembly = 0;
      code.reset(false);
      openingPose();
      applyAssembly();
      cameraPose();
      for (const [i, gift] of gifts.entries()) {
        gift.progress = gift.boost = gift.hover = 0;
        gift.open = false;
        tickGift(gift,false,0,0,sparks,0);
        floor.material.uniforms.uGiftPose.value[i].set(gift.spec.turn, 0, 0);
      }
      for (const ornament of [...tree.balls, tree.star]) {
        ornament.age = Infinity;
        ornament.hover = 0;
      }
      tickDecorations(0, 0);
      floor.forceUpdate=true;
      activity();
      schedule();
    }

    function size() {
      const previousWidth = width, previousHeight = height;
      width = stage.clientWidth;
      height = stage.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.fov = mix(51, 39, clamp((camera.aspect - .48) / .68, 0, 1));
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8] -= .20*smooth(camera.aspect,.91,1.57);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const lens = Math.tan(T.MathUtils.degToRad(camera.fov) / 2);
      const verticalRoom = 10.82 + (width > height ? .43 * (1 - smooth(height, 390, 605)) : 0);
      framing = Math.max(verticalRoom / lens, 5.89 / (lens * camera.aspect) + 2.19);
      if (width !== previousWidth || height !== previousHeight) {
        const phoneLayout = mobile ? 1 - smooth(camera.aspect, .60, .82) : 0;
        const floorGifts = floor.material.uniforms.uGifts.value;
        for (const [i, gift] of gifts.entries()) {
          const { spec, root } = gift;
          if (!spec.phone) continue;
          root.position.x = mix(spec.x, spec.phone[0], phoneLayout);
          root.position.z = mix(spec.z, spec.phone[1], phoneLayout);
          floorGifts[i].x = root.position.x;
          floorGifts[i].y = root.position.z;
        }
        floor.forceUpdate = true;
        code.size();
        measureTitle();
      }
      const maxDpr = window.__RECORD_4K ? 2 : [.89, 1.33, 1.85][quality.level];
      const maxPixels = window.__RECORD_4K ? 8500000 : [740000, 1670000, 2900000][quality.level];
      const density = Math.min(devicePixelRatio || 1, maxDpr, Math.sqrt(maxPixels / (width * height)));
      const pixelChanged = pixel.value !== density;
      const dimChanged = width !== previousWidth || height !== previousHeight;
      if (pixelChanged) renderer.setPixelRatio(density);
      if (dimChanged) renderer.setSize(width, height, false);
      pixel.value = density;
      renderer.getDrawingBufferSize(drawBuf);
      bloom?.resize(Math.max(1, drawBuf.x), Math.max(1, drawBuf.y));
      const fraction = [ .48, .72, 1 ][quality.level];
      tree.particles.geometry.setDrawRange(0, Math.floor(settings.treeParticles * fraction));
      for (const layer of [snow, stars, tree.orbit, galaxyBase.points]) {
        layer.geometry.setDrawRange(0, Math.floor(layer.geometry.attributes.position.count * fraction));
      }
      if (opening) openingPose();
      cameraPose();
      if (initialized && !canvas.hidden && !contextLost && (pixelChanged || dimChanged)) renderScene();
    }

    function cameraPose() {
      aim.set(0, aimY, 0);
      const radius = framing * zoom * (1 + smooth(burstProgress, 0, .88) * (mobile ? .42 : .17));
      pitch = Math.max(pitch, Math.asin(clamp((1.14 - aim.y) / radius, -1, 0)));
      const h = Math.cos(pitch) * radius;
      camera.position.set(Math.sin(yaw) * h, aim.y + Math.sin(pitch) * radius, Math.cos(yaw) * h);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    }

    function measureTitle() {
      titleWidth = heroTitle.offsetWidth;
      titleHeight = heroTitle.offsetHeight;
      const r=heroTitle.getBoundingClientRect(), view=stage.getBoundingClientRect();
      if(view.width>0 && view.height>0)skyFireworks.titleBox.set(
        (2*(r.left-view.left)+r.width)/view.width-1,1-(2*(r.top-view.top)+r.height)/view.height,
        r.width/view.width,r.height/view.height);
      const edges = getComputedStyle(stage);
      safeTop = Number.parseFloat(edges.scrollPaddingTop) || 0;
      safeLeft = Number.parseFloat(edges.scrollPaddingLeft) || 0;
      safeRight = Number.parseFloat(edges.scrollPaddingRight) || 0;
    }

    function placeTitle() {
      heroTitle.style.setProperty('--title-opacity', '1');
    }

    function localPoint(x, y) {
      const rect = canvas.getBoundingClientRect();
      ndc.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
      raycaster.setFromCamera(ndc, camera);
    }

    function occluded(distance) {
      raycaster.far = Math.max(0, distance - .014);
      obstructions.length = 0;
      raycaster.intersectObjects(blockers, false, obstructions);
      const blocked = obstructions.some(hit => isVisible(hit.object)) || branchBlocks(raycaster);
      raycaster.far = Infinity;
      return blocked;
    }

    function rayTarget() {
      hits.length = 0;
      raycaster.intersectObjects(targets, false, hits);
      const starHit = hits.find(hit => hit.object.userData.interactive === starId && isVisible(hit.object));
      if (starHit && (burstProgress > .35 || !occluded(starHit.distance))) return starId;
      if (burstProgress > .35) {
        const hit = burstProgress > .6 && photoGalaxy.pick(raycaster);
        return hit ? interactives.length + hit.card.index : -1;
      }
      const nearest = hits.find(hit => isVisible(hit.object));
      if (!nearest) return -1;
      return occluded(nearest.distance) ? -2 : nearest.object.userData.interactive;
    }

    function targetCenter(target, out) {
      if (target.kind === 'gift') {
        return out.copy(target.item.root.position).addScaledVector(unitY, target.item.height * .70);
      }
      return target.meshes[0].getWorldPosition(out);
    }

    function pick(x, y, touch) {
      localPoint(x, y);
      const direct = rayTarget();
      if (direct !== -1 || !touch) return Math.max(-1, direct);
      const startX = ndc.x, startY = ndc.y;
      let best = -1, bestDistance = Infinity;
      for (const [i, target] of interactives.entries()) {
        if ((burstProgress > .35 && i !== starId) || !isVisible(target.meshes[0])) continue;
        targetCenter(target, interactionPoint);
        project.copy(interactionPoint).project(camera);
        if (Math.abs(project.x) > 1 || Math.abs(project.y) > 1 || Math.abs(project.z) > 1) continue;
        const distance = ((project.x - startX) * width / 2) ** 2 + ((project.y - startY) * height / 2) ** 2;
        const pad = settings.touchRadius + (target.kind === 'star' ? 15 : target.kind === 'ball' ? 8 : 0);
        if (distance >= Math.min(bestDistance, pad * pad)) continue;
        raycaster.setFromCamera(ndc, camera);
        if (burstProgress <= .35 && occluded(camera.position.distanceTo(interactionPoint) - .10)) continue;
        pickScreen.set(project.x, project.y);
        raycaster.setFromCamera(pickScreen, camera);
        if (rayTarget() !== i) continue;
        best = i;
        bestDistance = distance;
      }
      return best;
    }

    function interactInAir(x, y, ring = false) {
      localPoint(x, y);
      if (ring && raycaster.ray.intersectPlane(floorPlane, hitPoint) && hitPoint.lengthSq() < 420) {
        sparks.emit(hitPoint, 42, 'ring');
        return;
      }
      camera.getWorldDirection(normal);
      touchPlane.setFromNormalAndCoplanarPoint(normal, aim);
      if (!raycaster.ray.intersectPlane(touchPlane, hitPoint)) return;
      pointerWorld.value.set(hitPoint.x, hitPoint.y, hitPoint.z, 1);
      const now = performance.now();
      if (ring || now - trailAt > 33) {
        trailAt = now;
        sparks.emit(hitPoint, ring ? 35 : 3, ring ? 'ring' : 'trail');
      }
    }

    function activity() { lastInput = performance.now(); }
    function clearLong() { clearTimeout(longTimer); longTimer = 0; }
    function openPhotoAt(photo, position) {
      project.copy(position).project(camera);
      const fromScale = clamp(2.4 / Math.max(4, camera.position.distanceTo(position)), .14, .32);
      showPhoto(photo, clamp(project.x, -1, 1) * width / 2, -clamp(project.y, -1, 1) * height / 2, fromScale);
    }

    function flashOutlets(openingCloud) {
      for (const ball of tree.balls) {
        ball.age = 0;
        ball.mesh.getWorldPosition(triggerPoint);
        sparks.emit(triggerPoint, openingCloud ? 16 : 10, 'trail');
      }
    }

    function setPhotoMode(nextMode) {
      replayAfterBurst = false;
      photoMode = ((nextMode % 3) + 3) % 3;
      if (photoMode === 0) galaxyBurst = false;
      tree.star.age = 0;
      if (photoMode > 0) gifts.forEach(gift => { gift.open = false; });
      photoGalaxy.load();
      sparks.emit(tree.star.root.getWorldPosition(triggerPoint), photoMode === 1 ? 112 : 76, 'burst', true);
      if (photoMode === 1) {
        music.cue('burst');
        if (photoGalaxy.ready) {
          pendingOutletFlash = false;
          flashOutlets(true);
        } else {
          pendingOutletFlash = true;
        }
      } else if (photoMode === 2) {
        pendingOutletFlash = false;
        music.cue('carousel');
      } else {
        pendingOutletFlash = false;
        music.cue('gather');
        flashOutlets(false);
      }
      syncGreetingState();
      activity();
      music.firstTap();
    }

    function trigger(id) {
      if (id >= interactives.length) {
        const card = photoGalaxy.cards[id - interactives.length];
        if (card && burstProgress > .6) {
          photoGalaxy.group.localToWorld(triggerPoint.copy(card.position));
          openPhotoAt(card.photo, triggerPoint);
          music.firstTap();
        }
        return;
      }
      const target = interactives[id];
      if (!target) return;
      selected = id;
      const { kind, item } = target;
      if (kind === 'gift') { item.open = !item.open; return; }
      item.age = 0;
      if (kind === 'ball') {
        item.mesh.getWorldPosition(triggerPoint);
        sparks.emit(triggerPoint, 9, 'trail');
        openPhotoAt(item.photo, triggerPoint);
      } else if (kind === 'star') {
        setPhotoMode((photoMode + 1) % 3);
      }
    }

    function tickDecorations(dt, time) {
      for (const [i, ball] of tree.balls.entries()) {
        ball.age += dt;
        ball.hover = T.MathUtils.damp(ball.hover, hovering === gifts.length + i ? 1 : 0, 12, dt);
        const phase = clamp(ball.age / 1.12, 0, 1);
        const energy = Math.sin(Math.PI * phase) * (1 - phase * .59);
        const sweepTime = ((time + i * 1.69) % 8.7) / .88;
        const idleFlash = assembly === 1
          ? smooth(sweepTime, 0, .23) * (1 - smooth(sweepTime, .32, 1)) : 0;
        const tapFlash = 1 - smooth(ball.age, .07, .39);
        const anchor = ball.mesh.parent.position;
        const front = smooth((anchor.x * camera.position.x + anchor.z * camera.position.z)
          / Math.max(.01, Math.hypot(anchor.x, anchor.z) * Math.hypot(camera.position.x, camera.position.z)), -.25, .84);
        const glimmer = idleFlash * mix(.63, 1, front);
        const drift = Math.sin(time * (.74 + i * .05) + i * 1.63);
        ball.mesh.position.y = ball.y + drift * .084;
        ball.mesh.rotation.y = ball.yaw + drift * .29;
        ball.mesh.position.y += Math.sin(TAU * phase) * (1 - phase) ** 2 * .37;
        ball.mesh.rotation.y += energy * 1.75;
        ball.sweep.value = tapFlash > 0 ? clamp(ball.age / .34, 0, 1) : Math.min(1, sweepTime);
        ball.shine.value = glimmer * .81 + tapFlash * 1.08;
        ball.edge.opacity = .41 + .15 * ball.hover + .12 * glimmer + .25 * tapFlash;
        ball.mesh.material.emissiveIntensity = .37 + .17 * front + .18 * ball.hover + .22 * energy + tapFlash * .45 + beatSparkle * .32;
        ball.core.material.opacity = .26 + .09 * front + .09 * ball.hover + .11 * glimmer + .22 * tapFlash + beatSparkle * .14;
        const sparkle = idleFlash ** 1.75 * mix(.29, .55, front) + tapFlash * .48;
        ball.glint.visible = sparkle > .01;
        if (ball.glint.visible) {
          ball.glint.position.copy(ball.mesh.worldToLocal(normal.copy(camera.position))).normalize().multiplyScalar(1.09);
          ball.glint.position.x += (ball.sweep.value - .5) * .64;
          ball.glint.material.opacity = Math.min(.72, sparkle);
        }
      }
      const star = tree.star;
      star.age += dt;
      star.hover = T.MathUtils.damp(star.hover, hovering === starId ? 1 : 0, 10, dt);
      const beacon = .5 + .5 * Math.sin(time * 2.15);
      const shimmer = .5 + .5 * Math.sin(time * 3.6 + 1.1);
      star.root.scale.setScalar(1 + .028 * beacon + .042 * beatBass + star.hover * .14 + burstProgress * (.06 + .048 * Math.sin(time * 2.4)));
      const wave = clamp(star.age / 1.52, 0, 1);
      const flare = smooth(wave, 0, .10) * (1 - smooth(wave, .13, 1));
      star.material.emissiveIntensity = (.46 + .18 * beacon + .26 * beatBass + star.hover * .56 + flare * 1.25) * settings.warmGlowGain;
      for (const mesh of star.glintTargets) mesh.children[0].material.opacity = warmGlowAlpha(.34 + .12 * beacon + .14 * beatSparkle + star.hover * .34 + flare * .24);
      if (assembly*sequence.settled >= 4.8) {
        tree.halo.material.opacity = warmGlowAlpha(.30 + .08 * beacon + .10 * beatBass + .12 * star.hover + .18 * flare);
        tree.halo.scale.setScalar(3.55 + .42 * beacon + .48 * beatBass + .48 * star.hover + .78 * flare);
        tree.outerHalo.material.opacity = warmGlowAlpha(.19 + .07 * beacon + .09 * beatBass + .10 * star.hover + .16 * flare);
        tree.outerHalo.scale.setScalar(5.85 + .78 * beacon + .86 * beatBass + .92 * star.hover + 1.45 * flare);
        star.glint.material.opacity = warmGlowAlpha(.22 + .09 * shimmer + .11 * beatSparkle + .12 * star.hover + .22 * flare);
        star.glint.scale.setScalar(2.15 + .30 * shimmer + .36 * beatSparkle + .38 * star.hover + .74 * flare);
        star.light.intensity = 1.85 + .60 * beacon + .85 * beatBass + 1.15 * star.hover + 2.1 * flare;
      }
      const idleRay = smooth(assembly*sequence.settled,4.86,5.42)*(.22 + .13 * beacon + .18 * beatSparkle + .30 * star.hover + .08 * burstProgress);
      const rayStrength = Math.min(1.10, idleRay + flare * .86);
      star.rays.visible = rayStrength > .002;
      if (star.rays.visible) {
        rayOrientation.copy(tree.topper.quaternion).invert();
        star.rays.position.copy(camera.position).sub(star.root.position).normalize().multiplyScalar(.34).applyQuaternion(rayOrientation);
      }
      const burstScale = flare > .002 ? mix(.84, 1.26, smooth(wave, 0, .38)) : (.84 + .12 * beacon + .18 * star.hover);
      star.rays.scale.setScalar(burstScale);
      star.rays.material.uniforms.uPower.value = rayStrength * .84 * settings.warmGlowGain;
      star.rays.userData.center.material.opacity = warmGlowAlpha(Math.min(.48, idleRay * .20 + flare * .34));
      if (tree.starRings.visible) {
        tree.starRings.scale.setScalar(smooth(assembly*sequence.settled,4.30,4.48)*(1 + .035 * beatBass + .04 * star.hover));
        for (const item of tree.starRingItems) {
          item.group.rotation.y += dt * item.speed;
          item.group.rotation.z += dt * item.speed * .35;
        }
      }
    }

    function tickTreeLight(time) {
      const phase = smooth(tree.traveling.value, -.10, .27);
      footLight.intensity = mix(.40, 3.5, phase);
      floor.material.uniforms.uFootPower.value = footLight.intensity * decor.value;
      canopyLight.intensity = mix(.27, 4.1, smooth(tree.traveling.value, .23, .65));
      const ribbon = tree.ribbon;
      const flow = -.09 + (time % 17.6) / 13.85;
      ribbon.flow.value = flow;
      const front = clamp(flow, 0, 1);
      ribbonPoint(front, 0, ribbon.light.position);
      ribbon.light.position.x *= .91;
      ribbon.light.position.z *= .91;
      const edge = smooth(flow, 0, .063) * (1 - smooth(flow, .94, 1.03));
      ribbon.light.intensity = edge * smooth(tree.traveling.value, front * .85 + .02, front * .85 + .18) * .46 * settings.warmGlowGain;
    }
    function distanceBetweenFingers() {
      const [a, b] = contacts.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    listen(canvas, 'pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (contacts.has(event.pointerId)) return;
      if (demo) stopDemo(false);
      aimTarget = 5.62;
      const touch = event.pointerType !== 'mouse';
      if (contacts.size && [...contacts.values()].some(contact => contact.touch !== touch)) return;
      activity();
      const interrupted = handOff();
      const reframe = interrupted || Math.abs(aimY - 5.62) > .08;
      const point = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
        touch, timestamp: performance.now(), long: false,
        handOffTarget: reframe && !contacts.size ? pick(event.clientX, event.clientY, touch) : null };
      contacts.set(event.pointerId, point);
      canvas.setPointerCapture(event.pointerId);
      if (touch) hovering = -1;
      yawSpeed = pitchSpeed = 0;
      if (contacts.size > 1) {
        clearLong();
        contactMode = 'pinch';
        if (reframe) zoomTo = zoom;
        pinchDistance = Math.max(15, distanceBetweenFingers());
        return;
      }
      contactMode = 'press';
      if (!touch) return;
      const id = point.handOffTarget ?? pick(point.x, point.y, true);
      if (id < 0 || id >= gifts.length) return;
      longTimer = setTimeout(() => {
        if (contactMode !== 'press' || contacts.get(event.pointerId) !== point) return;
        selected = id;
        point.long = true;
        const gift = gifts[id];
        gift.open = true;
        gift.boost = 1;
        sparks.emit(V(gift.root.position.x, gift.height + .8, gift.root.position.z), 84, 'burst');
      }, settings.longPress);
    });

    listen(canvas, 'pointermove', event => {
      activity();
      const x = event.clientX, y = event.clientY;
      const point = contacts.get(event.pointerId);
      if (!point) {
        if (demo || opening || contacts.size || event.pointerType === 'touch') return;
        interactInAir(x, y);
        const now = performance.now();
        if (now - lastHover < 28) return;
        lastHover = now;
        hovering = pick(x, y, false);
        canvas.style.cursor = hovering >= 0 ? 'pointer' : '';
        return;
      }
      const dx = x - point.x, dy = y - point.y;
      const now = performance.now(), step = Math.max(.008, (now - point.timestamp) / 1000);
      point.x = x; point.y = y; point.timestamp = now;
      if (contactMode === 'pinch') {
        if (contacts.size === 2) {
          const span = Math.max(15, distanceBetweenFingers());
          zoomTo = clamp(zoomTo * pinchDistance / span, .62, 1.71);
          pinchDistance = span;
        }
        return;
      }
      if (contactMode === 'press' && Math.hypot(x - point.startX, y - point.startY) > settings.dragThreshold) {
        contactMode = 'drag';
        hovering = -1;
        clearLong();
      }
      if (contactMode !== 'drag') return;
      const xMove = -dx * (point.touch ? .0115 : .0073);
      const yMove = dy * .005;
      yaw += xMove;
      pitch = clamp(pitch + yMove, -.097, .79);
      cameraPose();
      yawSpeed = clamp(mix(yawSpeed, xMove / step, .56), -3.5, 3.5);
      pitchSpeed = clamp(mix(pitchSpeed, yMove / step, .52), -1.7, 1.7);
      interactInAir(x, y);
    });

    function release(event, cancelled) {
      const point = contacts.get(event.pointerId);
      if (!point) return;
      const now = performance.now();
      activity();
      clearLong();
      const tapped = !cancelled && contacts.size === 1 && contactMode === 'press' && !point.long
        && Math.hypot(event.clientX - point.startX, event.clientY - point.startY) <= settings.dragThreshold;
      if (tapped) {
        const id = point.handOffTarget ?? pick(event.clientX, event.clientY, point.touch);
        trigger(id);
        if (id < 0) interactInAir(event.clientX, event.clientY, true);
      }
      if (cancelled || now - point.timestamp > 85) yawSpeed = pitchSpeed = 0;
      contacts.delete(event.pointerId);
      if (!contacts.size) contactMode = '';
      else if (contacts.size >= 2) pinchDistance = Math.max(15, distanceBetweenFingers());
    }

    listen(canvas, 'pointerup', event => release(event, false));
    listen(canvas, 'pointercancel', event => release(event, true));
    listen(canvas, 'lostpointercapture', event => release(event, true));
    listen(canvas, 'pointerleave', () => { hovering = -1; canvas.style.cursor = ''; });
    listen(canvas, 'wheel', event => {
      event.preventDefault();
      if (demo) stopDemo(false);
      aimTarget = 5.62;
      activity();
      handOff(true);
      hovering = -1;
      canvas.style.cursor = '';
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
      zoomTo = clamp(zoomTo * Math.exp(clamp(delta, -400, 400) * .00125), .62, 1.71);
    }, { passive: false });
    listen(canvas, 'contextmenu', event => event.preventDefault());
    listen(canvas, 'keydown', event => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Escape', 'Enter', ' '].includes(event.key)) handOff();
      switch (event.key) {
        case 'ArrowLeft': yaw += .205; break;
        case 'ArrowRight': yaw -= .205; break;
        case 'ArrowUp': pitch = clamp(pitch + .09, -.097, .79); break;
        case 'ArrowDown': pitch = clamp(pitch - .09, -.097, .79); break;
        case '+': case '=': zoomTo = clamp(zoomTo * .88, .62, 1.71); break;
        case '-': zoomTo = clamp(zoomTo / .88, .62, 1.71); break;
        case 'Escape':
          selected = hovering = -1;
          gifts.forEach(gift => { gift.open = false; });
          break;
        case ' ':
        case 'Enter': {
          const next = burstProgress > .35 ? starId : (selected + 1) % interactives.length;
          if (next !== starId) {
            targetCenter(interactives[next], interactionPoint);
            yaw = Math.atan2(interactionPoint.x, interactionPoint.z);
            cameraPose();
          }
          trigger(next);
          break;
        }
        default: return;
      }
      music.firstTap();
      activity();
      event.preventDefault();
    });

    function renderScene() {
      floor.updateReflection(renderer, scene, camera, !!demo);
      if (bloom && !mobile && quality.level === 2 && bloomEnabled) {
        camera.layers.disable(3);
        bloom.render(scene, camera, mix(.38, .22, burstProgress));
        camera.layers.enable(3);
        if (photoGalaxy.group.visible) {
          const prevAutoClear = renderer.autoClear;
          const prevMask = camera.layers.mask;
          try {
            renderer.autoClear = false;
            camera.layers.set(3);
            renderer.render(scene, camera);
          } finally {
            camera.layers.mask = prevMask;
            renderer.autoClear = prevAutoClear;
          }
        }
      } else {
        renderer.render(scene, camera);
      }
    }
    renderSnapshotHook = () => { if (!contextLost && !canvas.hidden) renderScene(); };
    measureTitleHook = () => {
      measureTitle();
      if (titleShown) placeTitle();
    };
    applyPhotosHook = async (nextList, isCustom) => {
      await photoGalaxy.rebuild(nextList);
      if (isCustom && !opening && photoMode === 0) setPhotoMode(1);
    };

    function animate() {
      frame = 0;
      if (document.hidden || contextLost) return;
      const now = performance.now();
      const raw = lastFrame ? (now - lastFrame) / 1000 : .016;
      if (lastFrame && quality.level === 0 && raw < .028) {
        frame = requestAnimationFrame(animate);
        return;
      }
      lastFrame = now;
      const dt = clamp(raw, .001, .08);
      const movement = 1;
      elapsed += dt;
      clock.value = elapsed * movement;
      const time = clock.value;
      if (opening && !demo && quality.level > 0) {
        if (raw > .19) {
          slowFrames++;
          slowestFrame = Math.max(slowestFrame, raw);
        } else {
          slowFrames = 0;
          slowestFrame = 0;
        }
        if (slowFrames >= 3) {
          quality.level = slowestFrame > .36 ? 0 : quality.level - 1;
          slowFrames = 0;
          slowestFrame = 0;
          size();
        }
      }
      if (assembly < 1) {
        const before = assembly * sequence.settled;
        const advance = raw / (opening ? settings.openingSeconds : 1.45);
        assembly = Math.min(1, assembly + advance);
        applyAssembly();
        const current = assembly * sequence.settled;
        if(current>=4.97&&!titleShown)showTitle(true);
        if (before < sequence.foot && current >= sequence.foot) {
          code.start();
          music.cue('foot');
        }
        if (before < sequence.crown && current >= sequence.crown) {
          tree.star.age=0;
          music.cue('crown');
          skyFireworks.salvo(yaw);
        }
      }
      if (!preloadedGalaxy && assembly === 1) {
        preloadedGalaxy = true;
        if (window.requestIdleCallback) requestIdleCallback(photoGalaxy.load, { timeout: 900 });
        else setTimeout(photoGalaxy.load, 0);
      }
      const audio = music.pulse();
      beatBass = T.MathUtils.damp(beatBass, audio.bass, audio.bass > beatBass ? 16 : 6.5, dt);
      beatSparkle = T.MathUtils.damp(beatSparkle, audio.sparkle, audio.sparkle > beatSparkle ? 18 : 7.5, dt);
      audioBeat.value = beatBass * .62 + beatSparkle * .38;
      const burstTarget = photoMode > 0 && photoGalaxy.ready ? 1 : 0;
      if (burstTarget && pendingOutletFlash) {
        pendingOutletFlash = false;
        flashOutlets(true);
      }
      const burstDuration = burstTarget ? 1.64 : 1.32;
      const burstStep = dt / burstDuration;
      if (!burstTarget && burstProgress > .13 && burstProgress - burstStep <= .13) flashOutlets(false);
      burstProgress = burstTarget ? Math.min(1, burstProgress + burstStep) : Math.max(0, burstProgress - burstStep);
      if (photoMode > 0) {
        const carouselStep = dt / 1.12;
        carouselMix = photoMode === 2 ? Math.min(1, carouselMix + carouselStep) : Math.max(0, carouselMix - carouselStep);
      } else if (burstProgress === 0) {
        carouselMix = 0;
      }
      const gStep = dt / (galaxyBurst ? 1.45 : 1.35);
      galaxyBurstMix = galaxyBurst ? Math.min(1, galaxyBurstMix + gStep) : Math.max(0, galaxyBurstMix - gStep);
      const gCurve = 1 - (1 - galaxyBurstMix) ** 3;
      glowPhase.value = Math.max(smooth(burstProgress, 0, 1), gCurve);
      decor.value = mix(mix(1, .30, smooth(burstProgress, .02, .52)), .03, smooth(galaxyBurstMix, .02, .45));
      codeTexture.style.setProperty('--code-fade', mix(1, .26, smooth(burstProgress, .04, .48)).toFixed(3));
      tree.particles.material.uniforms.uScatter.value = 1 - (1 - burstProgress) ** 3;
      tree.particles.material.uniforms.uGalaxyBurst.value = gCurve;
      if (replayAfterBurst && burstProgress === 0) {
        replay();
        return;
      }
      if (opening) {
        openingPose();
        if (assembly >= 1) { opening = false; activity(); }
      } else if (demo) {
        yawSpeed = pitchSpeed = 0;
      } else if (!contacts.size && !photoFrame.open) {
        yaw += yawSpeed * dt;
        pitch = clamp(pitch + pitchSpeed * dt, -.097, .79);
        yawSpeed *= Math.exp(-dt * 5.5);
        pitchSpeed *= Math.exp(-dt * 7);
      }
      if (demo) tickDemo(dt);
      const busy = !!demo || opening || burstProgress > 0 || photoFrame.open || contacts.size || hovering >= 0 || gifts.some(gift => gift.open || gift.progress > .04);
      const rotate = !busy && !reducedMotion.matches && now - lastInput > settings.idleDelay;
      auto = demo ? 0 : T.MathUtils.damp(auto, rotate ? settings.autoSpeed : 0, rotate ? 1.3 : 12, dt);
      if (!busy) yaw += auto * dt;
      zoom = demo ? zoomTo : T.MathUtils.damp(zoom, zoomTo, 11, dt);
      if (!opening && !demo) aimY = T.MathUtils.damp(aimY, aimTarget, 4.3, dt);
      if (!titleShown && assembly === 1 && Math.abs(aimY - 5.62) < .15) {
        quietSince ??= now;
        if (now - quietSince >= sequence.pause * 1000) showTitle(true);
      }
      code.step(raw);
      cameraPose();
      if (titleShown) placeTitle();
      pointerWorld.value.w *= Math.exp(-dt * 4.7);
      tickFlakes(time, camera, pointerWorld.value);
      tree.topper.rotation.y = Math.sin(time * .42) * .14 + time * .12;
      tree.topper.rotation.z = Math.sin(time * .61) * .027;
      for (const [i, ornament] of tree.ornaments.entries()) {
        ornament.rotation.x = Math.sin(time * 1.2 + i) * .13;
        ornament.rotation.z = Math.cos(time * .91 + i) * .11;
      }
      tickDecorations(dt, time);
      const hoveredCard = hovering >= interactives.length ? hovering - interactives.length : -1;
      photoGalaxy.update(burstProgress, dt, time, photoFrame.open, camera.aspect, photoMode > 0, hoveredCard, carouselMix, audioBeat.value);
      tickTreeLight(time);
      for (const item of lake.floaters) {
        item.crystal.position.copy(item.p);
        item.crystal.position.y += Math.sin(time * item.rate + item.phase) * .29;
        item.crystal.position.x += Math.sin(time * .51 + item.phase) * .15;
        const disturbance = pointerWorld.value;
        const dx = item.crystal.position.x - disturbance.x, dz = item.crystal.position.z - disturbance.z;
        const dy = item.crystal.position.y - disturbance.y;
        const push = Math.exp(-(dx * dx + dy * dy + dz * dz) * .48) * disturbance.w * .44;
        item.crystal.position.addScaledVector(normal.set(dx, dy, dz).normalize(), push);
        item.crystal.rotation.set(item.phase + time * .15, time * item.rate, .16 * Math.sin(time + item.phase));
      }
      gifts.forEach((gift, i) => {
        tickGift(gift, i === hovering, dt, time, sparks, movement);
        floor.material.uniforms.uGiftPose.value[i].set(gift.spec.turn, gift.root.position.y - giftBase, gift.beam.material.uniforms.strength.value);
      });
      tree.ribbon.light.intensity *= decor.value;
      footLight.intensity *= decor.value;
      canopyLight.intensity *= decor.value;
      sparks.update(dt);
      openingFx.updateFinale(dt);
      skyFireworks.titleFade.value=smooth(assembly*sequence.settled,4.94,5.55);
      skyFireworks.update(dt, assembly * sequence.settled >= sequence.crown ? 1 : 0);
      renderScene();
      if (assembly===1 && !demo) {
        perfFrames++;
        perfTime += raw;
        if (perfTime >= 2.5) {
          const fps = perfFrames / perfTime;
          if ((quality.level === 2 && fps < 34) || (quality.level === 1 && fps < 26)) {
            // A failed upgrade doubles the wait before the next attempt.
            if (upgradedFrom === quality.level - 1) upgradeNeed = Math.min(upgradeNeed * 2, 48);
            upgradedFrom = -1;
            quality.level--;
            samples = 0;
            size();
          } else if (quality.level === 1 && !mobile && fps > 54) {
            upgradedFrom = -1;
            if (++samples >= Math.max(5, upgradeNeed)) { upgradedFrom = 1; quality.level = 2; samples = 0; size(); }
          } else if (quality.level === 0 && fps > 28.5) {
            // Level 0 renders every other vsync (~30 fps), so steady 30 fps means there is headroom.
            upgradedFrom = -1;
            if (++samples >= upgradeNeed) { upgradedFrom = 0; quality.level = 1; samples = 0; size(); }
          } else {
            samples = 0;
            upgradedFrom = -1; // the last upgrade held up
          }
          perfFrames = perfTime = 0;
        }
      }
      frame = requestAnimationFrame(animate);
    }

    function schedule() {
      if (!frame && !document.hidden && !contextLost) {
        lastFrame = performance.now();
        frame = requestAnimationFrame(animate);
      }
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      clearLong();
      for (const id of contacts.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      contacts.clear();
      contactMode = '';
      hovering = -1;
      yawSpeed = pitchSpeed = 0;
    }
    listen(document, 'visibilitychange', () => document.hidden ? stop() : schedule());
    listen(photoFrame, 'close', () => {
      if (demoClosingPhoto) demoClosingPhoto = false;
      else if (demo) stopDemo(false);
      activity();
      yawSpeed = pitchSpeed = 0;
      if (!canvas.hidden) canvas.focus({ preventScroll: true });
    });
    listen(customizeButton, 'click', () => stopDemo(true));
    listen(document, 'keydown', event => {
      if (event.key.toLowerCase() === 'd' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey
        && !cardStudio.open && !event.target?.closest?.('input, textarea, select, [contenteditable]')) {
        event.preventDefault();
        if (demo) stopDemo(true);
        else startDemo();
        return;
      }
      if (event.key === 'Escape' && !photoFrame.open && !event.repeat) {
        if (demo) stopDemo(true);
        if (photoMode > 0) setPhotoMode(0);
      }
    });
    listen(replayButton, 'click', () => {
      if (demo) stopDemo(true);
      if (burstProgress > 0) {
        photoMode = 0;
        syncGreetingState();
        replayAfterBurst = true;
        activity();
      } else replay();
    });
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault();
      if (demo) stopDemo(true);
      if (handGesture.isActive()) handGesture.stop(true);
      contextLost = true;
      bloom?.dispose();
      bloom = null;
      stop();
      if (assembly < 1) {
        opening = false;
        assembly = 1;
        applyAssembly();
      }
      titleShown = true;
      replayButton.disabled=true;
      still.hidden = false;
      canvas.hidden = true;
      fallback();
    });
    listen(canvas, 'webglcontextrestored', () => {
      contextLost = false;
      environment.dispose();
      environment = studioLight(renderer);
      scene.environment = environment.texture;
      floor.forceUpdate = true;
      if (!mobile) bloom = makeDesktopBloom(renderer);
      bloomRow.hidden = mobile || !bloom;
      activity();
      size();
      showWebGL();
      replayButton.disabled=false;
      syncGreetingState();
      schedule();
    });
    const observer = new ResizeObserver(size);
    observer.observe(stage);
    if (reducedMotion.matches) {
      // Skip the camera fly-in and show the finished tree right away.
      assembly = 1;
      code.reset(true);
    }
    applyAssembly();
    size();
    document.fonts.ready.then(measureTitle);
    tickFlakes(0, camera, pointerWorld.value);
    scene.updateMatrixWorld(true);
    renderScene();
    showWebGL();
    initialized = true;
    replayButton.disabled=false;
    if (!preloadedGalaxy) {
      preloadedGalaxy = true;
      if (window.requestIdleCallback) requestIdleCallback(photoGalaxy.load, { timeout: 600 });
      else setTimeout(photoGalaxy.load, 120);
    }
    schedule();
  }

  let stillFrame = 0;
  let refreshFallback;
  function showWebGL() {
    cancelAnimationFrame(stillFrame);
    stillFrame = 0;
    canvas.hidden = false;
    still.hidden = true;
  }

  function fallback() {
    stage.classList.add('title-visible');
    code.reset(true);
    if (refreshFallback) {
      refreshFallback();
      return;
    }
    if (photos.length) {
      // Without WebGL the photos stay reachable: tap the still scene to open the gallery.
      still.style.cursor = 'pointer';
      still.addEventListener('click', event => {
        const rect = still.getBoundingClientRect();
        showPhoto(photos[0], event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
      });
    }
    const context = still.getContext('2d', { alpha: false });
    if (!context) return;
    const rand = random(32773);
    const dust = Array.from({ length: 410 }, () => [rand(), rand(), rand(), rand()]);
    const tree = Array.from({ length: 3300 }, (_, i) => {
      const u = rand(), h = u ** 1.24;
      const angle = i < 1050 ? u * TAU * settings.spiralTurns + rand() * .15 : rand() * TAU;
      const branch = 1 - ((h * 12) % 1) * .18;
      return [h, angle, branch * (1 - h) * (i < 1050 ? .92 : Math.sqrt(rand())), rand()];
    });
    const start = performance.now();
    function paint(now) {
      stillFrame = 0;
      if (still.hidden || document.hidden) return;
      const dpr = Math.min(devicePixelRatio || 1, 1.3);
      const w = stage.clientWidth, h = stage.clientHeight;
      const sw = Math.round(w * dpr), sh = Math.round(h * dpr);
      if (still.width !== sw || still.height !== sh) { still.width = sw; still.height = sh; }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = (now - start) / 1000;
      const x = w / 2, bottom = h * .76;
      const radius = Math.min(w * .27, h * .21), tall = Math.min(h * .61, w * .98);
      const sky = context.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#030b1d'); sky.addColorStop(.48, '#122f49'); sky.addColorStop(.51, '#0a1529'); sky.addColorStop(1, '#030c1e');
      context.fillStyle = sky;
      context.fillRect(0, 0, w, h);
      for (let strip = 0; strip < 3; strip++) {
        const y = h * (.23 + strip * .06);
        const shade = context.createLinearGradient(0, y - h * .13, 0, y + h * .10);
        shade.addColorStop(0, '#4573a500'); shade.addColorStop(.72, ['#56e1df43', '#7ea0ff26', '#8ee7ff22'][strip]); shade.addColorStop(1, '#4e9adc00');
        context.fillStyle = shade;
        context.beginPath();
        const curve = u => y + Math.sin(u * 6.3 + strip * 1.22 + t * .17) * h * .064 + Math.sin(u * 13.6 - t * .11) * h * .034;
        for (let i = 0; i <= 32; i++) { const u = i / 32; if (i) context.lineTo(u * w, curve(u)); else context.moveTo(0, curve(0)); }
        for (let i = 32; i >= 0; i--) { const u = i / 32; context.lineTo(u * w, curve(u) - h * (.085 + .025 * Math.sin(u * 10.2))); }
        context.closePath(); context.fill();
      }
      const ground = context.createRadialGradient(x, bottom, 0, x, bottom, radius * 1.9);
      ground.addColorStop(0, '#74c6ff46'); ground.addColorStop(.45, '#4c96ba29'); ground.addColorStop(1, '#12375700');
      context.fillStyle = ground;
      context.fillRect(0, h * .50, w, h * .50);
      for (const [a, b, c, d] of dust) {
        const sy = ((b + t * (.006 + d * .018)) % 1) * h;
        const sx = a * w + Math.sin(b * 18 + t * .7) * c * 9;
        context.fillStyle = `rgba(170,216,251,${.11 + c * .56})`;
        context.beginPath(); context.arc(sx, sy, .4 + d * .97, 0, TAU); context.fill();
      }
      for (const [level, a, r, brightness] of tree) {
        const depth = Math.cos(a + t * .066);
        const sx = x + Math.sin(a + t * .066) * r * radius;
        const sy = bottom - level * tall - depth * r * radius * .11;
        context.fillStyle = `rgba(${Math.round(120 + brightness * 107)},${Math.round(182 + brightness * 62)},255,${.16 + brightness * .56})`;
        const size = .47 + brightness * brightness * 1.43;
        context.fillRect(sx, sy, size, size);
      }
      const starY = bottom - tall - 7;
      heroTitle.style.setProperty('--title-opacity', '1');
      const halo = context.createRadialGradient(x, starY, 0, x, starY, tall * .094);
      halo.addColorStop(0, '#d9f4ffb0'); halo.addColorStop(1, '#7dcbff00');
      context.fillStyle = halo; context.fillRect(x - tall * .1, starY - tall * .1, tall * .2, tall * .2);
      context.fillStyle = '#c9efff'; context.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * TAU / 10, r = (i % 2 ? .022 : .050) * tall;
        const sx = x + Math.cos(a) * r, sy = starY + Math.sin(a) * r;
        if (i) context.lineTo(sx, sy); else context.moveTo(sx, sy);
      }
      context.closePath(); context.fill();
      for (const [i, gift] of giftSpecs.entries()) {
        if (gift.z < 0) continue;
        const bx = x + gift.x * radius / 4.8;
        const by = bottom + gift.z * radius * .045;
        const side = gift.size * radius * .17;
        context.fillStyle = ['#356e99', '#68a6bc', '#537fb1'][i % 3];
        context.fillRect(bx - side / 2, by - side, side, side);
        context.fillStyle = '#a6d7f4';
        context.fillRect(bx - side * .56, by - side, side * 1.12, side * .17);
        context.fillRect(bx - side * .08, by - side, side * .16, side);
      }
      stillFrame = requestAnimationFrame(paint);
    }
    stillFrame = requestAnimationFrame(paint);
    refreshFallback = () => { if (!still.hidden && !stillFrame) stillFrame = requestAnimationFrame(paint); };
    window.addEventListener('resize', refreshFallback);
    document.addEventListener('visibilitychange', refreshFallback);
  }

  try {
    explore();
  } catch (error) {
    if (!/WebGL|context/i.test(String(error))) console.error(error);
    fallback();
  }
})();
