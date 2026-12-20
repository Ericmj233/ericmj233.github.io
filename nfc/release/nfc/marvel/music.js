/* Normalize NetEase Cloud Music links. Never redirect to an arbitrary URL. */
(function(){
  'use strict';
  const kinds = new Set(['song','album','playlist','artist','program','djradio','mv','video']);
  function normalize(input) {
    if (typeof input !== 'string' || !input.trim()) return '';
    const found = input.trim().match(/https?:\/\/[^\s<>"'，。；！、）】》]+/i);
    if (!found) return '';
    try {
      const url = new URL(found[0].replace(/[),.;]+$/, ''));
      if (url.port || url.username || url.password) return '';
      url.protocol = 'https:';
      if (['163cn.tv','www.163cn.tv'].includes(url.hostname)) {
        return /^\/[a-zA-Z0-9_-]{2,100}\/?$/.test(url.pathname) ? url.origin+url.pathname : '';
      }
      if (!['music.163.com','y.music.163.com'].includes(url.hostname)) return '';
      if (/^#\/(?!\/)/.test(url.hash)) {
        const part = new URL(url.hash.slice(1),'https://music.163.com');
        if (part.hostname!=='music.163.com') return '';
        url.pathname=part.pathname; url.search=part.search;
      }
      const [,kind,pathId] = url.pathname.replace(/^\/m\//,'/').split('/');
      if (!kinds.has(kind)) return '';
      const id=url.searchParams.get('id') || pathId;
      if (!id || !(kind==='video' ? /^[\da-f]{6,64}$/i : /^[1-9]\d{0,19}$/).test(id)) return '';
      return 'https://music.163.com/'+kind+'?id='+id;
    } catch { return ''; }
  }
  window.NfcMusic={normalize};
})();
