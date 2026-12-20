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
  async function init() {
    const [labels, tracks] = await Promise.allSettled([load('ui.json'), load('tracks.json')]);
    if (labels.status !== 'fulfilled') throw new Error('ui.json');
    const ui = labels.value;
    const t = tracks.value?.[id];
    if (!t) {
      $('app').textContent = ui.曲目配置错误;
      return;
    }
    const fields = {系列: ui.系列名, 编号: id, 款式: t.name, 曲名: t.title, 艺人: t.artist};
    const format = str => str.replace(/\{([^{}]+)\}/g, (key, name) => fields[name] ?? key);
    document.title = format(ui.浏览器标题);
    // Only the static layout is HTML. Editable text is always inserted as plain text.
    $('app').innerHTML = `
      <header class="top">
        <div class="brand"><span class="mark" data-ui="左上圆标"></span><span data-ui="系列名"></span><span data-ui="左上副标题"></span></div>
        <div class="live"><i class="dot"></i><span data-ui="右上角"></span></div>
      </header>
      <section class="card">
        <div class="visual"><div class="record-wrap"><div class="halo"></div>
          <div class="record" id="record"><div class="art"><img id="cover" alt=""><span class="spindle"></span></div></div>
        </div></div>
        <div class="side">
          <div class="eyebrow" id="number"></div>
          <h1 id="title"></h1><div class="artist" id="artist"></div><div class="album" id="album"></div>
          <div class="rule"></div><div class="status" id="status" role="status" aria-live="polite"></div>
          <div class="timeline"><span id="elapsed">0:00</span><input id="seek" type="range" min="0" max="1000" value="0"><span id="duration">0:00</span></div>
          <div class="controls">
            <button type="button" class="play" id="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path id="icon"/></svg></button>
            <div class="helper"><span data-ui="播放键旁第一行"></span><br><span data-ui="播放键旁第二行"></span></div>
            <input class="volume" id="volume" type="range" min="0" max="1" step=".01" value=".85">
          </div>
        </div>
        <div class="signature"><span data-ui="卡片底部"></span><img id="badge" alt=""></div>
      </section>
      <footer class="foot"><span data-ui="左下角"></span><span data-ui="右下角"></span></footer>
      <audio class="audio" id="audio" preload="auto" autoplay playsinline></audio>`;
    document.querySelectorAll('[data-ui]').forEach(el => { el.textContent = ui[el.dataset.ui]; });
    $('number').textContent = format(ui.款式行);
    $('title').textContent = t.title;
    $('artist').textContent = t.artist;
    $('album').textContent = t.album || ui.默认专辑行;
    $('badge').alt = ui.徽章说明;
    $('badge').src = mediaURL(t.badge);
    $('cover').alt = ui.封面说明;
    $('cover').addEventListener('error', () => { $('cover').src = $('badge').src; }, {once: true});
    $('cover').src = t.cover ? mediaURL(t.cover) : $('badge').src;
    const audio = $('audio'), play = $('play'), slider = $('seek');
    slider.setAttribute('aria-label', ui.进度条);
    $('volume').setAttribute('aria-label', ui.音量条);
    audio.volume = +$('volume').value;
    $('volume').oninput = e => { audio.volume = +e.target.value; };
    slider.oninput = () => {
      if (Number.isFinite(audio.duration)) audio.currentTime = slider.value / 1000 * audio.duration;
    };
    audio.ontimeupdate = audio.ondurationchange = () => {
      if (audio.duration) slider.value = audio.currentTime / audio.duration * 1000;
      $('elapsed').textContent = clock(audio.currentTime);
      $('duration').textContent = clock(audio.duration);
    };
    const card = document.querySelector('.card');
    const helper = document.querySelector('.helper');
    const hint = helper.querySelector('span');
    function state(message, playing = false, error = false, blocked = false) {
      card.classList.toggle('needs-tap', blocked);
      hint.textContent = playing ? ui.播放中按键提示 : audio.ended ? ui.结束后按键提示 :
        audio.currentTime > 0 ? ui.暂停后按键提示 : ui.播放键旁第一行;
      helper.querySelector('br').hidden = helper.lastElementChild.hidden = playing || audio.currentTime > 0;
      $('status').textContent = message;
      $('status').classList.toggle('error', error);
      $('icon').setAttribute('d', playing ? 'M7 5h4v14H7zm6 0h4v14h-4z' : 'M8 5v14l11-7z');
      play.setAttribute('aria-label', playing ? ui.暂停按钮 : ui.播放按钮);
      $('record').classList.toggle('playing', playing);
    }
    async function start() {
      try {
        if (audio.error) audio.load();
        await audio.play();
      } catch (e) {
        if (e.name === 'NotAllowedError') state(ui.自动播放受限, false, false, true);
        else if (e.name !== 'AbortError') state(ui.音频错误, false, true);
      }
    }
    card.addEventListener('click', event => {
      if (!card.classList.contains('needs-tap') || event.target.closest('button,input,a,.timeline')) return;
      if (audio.paused && !window.getSelection()?.toString()) start();
    });
    play.onclick = () => audio.paused ? start() : audio.pause();
    audio.onplaying = () => {
      audio.autoplay = false;
      state(ui.播放中, true);
    };
    audio.onpause = () => { if (!audio.error) state(ui.已暂停); };
    audio.onended = () => state(ui.已结束);
    audio.onerror = () => state(ui.音频错误, false, true);
    state(ui.连接中);
    audio.src = mediaURL(t.audio);
    start();
  }
  init().catch(error => {
    console.error(error);
    $('app').textContent = '播放器配置暂不可用，请稍后再试。';
  });
})();
