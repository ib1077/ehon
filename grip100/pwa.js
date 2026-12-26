(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const status = get('offlineStatus'), update=get('updateGrip'), add=get('installGrip');
  const hint = get('installHow'), sw=navigator.serviceWorker, base=new URL('./',location.href);
  const mode=window.matchMedia('(display-mode: standalone)');
  const standalone=()=>mode.matches||navigator.standalone===true;
  const isApple=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent);
  let prompt=null,installed=false,reg=null,working=false,applying=false,watch=null;
  function installation(){
    const current=installed||standalone();
    get('installInfo').hidden=current;
    get('installTitle').textContent=current?'アプリの更新':'ホーム画面に追加';
    add.hidden=current||!prompt;
    hint.textContent=prompt?'専用アイコンから走行画面を直接開けます。':
      isApple?'Safariの共有メニューで「ホーム画面に追加」を選びます。':
      android?'Chromeの︙から「ホーム画面に追加」を選び、「インストール」があればタップします。':
      'ブラウザのメニューまたはアドレスバーにあるインストール操作で追加できます。';
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();prompt=event;installation();
  });
  window.addEventListener('appinstalled',()=>{installed=true;prompt=null;installation()});
  if(mode.addEventListener)mode.addEventListener('change',installation);
  add.addEventListener('click',async()=>{
    if(!prompt)return;
    const choice=prompt;prompt=null;add.disabled=true;
    try{await choice.prompt();const value=await choice.userChoice;if(value.outcome==='accepted')installed=true}
    catch{}finally{add.disabled=false;installation()}
  });
  installation();

  function say(text,kind=''){
    status.textContent=text;status.dataset.state=kind;
  }
  function request(worker,type='GRIP_STATUS'){
    return new Promise((resolve,reject)=>{
      const port=new MessageChannel();
      const timer=setTimeout(()=>{port.port1.close();reject(new Error('no worker reply'))},type==='GRIP_REPAIR'?45000:4000);
      port.port1.onmessage=e=>{
        clearTimeout(timer);port.port1.close();
        if(e.data?.app==='grip100')resolve(e.data);else reject(new Error('wrong scope'));
      };
      worker.postMessage({type},[port.port2]);
    });
  }
  function settle(worker){
    if(!worker || ['activated','redundant'].includes(worker.state))return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(false),60000);
      function finish(ok){clearTimeout(timer);worker.removeEventListener('statechange',check);ok?resolve():reject(new Error('not installed'))}
      function check(){
        if(worker.state==='activated'||(worker.state==='installed'&&reg.active&&reg.active!==worker))finish(true);
        else if(worker.state==='redundant')finish(false);
      }
      worker.addEventListener('statechange',check);check();
    });
  }
  async function register(){
    // navigator.serviceWorker.ready could refer to the enclosing book.
    const known=await sw.getRegistration(base.href);
    if(known && known.scope===base.href && known.active)reg=known;
    try{reg=await sw.register(new URL('sw.js',base).href,{scope:base.href,updateViaCache:'none'})}
    catch(e){if(!reg)throw e}
    if(reg.scope!==base.href)throw new Error('unknown registration');
    if(watch!==reg){
      watch=reg;reg.addEventListener('updatefound',()=>{
        const worker=reg.installing;
        if(!worker)return;
        settle(worker).then(()=>{if(!working)run('status')},()=>{if(!working)run('status')});
      });
    }
  }
  const pageVersion=document.querySelector('meta[name="grip-version"]').content;
  async function run(kind){
    if(working||applying)return;
    working=true;update.disabled=true;
    try{
      if(!reg)await register();
      if(kind==='check'&&!reg.waiting){
        say('更新を確認しています…');
        if(!navigator.onLine){say('オフラインです。更新には通信が必要です。');return}
        await reg.update();
      }
      const worker=reg.installing || (reg.active?.state==='activating'?reg.active:null);
      if(worker)await settle(worker);
      const waiting=reg.waiting;
      if(waiting){
        const next=await request(waiting);
        if(!next.ready)throw new Error('pending');
        if(kind==='apply'){
          applying=true;say('新しい版に切り替えています…');
          const reset=()=>location.reload();
          sw.addEventListener('controllerchange',reset,{once:true});
          const watchDog=setTimeout(()=>{
            sw.removeEventListener('controllerchange',reset);
            if(reg.active===waiting)location.reload();
            else{applying=false;update.disabled=false;say('ほかの画面を閉じてから、もう一度お試しください。')}
          },12000);
          try{await request(waiting,'GRIP_ACTIVATE')}catch{
            if(reg.active===waiting){clearTimeout(watchDog);location.reload()}
          }
          return;
        }
        update.dataset.action='apply';update.textContent='更新して再起動';
        say('新版 v'+next.version+' を保存しました。','ready');return;
      }
      if(!reg.active)throw new Error('inactive');
      let info=await request(reg.active);
      if(!info.ready&&kind==='check')info=await request(reg.active,'GRIP_REPAIR');
      if(info.version!==pageVersion&&info.ready){
        update.dataset.action='reload';update.textContent='再起動';
        say('v'+info.version+' を読み込めます。','ready');return;
      }
      update.dataset.action='check';update.textContent='更新を確認';
      if(!info.ready)say('保存が不完全です。通信できるときに更新してください。','warn');
      else say((kind==='check'?'最新版です。':'')+'オフラインで使えます。','ready');
    }catch{
      say(kind==='check'?'更新を確認できませんでした。今の版を使えます。':'オフライン保存を確認できませんでした。オンラインで再確認してください。','warn');
      update.dataset.action='check';update.textContent='更新を確認';
    }finally{working=false;if(!applying)update.disabled=false}
  }
  if(!sw||!window.isSecureContext||!/^https?:$/.test(location.protocol)){
    say('インストールとオフライン保存には、公開ページをブラウザで開いてください。');
    update.hidden=true;get('installInfo').hidden=true;
    return;
  }
  update.onclick=()=>{if(update.dataset.action==='reload')location.reload();else run(update.dataset.action||'check')};
  get('guide').addEventListener('click',()=>{if(reg)run('status')});
  run('start');
})();
