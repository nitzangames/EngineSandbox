import { LAUNCHER, PISTOL, SHOTGUN } from './equipment.js';
import { capacity, CONCRETE } from './impacts.js';

export const DRAW=0,BOOM=6,HIT=7,RELEASE=8,SEAT=9,RACK=10,CLACK=11,RING=12,CHIP=13,BRASS=14,HURT=15;
const span=[.14,.35,.43,.63,.69,.26,.96,.14,.17,.15,.16,.1,.39,.22,.26,.32];
const bass=[0,145,107,81,67,184,51];
const snap=[0,.9,1.08,.83,.26,.91,.6];
const tau=2*Math.PI;

// Seeded mono samples, rendered once at device rate. Use a fast crack,
// pitch-dropping body and darker reflected tail. Short mechanical cues
// have their own transients so a cancelled reload never plays the latch.
export function synthesize(id,rate){
  const out=new Float32Array(Math.round(span[id]*rate));
  const shot=id>0 && id<=BOOM;
  let seed=92813*(id+1),slow=0,mid=0,phase=0,peak=0;
  const deep=id===BOOM || id===LAUNCHER;
  const length=span[id];
  for(let j=0;j<out.length;j++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1,t=j/rate,u=t/length;
    slow+=(noise-slow)*Math.min(1,1700/rate);
    mid+=(noise-mid)*Math.min(1,(deep?5400:14300)/rate);
    const sharp=noise-mid;
    let v=0;
    if(shot){
      phase+=tau*bass[id]*(.64+1.24*Math.exp(-t*49))/rate;
      const attack=sharp*snap[id]*Math.exp(-t*(id===SHOTGUN?71:134));
      const body=(.53*Math.sin(phase)+.16*Math.sin(phase*1.85)+mid*1.82)*Math.exp(-u*15);
      const tail=(slow*2.2+mid*.21)*Math.exp(-u*5);
      v=attack+body+tail;
      if(id===LAUNCHER)v+=mid*Math.sin(Math.PI*u)*Math.exp(-2*u)*1.9;
    }else if(id===RING || id===BRASS || id===HIT){
      const f=id===BRASS?3520:id===HIT?1320:1090;
      const p=tau*f*t;
      v=(.32*Math.sin(p)+.17*Math.sin(p*1.53)+.19*Math.sin(p*2.47)+
        (id===HIT?0:sharp*.87*Math.exp(-t*107)))*Math.exp(-u*6);
    }else{
      const body=id===CHIP || id===HURT;
      const click=id===RACK ? .073 : id===CHIP ? .029 : .018;
      const f=id===SEAT?430:id===RELEASE?830:id===HURT?92:570;
      const first=Math.exp(-t*(body?31:148)),second=t<click ? 0 : Math.exp(-(t-click)*102);
      const grit=id===RACK || id===DRAW ? .31*Math.sin(Math.PI*u) : 0;
      v=((body?slow*3.5:sharp*.6)+.35*Math.sin(tau*f*t)+mid)*(.8*first+second)+mid*grit;
    }
    // Early reflections are baked, keeping rapid fire to one voice per report.
    if(shot){
      if(t>.031)v+=out[j-Math.round(.031*rate)]*.23;
      if(t>.069)v+=out[j-Math.round(.069*rate)]*.13;
    }
    out[j]=Math.tanh(v)*Math.min(1,t*3000,(1-u)*18);
    peak=Math.max(peak,Math.abs(out[j]));
  }
  for(let j=0;j<out.length;j++)out[j]*=.86/peak;
  return out;
}

export function panFor(dx,dz,yaw){
  return .94*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1,Math.hypot(dx,dz));
}

export function soundBank(listener){
  let audio;
  const clips=[];
  const voices=[];
  let cursor=0;
  function unlock(){
    if(typeof AudioContext==='undefined')return;
    if(!audio){
      audio=new AudioContext();
      const master=audio.createDynamicsCompressor();
      master.threshold.value=-8;master.ratio.value=5;master.attack.value=.002;
      master.connect(audio.destination);
      for(let id=0;id<span.length;id++){
        const data=synthesize(id,audio.sampleRate);
        const b=audio.createBuffer(1,data.length,audio.sampleRate);
        b.getChannelData(0).set(data);
        clips.push(b);
      }
      for(let j=0;j<24;j++){
        const gain=audio.createGain(),filter=audio.createBiquadFilter(),pan=audio.createStereoPanner();
        filter.Q.value=-4;
        gain.connect(filter).connect(pan).connect(master);
        voices.push({gain,filter,pan});
      }
    }
    if(audio.state==='suspended')void audio.resume();
  }
  function play(id,volume,pan=0,distance=0,delay=0){
    if(!audio || audio.state==='closed')return;
    const voice=voices[cursor++%voices.length];
    if(voice.src){voice.src.stop();voice.src.disconnect();}
    voice.src=audio.createBufferSource();
    voice.src.buffer=clips[id];
    voice.src.playbackRate.value=1+(id===HIT?0:.049*Math.sin(cursor*21.7));
    voice.gain.gain.value=volume/(1+distance*.085);
    voice.filter.frequency.value=Math.min(audio.sampleRate*.46,18500/(1+distance*.19));
    voice.pan.pan.value=pan;
    voice.src.connect(voice.gain);
    voice.src.start(audio.currentTime+delay+distance/343);
  }
  function at(id,volume,x,z,yaw){
    const dx=x-listener.x,dz=z-listener.z;
    play(id,volume,panFor(dx,dz,yaw),Math.hypot(dx,dz));
  }
  function shot(k,shooter,yaw){
    const local=listener===shooter;
    if(local)play(k.source,.67,k.carry.side*.105);
    else at(k.source,.77,shooter.x,shooter.z,yaw);
    const h=k.impacts,i=(h.total-1)%capacity;
    // A shotgun pattern can touch many faces. Play a single impact.
    if(h.total && h.time[i]===k.time)at(h.kind[i]===CONCRETE?CHIP:RING,.32,h.x[i],h.z[i],yaw);
    if(local && k.source!==LAUNCHER){
      const side=k.carry.side;
      if(k.source===PISTOL)play(CLACK,.13,.18*side,0,.084);
      play(BRASS,k.source===SHOTGUN?.043:.066,.64*side,0,k.source===SHOTGUN?.91:.657);
    }
  }
  function gesture(k){
    const a=k.carry,b=k.previous;
    if(a.item!==b.item)return;
    if(a.item===SHOTGUN){
      if(b.shotAge<.13 && a.shotAge>=.13)play(RACK,.39);
      if(b.shotAge<.36 && a.shotAge>=.36)play(SEAT,.31);
    }
    if(!k.reload)return;
    if(b.cycle<.14 && a.cycle>=.14)play(RELEASE,.27);
    if(b.cycle<.694 && a.cycle>=.694)play(SEAT,.32);
    if(b.cycle<.83 && a.cycle>=.83)play(CLACK,.19);
  }
  return {unlock,play,at,shot,gesture};
}
