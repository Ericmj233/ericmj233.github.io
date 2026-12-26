(() => {
  'use strict';
  const root = '/nfc/marvel/player-v1/';
  const id = document.body.dataset.id;
  const $ = key => document.getElementById(key);
  const mediaURL = file => root + file.split('/').map(encodeURIComponent).join('/');
  const load = async file => {
    const response = await fetch(root + file, {cache: 'no-store'});
    if (!response.ok) throw new Error(file + ': ' + response.status);
    return response.json();
  };
  function clock(n) {
    if (!Number.isFinite(n)) return '0:00';
    return Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
  }
  // The media element keeps its native output until the audio context is running.
  function spectrum(audio, canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { enable() {}, sync() {}, interrupted: () => false };
    const visual = canvas.parentElement;
    const rim = visual.querySelector('.rim');
    const quiet = matchMedia('(prefers-reduced-motion: reduce)');
    const Audio = window.AudioContext || window.webkitAudioContext;
    let ac, analyser, bins, frame, last = 0;
    let width, height, radius, ink, bands;
    let failed = false, hasSample = false;

    function size() {
      const dpr = Math.min(devicePixelRatio, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      radius = rim.offsetWidth / 2;
      bands = null;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, width / 2 * dpr, height / 2 * dpr);
      ink = ctx.createLinearGradient(0, -height / 2, 0, height / 2);
      ['#05ffc200','#00f59399','#8affdf','#00f59399','#05ffc200']
        .forEach((color, i) => ink.addColorStop(i / 4, color));
      // Resizing clears the canvas. Redraw from the last sample, even on pause.
      draw();
    }
    function draw() {
      ctx.clearRect(-width / 2, -height / 2, width, height);
      const space = width / 2 - radius;
      const count = Math.max(18, Math.floor(space / 6));
      const step = space / count;
      ctx.fillStyle = ink;
      if (hasSample) {
        // Logarithmic bands from the bass out to the treble on both sides.
        bands ??= Array.from({ length: count + 1 }, (_, n) =>
          Math.round(45 * 300 ** (n / count) * analyser.fftSize / ac.sampleRate));
      }
      let bass = 0;
      for (let i = 0; i < count; i++) {
        const x = i / count;
        let level;
        if (hasSample) {
          const lo = bands[i];
          const hi = Math.min(bins.length, Math.max(lo + 1, bands[i + 1]));
          let peak = 0;
          for (let j = lo; j < hi; j++) peak = Math.max(peak, bins[j]);
          level = Math.min(1, (peak / 235) ** 4);
          if (x < .3) bass += level;
        } else {
          // Placeholder before playback and after the track ends.
          level = (.09 + .44 * Math.sin(x * 8) ** 6) * (.22 + .78 * Math.sin(i * 7.7) ** 2);
        }
        const fade = Math.min(1, (1 - x) * 4, Math.max(0, x * 5 - .32));
        const h = 1 + height * .48 * level * fade;
        const offset = radius + step * i;
        ctx.globalAlpha = (.4 + level * .6) * fade;
        ctx.fillRect(offset, -h, step * .35, 2 * h);
        ctx.fillRect(-offset - step * .35, -h, step * .35, 2 * h);
      }
      visual.style.setProperty('--beat', Math.min(1, bass / (count * .22)).toFixed(3));
    }
    function tick(time) {
      if (audio.paused || !visual.classList.contains('active')) return;
      if (time - last >= 30) {
        analyser.getByteFrequencyData(bins);
        hasSample = true;
        draw();
        last = time;
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (audio.ended || audio.error || quiet.matches) {
        hasSample = false;
        draw();
      } else if (analyser && ac.state === 'running' && !audio.paused && !document.hidden && visual.classList.contains('active')) {
        frame = requestAnimationFrame(tick);
      }
      // Otherwise leave the last spectrum and halo on screen without sampling.
    }
    function connect() {
      if (!analyser && ac.state === 'running' && !failed) {
        try {
          const meter = ac.createAnalyser();
          meter.fftSize = 2048;
          meter.smoothingTimeConstant = .64;
          meter.minDecibels = -92;
          meter.maxDecibels = -18;
          bins = new Uint8Array(meter.frequencyBinCount);
          const source = ac.createMediaElementSource(audio);
          source.connect(ac.destination);
          source.connect(meter);
          analyser = meter;
        } catch { failed = true; }
      }
      sync();
    }
    function enable() {
      if (!Audio || failed || (quiet.matches && !ac)) return;
      try {
        if (!ac) {
          ac = new Audio();
          ac.onstatechange = connect;
        }
        if (ac.state !== 'running') ac.resume().catch(() => {});
        connect();
      } catch { failed = true; }
    }
    size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(canvas);
    else window.addEventListener('resize', size);
    for (const event of ['pause','ended','error']) audio.addEventListener(event, sync);
    document.addEventListener('visibilitychange', sync);
    quiet.addEventListener?.('change', () => audio.paused ? sync() : enable());
    return { enable, sync, interrupted: () => Boolean(analyser && ac.state !== 'running') };
  }
  async function init() {
    const [labels, tracks] = await Promise.allSettled([load('ui.json'), load('tracks.json')]);
    if (labels.status !== 'fulfilled') throw new Error('ui.json');
    const ui = labels.value;
    const t = tracks.value?.[id];
    if (!t) {
      $('app').textContent = ui.曲目配置错误;
      return;
    }
    const fields = {曲名: t.title, 艺人: t.artist, 英文名: t.english || t.name};
    const format = str => str.replace(/\{([^{}]+)\}/g, (key, name) => fields[name] ?? key);
    document.title = format(ui.浏览器标题);
    // Only the static layout is HTML. Editable text is always inserted as plain text.
    $('app').innerHTML = `
      <header class="top">
        <div class="brand"><img class="mark" id="brand" alt=""><span data-ui="左上文案"></span></div>
        <div class="line"></div>
        <div class="live"><i class="dot"></i><span data-ui="右上角"></span></div>
      </header>
      <section class="card">
        <div class="visual">
          <canvas id="spectrum" aria-hidden="true"></canvas>
          <div class="record-wrap">
            <div class="halo"></div><div class="dial"></div>
            <div class="rim"><div class="record" id="record"><img id="badge" alt=""></div></div>
        </div></div>
        <div class="side">
          <h1 id="title"></h1><div class="artist" id="artist"></div>
          <div class="status" id="status" role="status" aria-live="polite"></div>
        </div>
        <div class="deck">
          <img id="cover" alt="">
          <div class="controls">
            <button type="button" class="play" id="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path id="icon"/></svg></button>
            <div class="helper"><span data-ui="播放键旁第一行"></span><br><span data-ui="播放键旁第二行"></span></div>
          </div>
          <div class="timeline"><span id="elapsed">0:00</span><input id="seek" type="range" min="0" max="1000" value="0"><span id="duration">0:00</span></div>
          <div class="sound">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/>
            </svg>
            <input id="volume" type="range" min="0" max="1" step=".01" value=".85">
          </div>
        </div>
        <div class="signature"><span data-ui="卡片底部"></span></div>
      </section>
      <footer class="foot"><span data-ui="左下角"></span><span data-ui="右下角"></span></footer>
      <audio class="audio" id="audio" preload="auto" autoplay playsinline></audio>`;
    document.querySelectorAll('[data-ui]').forEach(el => { el.textContent = ui[el.dataset.ui]; });
    // Only the mobile layout preserves this line break.
    document.querySelector('.brand span').textContent = ui.左上文案.replace(/, +/, ',\n');
    $('brand').alt = ui.左上圆标;
    $('brand').src = mediaURL('XPIECE-480.png');
    $('title').textContent = t.title;
    if (t.title.length > 26) $('title').classList.add('long');
    $('artist').textContent = t.artist;
    document.querySelector('.signature [data-ui="卡片底部"]').textContent = format(ui.卡片底部 || '{英文名}');
    $('badge').alt = ui.徽章说明;
    $('badge').src = mediaURL(t.badge);
    $('cover').alt = ui.封面说明;
    $('cover').addEventListener('error', () => { $('cover').src = $('badge').src; }, {once: true});
    $('cover').src = t.cover ? mediaURL(t.cover) : $('badge').src;
    const audio = $('audio'), play = $('play'), slider = $('seek');
    slider.setAttribute('aria-label', ui.进度条);
    $('volume').setAttribute('aria-label', ui.音量条);
    audio.volume = +$('volume').value;
    const paint = input => input.style.setProperty('--fill', input.value / input.max * 100 + '%');
    paint($('volume'));
    $('volume').oninput = e => { audio.volume = +e.target.value; paint(e.target); };
    const card = document.querySelector('.card');
    const meter = spectrum(audio, $('spectrum'));
    const helper = document.querySelector('.helper');
    const hint = helper.querySelector('span');
    const visual = card.querySelector('.visual');
    const messages = {
      loading: ui.加载中, playing: ui.播放中, buffering: ui.缓冲中, seeking: ui.跳转中,
      paused: ui.已暂停, ended: ui.已结束, blocked: ui.自动播放受限, error: ui.音频错误,
      slow: ui.网络重试, interrupted: ui.恢复声音, retrying: ui.恢复中
    };
    const slowAfter = 20000;
    let mode, wantsPlay = false, dragging = null, restore = null;
    let lastPosition = 0, lastAdvance = 0, monitor, retryTimer, attempt = 0;
    const durationKnown = () => Number.isFinite(audio.duration) && audio.duration > 0;
    const retryable = () => ['error', 'slow', 'interrupted'].includes(mode);

    function show(next) {
      if (next === mode) return;
      mode = next;
      const moving = mode === 'playing';
      const pauseButton = wantsPlay && !retryable();
      card.dataset.state = mode;
      card.classList.toggle('needs-tap', mode === 'blocked' || retryable());
      hint.textContent = mode === 'interrupted' ? ui.恢复按钮 : retryable() ? ui.重试按钮 :
        pauseButton ? ui.播放中按键提示 : audio.ended ? ui.结束后按键提示 :
        audio.currentTime > 0 ? ui.暂停后按键提示 : ui.播放键旁第一行;
      helper.querySelector('br').hidden = helper.lastElementChild.hidden = mode !== 'blocked';
      $('status').textContent = messages[mode];
      $('status').classList.toggle('error', mode === 'error');
      $('icon').setAttribute('d', pauseButton ? 'M7 5h4v14H7zm6 0h4v14h-4z' : 'M8 5v14l11-7z');
      play.setAttribute('aria-label', retryable() ? hint.textContent : pauseButton ? ui.暂停按钮 : ui.播放按钮);
      if (moving) $('record').classList.add('spinning');
      $('record').classList.toggle('playing', moving);
      visual.classList.toggle('active', moving);
      meter.sync();
    }

    // Paint actual ranges, including gaps left by seeking, below the mint progress.
    function buffers() {
      const stops = ['#243c43 0%'];
      const ranges = audio.buffered;
      for (let i = 0; durationKnown() && i < ranges.length; i++) {
        const start = 100 * ranges.start(i) / audio.duration + '%';
        const end = Math.min(100, 100 * ranges.end(i) / audio.duration) + '%';
        stops.push('#243c43 ' + start, 'var(--loaded) ' + start, 'var(--loaded) ' + end, '#243c43 ' + end);
      }
      stops.push('#243c43 100%');
      slider.style.setProperty('--ranges', 'linear-gradient(to right,' + stops.join(',') + ')');
    }
    function position() {
      if (dragging !== null || restore !== null) return;
      slider.disabled = !durationKnown();
      slider.value = durationKnown() ? audio.currentTime / audio.duration * slider.max : 0;
      paint(slider);
      $('elapsed').textContent = clock(audio.currentTime);
      $('duration').textContent = clock(audio.duration);
      slider.setAttribute('aria-valuetext', clock(audio.currentTime) + ' / ' + clock(audio.duration));
    }
    function resetClock() {
      lastPosition = audio.currentTime;
      lastAdvance = performance.now();
    }
    function check() {
      position();
      if (!wantsPlay || audio.error || audio.ended) return;
      const idle = performance.now() - lastAdvance;
      if (meter.interrupted()) {
        show('interrupted');
      } else if (!audio.paused && !audio.seeking && audio.readyState >= 3 && restore === null &&
                 audio.currentTime > lastPosition + .001) {
        resetClock();
        clearTimeout(retryTimer);
        show('playing');
      } else if (idle >= slowAfter) {
        show('slow');
      } else if (idle >= 1500 && mode === 'playing') {
        show('buffering');
      }
    }
    function stop(reason) {
      attempt++;
      audio.autoplay = false;
      wantsPlay = false;
      clearInterval(monitor);
      clearTimeout(retryTimer);
      show(reason);
    }
    function seek(seconds) {
      clearTimeout(retryTimer);
      audio.currentTime = Math.min(seconds, audio.duration);
      resetClock();
      if (wantsPlay) show('seeking');
      position();
    }

    // Preview locally during the gesture. Only commit a seek on release.
    function preview(e) {
      const rect = slider.getBoundingClientRect();
      const x = (e.clientX - rect.left - 7.5) / Math.max(1, rect.width - 15);
      slider.value = Math.round(Math.max(0, Math.min(1, x)) * slider.max);
      paint(slider);
      const time = clock(audio.duration * slider.value / slider.max);
      $('elapsed').textContent = time;
      slider.setAttribute('aria-valuetext', time + ' / ' + clock(audio.duration));
    }
    if (window.PointerEvent) {
      slider.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0 || slider.disabled) return;
        e.preventDefault();
        slider.focus({preventScroll:true});
        slider.setPointerCapture(e.pointerId);
        dragging = e.pointerId;
        preview(e);
      };
      slider.onpointermove = e => { if (dragging === e.pointerId) preview(e); };
      slider.onpointerup = e => {
        if (dragging !== e.pointerId) return;
        preview(e);
        dragging = null;
        if (durationKnown()) seek(audio.duration * slider.value / slider.max);
      };
      slider.onpointercancel = slider.onlostpointercapture = e => {
        if (dragging === e.pointerId) { dragging = null; position(); }
      };
    }
    slider.oninput = () => {
      if (dragging === null && durationKnown()) seek(audio.duration * slider.value / slider.max);
    };

    async function start(reload = false) {
      const token = ++attempt;
      wantsPlay = true;
      clearInterval(monitor);
      monitor = setInterval(check, 250);
      try {
        if (navigator.userActivation?.isActive || meter.interrupted()) meter.enable();
        if (reload || audio.error) {
          restore = restore ?? audio.currentTime;
          slider.disabled = true;
          audio.load();
          buffers();
        }
        resetClock();
        show(reload ? 'retrying' : 'loading');
        await audio.play();
      } catch (e) {
        if (token !== attempt) return;
        if (e.name === 'NotAllowedError') stop('blocked');
        else if (e.name !== 'AbortError') stop('error');
      }
    }
    function activate() {
      if (mode === 'slow') {
        // Give the current request a chance to recover before discarding its buffer.
        start();
        show('retrying');
        retryTimer = setTimeout(() => {
          if (wantsPlay && mode !== 'playing' && !meter.interrupted()) start(true);
        }, 1500);
      } else if (retryable() || !wantsPlay) {
        start(mode === 'error');
      } else {
        audio.pause();
        stop('paused');
      }
    }
    card.addEventListener('click', event => {
      if (!card.classList.contains('needs-tap') || event.target.closest('button,input,a,.timeline')) return;
      if (!window.getSelection()?.toString()) activate();
    });
    play.onclick = activate;
    audio.onloadedmetadata = () => {
      if (restore !== null && durationKnown()) {
        const seconds = restore;
        restore = null;
        if (seconds > 0) seek(seconds);
      }
      position();
      buffers();
    };
    audio.ondurationchange = () => { position(); buffers(); };
    audio.onprogress = buffers;
    audio.ontimeupdate = check;
    audio.onwaiting = () => {
      if (wantsPlay && !retryable() && mode !== 'retrying') {
        show(audio.seeking ? 'seeking' : audio.currentTime > 0 ? 'buffering' : 'loading');
      }
    };
    // A stalled download can still have enough buffered audio to play.
    audio.onstalled = check;
    audio.onseeked = () => {
      resetClock();
      position();
      buffers();
      if (wantsPlay && !retryable()) show('buffering');
    };
    audio.onplaying = () => {
      if (audio.paused) return;
      audio.autoplay = false;
      if (!wantsPlay) {
        wantsPlay = true;
        clearInterval(monitor);
        monitor = setInterval(check, 250);
        resetClock();
      }
      meter.enable();
      check();
    };
    audio.onpause = () => {
      if (audio.paused && !audio.error && !audio.ended && wantsPlay) stop('paused');
    };
    audio.onended = () => stop('ended');
    audio.onerror = () => stop('error');
    slider.disabled = true;
    audio.src = mediaURL(t.audio);
    start();
  }
  init().catch(error => {
    console.error(error);
    $('app').textContent = '播放器配置暂不可用，请稍后再试。';
  });
})();
