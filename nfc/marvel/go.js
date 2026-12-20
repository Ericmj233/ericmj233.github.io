(async () => {
  const label=document.getElementById('state'), button=document.getElementById('action');
  const id=document.body.dataset.id;
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),10000);
  try {
    const r=await fetch('../links.json?at='+Date.now(),{cache:'no-store',signal:abort.signal});
    if(!r.ok) throw Error();
    const links=await r.json();
    if(typeof links[id]!=='string') throw Error();
    if(!links[id].trim()){
      label.textContent='这枚徽章的配乐尚未上线。稍后再次感应即可。';
      return;
    }
    const target=window.NfcMusic.normalize(links[id]);
    if(!target)throw Error();
    label.textContent='正在前往网易云音乐，若未跳转请点击下方按钮。';
    button.href=target; button.textContent='打开网易云音乐';
    try { location.replace(target); } catch { /* manual link remains available */ }
  } catch {
    label.textContent='暂时无法读取配乐链接，请稍后重试。';
    button.textContent='重新加载'; button.href='./';
  } finally { clearTimeout(timer); }
})();
