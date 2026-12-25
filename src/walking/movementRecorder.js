import { movementTrace, readMovement } from './movementTrace.js';

export async function studioRecorder(entry) {
  const url=new URL(location.href);
  const drill=entry && /^[a-z0-9-]{1,48}$/.test(entry)?entry:'';
  const replay=url.searchParams.get('replay');
  const review=url.searchParams.get('review')==='arms';
  const panel=document.createElement('section');
  panel.id='movement-recorder';
  panel.hidden=true;
  panel.setAttribute('aria-label','Movement recording');
  panel.innerHTML='<span role="status"></span><button type="button"></button><a target="_blank" rel="noopener" hidden>Replay ↗</a><button type="button"></button>';
  document.body.append(panel);
  const label=panel.querySelector('span');
  const link=panel.querySelector('a');
  const [saveButton,stopButton]=Array.from(panel.querySelectorAll('button'));
  let trace;
  let session='', request=0;
  let take, frame=0, paused=false;
  let statusTimer=0;

  function status(text) {
    clearTimeout(statusTimer);
    label.textContent=text;
    if(trace)statusTimer=window.setTimeout(()=>{label.textContent='Recording';},2400);
  }
  function start() {
    trace=movementTrace();
    session=crypto.randomUUID().replaceAll('-','').slice(0,16);
    request++;
    panel.hidden=false;
    panel.classList.add('recording');
    link.hidden=true;
    status('Recording');
    saveButton.textContent='Save 10s  ·  K';
    saveButton.title='Save the last ten seconds of gameplay locally';
    stopButton.textContent='Stop';
  }
  async function save(reason) {
    if(!trace?.ticks)return;
    const n=++request;
    const sample=trace.snapshot(session,drill,reason);
    try {
      const reply=await fetch('/__walking/record',{method:'POST',mode:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(sample)});
      if(!reply.ok)throw new Error('Save failed');
      const {id}=await reply.json();
      if(n!==request)return;
      const next=new URL(location.href);
      next.searchParams.delete('record');
      next.searchParams.set('replay',id);
      link.href=next.href;
      link.hidden=false;
      status(!trace?'Stopped · Saved':reason==='landing'?'Landing saved':'Saved');
    } catch {
      if(n===request)status('Save failed');
    }
  }
  function stop(){
    void save('stop');
    trace=undefined;
    const current = new URL(location.href);
    current.searchParams.delete('record');
    history.replaceState(history.state,'',current);
    panel.classList.remove('recording');
    status('Stopped');
    saveButton.textContent='Record';
    stopButton.textContent='Close';
  }
  const toggle=()=>{if(trace)stop();else start();};
  saveButton.onclick=()=>{if(trace)void save('manual');else start();};
  stopButton.onclick=()=>{if(trace)stop();else panel.hidden=true;};
  if(replay && /^[a-f0-9-]{36}$/.test(replay)){
    const res=await fetch('/artifacts/walking/movements/'+replay+'.json',{cache:'no-store'});
    if(!res.ok)throw new Error('Movement recording unavailable');
    take=await res.json();
    if(take.drill!==drill || take.hz!==60 || !take.count)throw new Error('Mismatched recording');
    panel.hidden=false;
    const drillSelect=document.querySelector('#drill');
    drillSelect.disabled=true;
    if(review){
      document.body.classList.add('arm-replay');
      panel.insertBefore(document.getElementById('pace'),stopButton);
      const captions=document.createElement('div');
      captions.id='review-angles';
      for(const name of ['Gameplay',drill==='bridge'?'Front · cutaway':'Front','Side','Above']){
        const angle=document.createElement('span');
        angle.textContent=name;
        captions.append(angle);
      }
      document.body.append(captions);
    }
    saveButton.textContent='Pause';
    saveButton.onclick=()=>{
      if(frame===take.count)frame=0;
      paused=!paused;
      saveButton.textContent=paused?'Play':'Pause';
    };
    stopButton.textContent='Exit replay';
    stopButton.onclick=()=>{url.searchParams.delete('replay');location.replace(url);};
  }else if(url.searchParams.get('record')==='1')start();

  function playback(previous,state,kit) {
    if(!take)return;
    Object.assign(previous,state);
    if(kit)Object.assign(kit.previous,kit.carry);
    if(!paused){
      const c=take.columns;
      readMovement(take,frame,state,kit?.carry);
      if(kit){
        kit.selected=c.selected[frame];
        kit.holstered=!!c.holstered[frame];
      }
      if(frame===0){
        Object.assign(previous,state);
        if(kit)Object.assign(kit.previous,kit.carry);
      }
      if(frame%6===0 || frame===take.count-1)
        label.textContent=review ? (frame/take.hz).toFixed(1)+' / '+(take.count/take.hz).toFixed(1)+' s' :
          'Replay · '+c.speed[frame].toFixed(1)+' m/s';
      if(++frame===take.count){paused=true;saveButton.textContent='Restart';}
    }
    return take.columns;
  }
  return {
    get trace(){return trace;},
    get replay(){return !!take;},
    get paused(){return paused;},
    get frame(){return Math.max(0,frame-1);},
    playback,save,
    key(code){
      if(take)return false;
      if(code==='KeyP'){toggle();return true;}
      if(code==='KeyK' && trace){void save('manual');return true;}
      return false;
    }
  };
}
