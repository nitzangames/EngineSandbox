import assert from 'node:assert/strict';
import {focusHeight, shoulder, targets} from '../src/walking/equipment.js';

// Hold aim, draw the rival into cover and counter its vault with a
// sideways move. The game gets only public mouse and keyboard events.
export function rivalRun(p){
  const m=p.mouse,k=p.keyboard,right={button:'right'};
  let vault=false,cover=false,end=0;
  async function aim(){
    await m.move(640,370);
    await m.down(right);
  }
  return async function play(n,s){
    const r=s.duel;
    if(n%120===0)console.log('duel',n,r.intent,r.hp,r.enemyHP);
    if(r.vault)vault=true;
    if(r.crouch>.85 && !r.sees)cover=true;
    if(n===42)await aim();
    if(n===78){await m.down();await m.up();}
    if(n===100){await m.up(right);await k.press('r');}
    if(n===202)await k.press('2');
    if(n===385)await aim();
    if(n===408)await k.down('d');
    if(n===459)await k.up('d');
    if(n>=385 && !end){
      const x=r.x-s.x,z=s.z-r.z;
      const yaw=Math.atan2(-x,z)+Math.asin(shoulder/Math.hypot(x,z));
      const pitch=Math.atan2(focusHeight(s)-focusHeight(r)+.25,Math.sqrt(x*x+z*z-shoulder**2));
      const t=Math.min(1,(n-385)/28),ease=t*t*(3-2*t);
      await m.move(640-ease*yaw/.0034,370+ease*pitch/.0029);
    }
    if(n===434)await m.down();
    if(r.result && !end){
      await m.up();await m.up(right);
      assert.ok(vault && cover && r.hp<100 && r.result===1);
      end=n+132;
    }
    assert.ok(n<750,'Duel did not finish');
    return end && n>=end;
  };
}

// Two consecutive corners of the low block, then a tall turn, a
// reversal and an aimed peek at the original edge after rematch.
export function cornerRun(p){
  const k=p.keyboard,m=p.mouse,right={button:'right'};
  let next=-1;
  return async function play(n,s){
    if(n===18)await k.press('e');
    if(n===144 || n===300 || n===660 || n===769){
      next=s.cover.corner;
      assert.ok(next>=0 && !s.cover.turn,'no corner at '+n);
      await k.press('w');
    }
    if(n===249 || n===409 || n===750 || n===859){
      assert.ok(!s.cover.turn && s.cover.active===next,'missed turn at '+n);
      assert.equal(s.crouch,n<450 ? 1 : 0);
    }
    if(n===251)await k.down('d');
    if(n===293)await k.up('d');
    if(n===453)await k.press('Backspace');
    if(n===470){await k.press('2');await k.down('d');}
    if(n===535){await k.up('d');await k.press('e');}
    if(n===875){await m.move(640,360);await m.down(right);}
    if(n===925)await m.down();
    if(n===942){
      assert.ok(s.cover.ready && s.equipment.shots>0);
      await m.up();await m.up(right);
    }
    return n>=999;
  };
}

// Unaimed trigger inputs from the two starting walls, with a normal
// rematch between them. A short drag first lines up the low shot.
export function blindRun(p){
  const k=p.keyboard,m=p.mouse;
  return async function play(n,s){
    if(n===21)await k.press('e');
    if(n===140){await m.move(620,360);await m.down();}
    if(n>140 && n<=151)await m.move(620+34*(n-140)/11,360);
    if(n===151)await m.up();
    if(n===176 || n===224)await m.click(654,360);
    if(n===192){
      assert.ok(s.cover.blind && s.crouch>.95 && !s.cover.peek && !s.duel.sees);
      assert.equal(s.equipment.shots,1);
    }
    if(n===286)await k.press('Backspace');
    if(n===301){await k.press('2');await k.down('d');}
    if(n===366){await k.up('d');await k.press('e');}
    if(n===479)await k.down('x');
    if(n===527){
      await k.up('x');
      assert.ok(s.cover.blind && !s.cover.peek && s.equipment.shots>=3);
    }
    if(n===561)assert.ok(!s.cover.blind && !s.equipment.blind);
    return n>=575;
  };
}

// One continuous route from the starting block. Turn around with a
// mouse drag, slide back to the other face and break off a third dash.
export function dashRun(p){
  const k=p.keyboard,m=p.mouse;
  let target=-1,slide=false;
  return async function play(n,s){
    const c=s.cover;
    if(n===24)await k.press('e');
    if(n===162 || n===398 || n===546){
      assert.ok(c.active>=0 && c.target>=0 && !c.dashing,'missing route at '+n);
      target=c.target;
      await k.down('e');
    }
    if(n===186 || n===422 || n===570){
      assert.ok(c.dashing);
      await k.up('e');
    }
    if(n===320){
      assert.ok(c.active===target && !c.low && !c.dashing);
      await m.move(840,360);await m.down();
    }
    if(n>320 && n<=367){
      const t=(n-320)/47;
      await m.move(840-393*t*t*(3-2*t),360);
      if(n===367)await m.up();
    }
    if(c.skid && s.crouch>.75)slide=true;
    if(n===509)assert.ok(slide && c.active===target && c.low && !c.dashing);
    if(n===598){assert.ok(c.dashing);await k.press('e');}
    if(n===630)assert.ok(c.active<0 && !c.dashing && !s.duel.result);
    return n>=638;
  };
}

