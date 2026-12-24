import assert from 'node:assert/strict';
import { targets, shoulder, focusHeight, labDeck } from '../src/walking/equipment.js';

// Browser gestures only. Orbit for the grip close-up, then use the
// shoulder drag, all five slots and the same route as the live drill.
export function rangeRun(p) {
  const key=p.keyboard, mouse=p.mouse;
  const smooth=u=>u*u*(3-2*u);
  let vault=false,climb=false,top=0;
  async function focus() { await mouse.move(660,395);await mouse.down({button:'right'}); }
  async function fire() { await mouse.down();await mouse.up(); }
  async function aim(i,w,u) {
    const dx=w.equipment.x[i]-w.x,dz=w.z-targets[i].z;
    const yaw=Math.atan2(-dx,dz)+Math.asin(shoulder/Math.hypot(dx,dz));
    const pitch=Math.atan2(focusHeight(w)-targets[i].y,Math.sqrt(dx*dx+dz*dz-shoulder*shoulder));
    await mouse.move(660-smooth(u)*yaw/.0034,395+smooth(u)*pitch/.0029);
  }
  return async function play(frame,w) {
    if(frame===56)await key.press('e');
    if(frame===78){await key.down('Alt');await mouse.move(915,370);await mouse.down();}
    if(frame>=78 && frame<=231) {
      const s=smooth((frame-78)/153);
      await mouse.move(915-357*s,370-26*s);
    }
    if(frame>=90 && frame<150 && frame%3===0)await mouse.wheel(0,-19);
    if(frame===154)await key.press('2');
    if(frame===215)await key.press('c');
    if(frame===225)await key.press('3');
    if(frame===270)await key.press('c');
    if(frame===298)await key.press('4');
    if(frame===371)await key.press('5');
    if(frame>=352 && frame<=468) {
      const s=smooth((frame-352)/116);
      await mouse.move(558+357*s,344+26*s);
    }
    if(frame>=396 && frame<456 && frame%3===0)await mouse.wheel(0,19);
    if(frame===447)await key.press('1');
    if(frame===470){await mouse.up();await key.up('Alt');}
    let n=frame-200;
    if(n===298)await focus();
    if(n===324)await key.press('v');
    if(n===359) {
      assert.equal(w.equipment.side,-1);
      assert.equal(w.equipment.target,0);
      await fire();
    }
    if(n===372)await key.press('c');
    if(n===380){await key.press('r');await key.down('d');}
    if(n===403){await key.up('d');await key.down('a');}
    if(n===426)await key.up('a');
    if(n===432)await key.press('c');
    if(n===440)await key.press('v');
    if(n<480)return false;
    n-=120;
    if(n===360)await mouse.up({button:'right'});
    if(n===372)await key.press('2');
    if(n===404)await focus();
    if(n>=420 && n<=453)await aim(1,w,(n-420)/33);
    if(n===456)await mouse.down();
    if(n===470)await mouse.up();
    if(n>=472 && n<=498)await aim(1,w,(498-n)/26);
    if(n===486)await key.press('3');
    if(n>=501 && n<=532)await aim(4,w,(n-501)/31);
    if(n===533)await fire();
    if(n>=548 && n<=574)await aim(4,w,(574-n)/26);
    if(n===576)await mouse.up({button:'right'});
    // Let the support-hand pickup read from the side before the run.
    if(n===600){await key.down('Alt');await mouse.move(880,395);await mouse.down();}
    if(n>=600 && n<=657)await mouse.move(880-299*smooth((n-600)/57),395);
    if(n===653)await key.press('r');
    if(n>=720 && n<=777)await mouse.move(581+299*smooth((n-720)/57),395);
    if(n===780){await mouse.up();await key.up('Alt');}
    if(n<785)return false;
    n-=180;
    if(n===605){await key.down('Shift');await key.down('w');}
    if(!vault && w.z< -2.15){vault=true;await key.press('Space');}
    if(!climb && w.z< -8.12){climb=true;await key.down('Space');}
    if(climb && !top && w.groundY===labDeck.frontY && w.vaultTime===.96){
      top=n;await key.up('w');await key.up('Space');await key.up('Shift');
    }
    if(n>970 && !top) throw Error('Missed deck');
    if(!top) return false;
    const j=n-top;
    if(j===1)await key.press('4');
    if(j===38)await focus();
    if(j>=54 && j<=80)await aim(2,w,(j-54)/26);
    if(j===82)await fire();
    if(j>=99 && j<=124)await aim(2,w,(124-j)/25);
    if(j===105)await key.press('5');
    if(j>=125 && j<=156)await aim(3,w,(j-125)/31);
    if(j===158)await mouse.down();
    if(j===169)await mouse.up();
    if(j>=171 && j<=200)await aim(3,w,(200-j)/29);
    if(j>=201 && j<=227)await aim(5,w,(j-201)/26);
    if(j===229)await mouse.down();
    if(j===242)await mouse.up();
    if(j>=246 && j<=270)await aim(5,w,(270-j)/24);
    if(j===272)await mouse.up({button:'right'});
    if(j===290)await key.press('h');
    if(j<345) return false;
    assert.equal(w.equipment.cleared,6);
    assert.ok(w.equipment.shots>=6);
    return true;
  };
}
