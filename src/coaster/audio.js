// The rolling sound and rail joints use the train's speed and distance.
export function makeAudio(){
 let output,ctx,bus,rumble,filter,wind,enabled=false,lastJoint=-1;
 function start(){
  ctx=new AudioContext();bus=ctx.createGain();bus.gain.value=0;bus.connect(ctx.destination);output=ctx.createMediaStreamDestination();bus.connect(output);
  const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;
  filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.55;rumble=ctx.createGain();noise.connect(filter).connect(rumble).connect(bus);
  const high=ctx.createBiquadFilter();high.type='bandpass';high.frequency.value=1450;high.Q.value=.62;
  wind=ctx.createGain();noise.connect(high).connect(wind).connect(bus);noise.start();
 }
 function click(freq,strength){const osc=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime;
  osc.type='triangle';osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(freq*.38,now+.06);
  g.gain.setValueAtTime(strength,now);g.gain.exponentialRampToValueAtTime(.0001,now+.072);
  osc.connect(g).connect(bus);osc.onended=()=>{osc.disconnect();g.disconnect();};osc.start();osc.stop(now+.08);}
 return {get stream(){return output?.stream;},async toggle(){if(!ctx)start();await ctx.resume();enabled=!enabled;return enabled;},
 update(speed,d,section,paused,onboard,range=0){
  if(!ctx)return;const now=ctx.currentTime;bus.gain.setTargetAtTime(enabled&&!paused?(onboard?.51:.4/(1+range*.13)):0,now,.08);
  filter.frequency.value=103+speed*11;rumble.gain.value=.25+speed*.014;wind.gain.value=.002+Math.pow(speed/38,2)*.14;
  const lift=section==='Chain lift',joint=Math.floor(d/(lift?.55:4.9));
  if(enabled&&!paused&&joint!==lastJoint)click(lift?740:132,lift?.12:.11);lastJoint=joint;
 }};
}
