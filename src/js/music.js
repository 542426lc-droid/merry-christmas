
(() => {
  'use strict';

  window.createWinterMusic = function createWinterMusic(button) {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    const recording = document.querySelector('#winter-recording');
    const recordingUrl = recording?.dataset.src;
    const defaultMime = recording?.dataset.mime || 'audio/mpeg';
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || matchMedia('(pointer: coarse)').matches;
    const message = button.querySelector('.sound-message');
    let context, master, analyser, bins, source, decoded, native, nativeUrl, pending;
    let customBytes = null, customMime = defaultMime;
    let wanted = true, useNative = mobile || !AudioEngine, attempt = 0, state = 'ready';
    button.disabled = !recordingUrl && !recording?.textContent.trim();

    function show(next) {
      state = next;
      button.dataset.state = next;
      button.setAttribute('aria-pressed', String(next === 'playing'));
      const labels = {
        ready: '点此开启音乐', loading: '正在加载音乐，点此重试', retry: '点此重试音乐',
        muted: '开启音乐', playing: '关闭音乐',
      };
      button.setAttribute('aria-label', labels[next]);
      message.textContent = labels[next];
      message.hidden = button.disabled || next === 'playing' || next === 'muted';
    }

    function setVolume() {
      if (native) native.muted = !wanted;
      if (!master || context.state === 'closed') return;
      const now = context.currentTime;
      const audible = wanted && !useNative && source && !document.hidden;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(audible ? .42 : 0, now, audible ? .19 : .072);
    }

    function smoothLoop(buffer) {
      const overlap = Math.min(Math.floor(buffer.sampleRate * .24), Math.floor(buffer.length / 4));
      if (overlap < 2) return 0;
      const tail = buffer.length - overlap;
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < overlap; i++) {
          const t = i / (overlap - 1);
          const mix = t * t * (3 - 2 * t);
          samples[tail + i] = samples[tail + i] * (1 - mix) + samples[i] * mix;
        }
      }
      return overlap / buffer.sampleRate;
    }

    const recordingBytes = () => {
      if (customBytes) return customBytes;
      const raw = atob(recording.textContent.trim());
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return bytes;
    };
    const recordingBuffer = async () => {
      if (customBytes) return customBytes.slice().buffer;
      try {
        const response = await fetch(`data:audio/mpeg;base64,${recording.textContent.trim()}`);
        if (response.ok) return await response.arrayBuffer();
      } catch {}
      return recordingBytes().buffer;
    };

    function fail(ticket, canRetryInPlayer) {
      if (ticket !== attempt) return;
      attempt++;
      clearTimeout(pending);
      useNative ||= canRetryInPlayer;
      native?.pause();
      setVolume();
      show('retry');
    }

    async function play(gesture) {
      if (button.disabled || !wanted || state === 'playing') return;
      const ticket = ++attempt;
      clearTimeout(pending);
      const usePlayer = useNative;
      show('loading');
      pending = setTimeout(() => fail(ticket, !usePlayer), 15000);
      try {
        if (usePlayer) {
          if (!native) {
            native = document.createElement('audio');
            native.id = 'winter-media';
            native.loop = true;
            native.hidden = true;
            native.preload = 'auto';
            native.setAttribute('playsinline', '');
            if (!recordingUrl || customBytes) {
              nativeUrl = URL.createObjectURL(new Blob([recordingBytes()], { type: customBytes ? customMime : defaultMime }));
            }
            native.src = (!customBytes && recordingUrl) || nativeUrl;
            native.volume = mobile ? .6 : .42;
            native.addEventListener('pause', () => {
              if (wanted && state === 'playing' && native.paused) show('ready');
            });
            document.body.append(native);
          }
          setVolume();
          await native.play();
        } else {
          if (!context) {
            context = new AudioEngine({ latencyHint: 'playback' });
            master = context.createGain();
            master.gain.value = 0;
            analyser = context.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = .80;
            bins = new Uint8Array(analyser.frequencyBinCount);
            master.connect(analyser);
            analyser.connect(context.destination);
            context.addEventListener('statechange', () => {
              if (state === 'playing' && !useNative && context.state !== 'running' && !document.hidden) show('ready');
            });
          }
          if (context.state !== 'running') {
            if (!gesture) {
              clearTimeout(pending);
              show('ready');
              return;
            }
            await context.resume();
          }
          if (!wanted || ticket !== attempt) return;
          if (context.state !== 'running') throw Error('Audio context is suspended');
          decoded ??= (!customBytes && recordingUrl ? fetch(recordingUrl).then(response => {
            if (!response.ok) throw Error('Unable to load music');
            return response.arrayBuffer();
          }) : recordingBuffer()).then(bytes => context.decodeAudioData(bytes)).catch(err => {
            decoded = null;
            throw err;
          });
          const buffer = await decoded;
          if (!wanted || ticket !== attempt) return;
          if (!source) {
            const track = context.createBufferSource();
            track.buffer = buffer;
            track.loop = true;
            track.loopStart = smoothLoop(buffer);
            track.loopEnd = buffer.duration;
            track.connect(master);
            track.start();
            source = track;
          }
        }
      } catch (error) {
        if (!gesture && usePlayer && error.name === 'NotAllowedError' && ticket === attempt) {
          clearTimeout(pending);
          show('ready');
        } else {
          fail(ticket, !usePlayer);
        }
        return;
      }
      if (ticket !== attempt || !wanted) return;
      clearTimeout(pending);
      setVolume();
      show('playing');
    }

    function firstTap() {
      if (!wanted || state === 'playing') return;
      if (state !== 'loading' || (useNative ? native?.paused : context?.state !== 'running')) void play(true);
    }

    function playNote(freq, at, duration, peak, type = 'sine') {
      const tone = context.createOscillator();
      const ring = context.createGain();
      tone.type = type;
      tone.frequency.value = freq;
      ring.gain.setValueAtTime(.00008, at);
      ring.gain.exponentialRampToValueAtTime(peak, at + .014);
      ring.gain.exponentialRampToValueAtTime(.00008, at + duration);
      tone.connect(ring).connect(master);
      tone.start(at);
      tone.stop(at + duration + .02);
      tone.onended = () => ring.disconnect();
    }

    function cue(name) {
      if (!wanted || useNative || !context || !master || context.state !== 'running' || document.hidden || name === 'title') return;
      const at = context.currentTime + .014;
      if (name === 'burst') {
        [587.33, 880, 1174.66, 1567.98, 2093.0].forEach((f, i) => {
          playNote(f, at + i * .048, .68 + i * .06, .034 - i * .003, i % 2 ? 'triangle' : 'sine');
        });
        return;
      }
      if (name === 'carousel') {
        [659.25, 987.77, 1318.51, 1760.0].forEach((f, i) => {
          playNote(f, at + i * .055, .72, .028, 'sine');
        });
        return;
      }
      if (name === 'gather') {
        [1567.98, 1174.66, 880, 587.33].forEach((f, i) => {
          playNote(f, at + i * .058, .66, .026, 'sine');
        });
        return;
      }
      if (!source) return;
      playNote(name === 'crown' ? 1174.66 : 880, at, .50, .026, 'sine');
    }

    const pulseOut = { bass: 0, sparkle: 0 };
    function pulse() {
      if (!wanted || state !== 'playing' || document.hidden) {
        pulseOut.bass = pulseOut.sparkle = 0;
        return pulseOut;
      }
      if (useNative) {
        if (!native || native.paused) {
          pulseOut.bass = pulseOut.sparkle = 0;
          return pulseOut;
        }
        const t = performance.now() * .0045;
        pulseOut.bass = .20 * (.5 + .5 * Math.sin(t));
        pulseOut.sparkle = .18 * (.5 + .5 * Math.sin(t * 1.7 + 1.1));
        return pulseOut;
      }
      if (!analyser || !bins || !source || context.state !== 'running') {
        pulseOut.bass = pulseOut.sparkle = 0;
        return pulseOut;
      }
      analyser.getByteFrequencyData(bins);
      let low = 0, high = 0;
      for (let i = 1; i <= 7; i++) low += bins[i];
      for (let i = 14; i <= 38; i++) high += bins[i];
      low /= 7 * 255;
      high /= 25 * 255;
      pulseOut.bass = Math.min(1, Math.max(0, (low - .12) * 2.2));
      pulseOut.sparkle = Math.min(1, Math.max(0, (high - .05) * 3.1));
      return pulseOut;
    }

    button.addEventListener('click', () => {
      if (state === 'playing') {
        wanted = false;
        native?.pause();
        setVolume();
        show('muted');
        return;
      }
      if (state === 'loading' && !useNative) useNative = true;
      if (state === 'loading' && native && !native.paused) return;
      wanted = true;
      setVolume();
      void play(true);
    });
    document.addEventListener('visibilitychange', setVolume);
    window.addEventListener('pagehide', event => {
      if (event.persisted) return;
      clearTimeout(pending);
      native?.pause();
      if (nativeUrl?.startsWith('blob:')) URL.revokeObjectURL(nativeUrl);
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    });
    function stopCurrentPlayback() {
      attempt++;
      clearTimeout(pending);
      if (source) {
        try { source.stop(); source.disconnect(); } catch {}
        source = null;
      }
      if (native) {
        native.pause();
        native.remove();
        native = null;
      }
      if (nativeUrl?.startsWith('blob:')) URL.revokeObjectURL(nativeUrl);
      nativeUrl = null;
      decoded = null;
    }

    async function setTrack(arrayBuffer, mimeType = 'audio/mpeg') {
      stopCurrentPlayback();
      customBytes = new Uint8Array(arrayBuffer);
      customMime = mimeType || 'audio/mpeg';
      button.disabled = false;
      wanted = true;
      state = 'ready';
      return play(true);
    }

    async function resetTrack() {
      stopCurrentPlayback();
      customBytes = null;
      customMime = defaultMime;
      button.disabled = !recordingUrl && !recording?.textContent.trim();
      wanted = true;
      state = 'ready';
      return play(true);
    }

    show('ready');
    const policy = navigator.getAutoplayPolicy?.(useNative ? 'mediaelement' : 'audiocontext');
    if (policy !== 'disallowed' && policy !== 'allowed-muted') void play(false);
    return { firstTap, cue, pulse, setTrack, resetTrack };
  };
})();

