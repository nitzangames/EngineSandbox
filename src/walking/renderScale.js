// Measure display intervals, independent of the fixed physics step and the
// studio's half-speed playback. Only reduce high-DPI supersampling.
export function createRenderScale(maxRatio){
  let ratio=maxRatio, fps=0, frames=0, elapsed=0, steady=0, stalled=0;
  let settling=false;
  function sample(ms){
    if(ms<=0 || ms>250){
      // A background tab or a paused debugger says nothing about GPU load.
      elapsed=frames=stalled=steady=0;
      settling=false;
      return ratio;
    }
    frames++;
    elapsed+=ms;
    // Count a single long frame as at most one missed refresh for scaling.
    stalled+=Math.max(0,ms-1000/30);
    if(elapsed<1000)return ratio;
    fps=Math.round(1000*frames/elapsed);
    const sustained=1000*frames/(elapsed-stalled);
    elapsed=frames=stalled=0;
    // Give the resized buffer a full measurement window before another
    // reduction. A short burst can otherwise straddle two windows.
    const previous=ratio;
    if(sustained<56){
      if(!settling)ratio=Math.max(Math.min(1,maxRatio),ratio-.5);
      steady=0;
    }else if(fps<59 || ratio===maxRatio){
      steady=0;
    }else if(++steady>=10){
      ratio=Math.min(maxRatio,ratio+.5);
      steady=0;
    }
    settling=ratio<previous;
    return ratio;
  }
  return {sample,get fps(){return fps},get ratio(){return ratio}};
}