// Two uncut approaches from spawn with an in-game rematch between them.
// Drag the mouse from the neutral aim to the rival's upper chest.
export function coverRun(p){
  const k=p.keyboard,m=p.mouse,right={button:'right'};
  return async function play(n,s){
    const high=n>=334,t=high ? n-334 : n;
    const r=s.duel,c=s.cover;
    if(n%60===0)console.log('cover',n,c.active,c.ready,r.intent,r.hp,r.enemyHP);
    if(high && t===0)await k.down('d');
    if(high && t===65)await k.up('d');
    const attach=high ? 65 : 26;
    if(t===attach)await k.press('e');
    const peek=t-attach-(high?102:127);
    if(!peek){
      assert.ok(c.active>=0 && c.low!==high && !c.approach && !r.sees);
      await m.move(640,360);await m.down(right);
    }
    const fire=high?52:41;
    if(peek>0 && peek<=fire+8){
      const x=r.x-s.x,z=s.z-r.z,side=s.equipment.side*shoulder;
      const yaw=Math.atan2(-x,z)+Math.asin(side/Math.hypot(x,z));
      const pitch=Math.atan2(focusHeight(s)-focusHeight(r)+.22,Math.sqrt(x*x+z*z-side*side));
      const t=Math.min(1,peek/(fire-5)),ease=t*t*(3-2*t);
      await m.move(640-ease*yaw/.0034,360+ease*pitch/.0029);
    }
    if(peek===fire){assert.ok(c.ready);await m.down();await m.up();}
    if(peek===fire+10){
      assert.ok(r.enemyHP<100,'peek shot missed');
      await m.up(right);await k.press('r');
    }
    if(peek===fire+40)await k.down(high?'d':'a');
    if(peek===fire+92)await k.up(high?'d':'a');
    if(peek===fire+114){
      assert.ok(!c.peek && !c.ready && (high || s.crouch>.95));
      if(high)await k.down('Space');
    }
    if(n===333)await k.press('Backspace');
    if(high && peek===fire+270){
      assert.ok(c.active<0 && s.groundY>1.9,'climb out of cover');
      await k.up('Space');
      return true;
    }
  };
}

// Run identical inputs on successive builds. Backspace starts each pass.
export function cameraRun(p){
  const k=p.keyboard,m=p.mouse,right={button:'right'};
  return async n=>{
    if(n===20)await k.down('d');
    if(n===146)await k.up('d');
    if(n===193 || n===359)await k.press('Backspace');
    if(n===202)await k.down('a');
    if(n===286){await k.up('a');await k.press('c');}
    if(n===369){await k.down('Shift');await k.down('s');}
    if(n===476){await k.up('s');await k.up('Shift');}
    if(n===514){await m.move(640,360);await m.down(right);}
    if(n===561){await m.up(right);await k.down('w');}
    if(n===628)await k.up('w');
    return n>=661;
  };
}

// Let the first attack develop, then turn from the rush to the flank.
// Track the studio's live positions and only fire on a reticle hit.
export function squadRun(p){
  const m=p.mouse,right={button:'right'};
  let mx=735,my=348,firing=false,end=0,signal=false,vault=false,crossing=false,jumped=false;
  return async function play(n,s){
    const team=s.squad;
    if(n%120===0)console.log('squad',n,team.hp,team.rivals.map(r=>r.hp));
    if(team.rivals[0].signal>.9)signal=true;
    if(team.rivals[2].vault)vault=true;
    if(n===26)await p.keyboard.press('2');
    if(n===58){await m.move(mx,my);await m.down(right);}
    if(n===429){
      if(firing){await m.up();firing=false;}
      await m.up(right);
      await p.keyboard.down('Shift');
      await p.keyboard.down('w');
      crossing=true;
    }
    if(crossing && s.z<1.75 && !jumped){
      await p.keyboard.press('Space');
      jumped=true;
    }
    if(crossing && s.z<-.75){
      await p.keyboard.up('w');
      await p.keyboard.up('Shift');
      await m.down(right);
      crossing=false;
    }
    if(n>=261 && !team.result && !crossing){
      const i=[2,1,0].find(i=>team.rivals[i].hp);
      const r=team.rivals[i],dx=r.x-s.x,dz=s.z-r.z;
      const depth=Math.sqrt(Math.max(1,dx*dx+dz*dz-shoulder**2));
      const delta=Math.atan2(-dx,dz)+Math.atan2(shoulder,depth)-s.viewAngle;
      const pitch=Math.atan2(s.groundY+s.y+.07-r.groundY-r.y+.51*r.crouch,depth);
      const drag=Math.atan2(Math.sin(delta),Math.cos(delta))/.0034;
      mx-=Math.round(Math.max(-21,Math.min(21,drag*.21)));
      my+=Math.round((pitch-s.viewPitch)*.21/.0029);
      await m.move(mx,my);
      const trigger=s.equipment.target>=targets.length && !s.equipment.reload;
      if(trigger && !firing)await m.down();
      if(!trigger && firing)await m.up();
      firing=trigger;
    }
    if(team.result && !end){
      if(firing)await m.up();
      await m.up(right);
      assert.ok(signal && vault && jumped && s.z<0 && team.hp<100 && team.result===1);
      end=n+117;
    }
    assert.ok(n<930,'Squad round did not finish');
    return end && n>=end;
  };
}
