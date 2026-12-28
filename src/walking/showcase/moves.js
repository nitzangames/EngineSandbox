import {VAULT_END, CLIMB_ONTO, STAIR_MANTLE, SPEED_VAULT, KONG_VAULT, SPRINT_HURDLE, WINDOW_VAULT, WALL_PULL} from '../vault.js';
import {HANG,SWING,UP,LOWER,WALL,ROLL,SHOULDER,PRECISION,LEDGE_JUMP} from '../traversal.js';
import {CLIMB} from '../explorer.js';
import {JUMP_LAND} from '../walkerData.js';

// Every entry is also a spawn link. Group practice starts by what the
// player can do there, independently of the studio's scene menu.
export const moves={
  shooter:[
    ['Parachute glide','drop'],['Speed vault','drop','vault'],['Mantle','drop','climb'],
    ['Slide','drop','slide'],['Gap jump','drop','gap'],['Aim','drop','vault'],['Fire','drop','vault'],
    ['Reload','drop','vault'],['Strafe','footwork'],['Crouch','drop','slide'],
    ['Window vault','heights','window'],['Landing roll','roll'],['Draw in free fall','armed-drop'],
    ['Stair mantle','heights','stairs'],['High wall','high-wall'],['Ladder','ladder']
  ],
  cover:[
    ['Take cover','squad'],['Peek','squad'],['Blind fire','squad'],['Shuffle','squad'],
    ['Cover dash','cover','dash'],['Turn corner','cover','corner'],['Climb out','cover','vault'],
    ['Switch shoulder','cover'],['Duel','squad']
  ],
  adventure:[
    ['Speed vault','playground'],['Kong vault','playground','kong'],
    ['Slide','playground','slide'],['Gap jump','playground','jumps'],
    ['Balance','playground','beam'],['Swing','playground','swing'],['Wall run','wall'],
    ['Inside corner','corner'],['Wall kick','walls'],['Hang','hang'],['Shimmy','hang'],
    ['Lower to ledge','lower'],['Ledge jump','ledges'],['Landing roll','roll'],
    ['Precision landing','precision'],['Wall climb','ascent'],['Shoulder roll','shoulder'],
    ['Pull up','hang'],['Rebound','rebound']
  ],
  explorer:[
    ['Squeeze through','ruins'],['Cliff sidle','ruins'],['Crawl','ruins','tunnel'],['Duck','ruins','tunnel'],
    ['Downhill slide','ruins','tunnel'],['Swing','ruins','rope'],['Gap jump','ruins','gap'],
    ['Lower to ledge','ruins','transfer'],['Ledge jump','ruins','transfer'],
    ['Climbing holds','ruins','tower'],['Wall kick','ruins','kick'],['Landing roll','ruins','roll'],
    ['Rope climb','ruins','hoist'],['Hand traverse','ruins','beam'],['Waterwheel','ruins','wheel'],
    ['Zip line','ruins','zip'],['Hang','ruins','tide'],['Shimmy','ruins','transfer'],['Pull up','ruins','transfer'],
    ['Ride the ferry','ruins','ferry'],['Tilting platform','ruins','tilt']
  ]
};
const styles={
  [SPEED_VAULT]:'Speed vault',[KONG_VAULT]:'Kong vault',[SPRINT_HURDLE]:'Hurdle',
  [WINDOW_VAULT]:'Window vault',[WALL_PULL]:'Wall climb'
};
const passages=['','Squeeze through','Cliff sidle','Crawl','Duck','Downhill slide'];
const grips=['Swing','Rope climb','Hand traverse','Waterwheel'];
export function movement(w,k,carry,drop,entry,ruins,route) {
  if(drop?.bailed)return 'Parachute glide';
  if(w.passage)return passages[ruins?.surfaces.passages[w.passage-1]?.type??w.passage]||'Traverse';
  if(w.tideGrip)return grips[w.tideGrip];
  if(w.action===CLIMB)return 'Climbing holds';
  if(w.action===HANG)return Math.abs(w.vx)+Math.abs(w.vz)>.08 || Math.abs(w.shimmy)>.05?'Shimmy':'Hang';
  if(w.action===LEDGE_JUMP)return 'Ledge jump';
  if(w.action===SWING)return w.zipSpeed?'Zip line':'Swing';
  if(w.action===UP && entry==='drop')return w.climbFace===0?'Ladder':'High wall';
  if(w.action===UP)return entry==='ladder'?'Ladder':entry==='high-wall'?'High wall':'Wall climb';
  if(w.action===LOWER)return 'Lower to ledge';
  if(w.action===WALL)return w.wallTurn?'Inside corner':'Wall run';
  if(w.vaultTime<VAULT_END-.015){
    if(entry==='high-wall')return 'High wall';
    if(entry==='ladder')return 'Ladder';
    if(w.vaultStyle===STAIR_MANTLE)return 'Stair mantle';
    if(w.vaultOnto===CLIMB_ONTO)return w.adventureMoves?'Pull up':'Mantle';
    return styles[w.vaultStyle]||'Vault';
  }
  if(w.impact===ROLL)return 'Landing roll';
  if(w.impact===SHOULDER)return w.combatMoves?'Landing roll':'Shoulder roll';
  if(w.impact===PRECISION)return 'Precision landing';
  if(w.slideRemaining>0 || w.slide>.3)return 'Slide';
  if(w.y>.06) {
    if(entry==='armed-drop' || route?.diveZ!==undefined && w.z<route.diveZ)
      return carry?.draw>.1 ? 'Draw in free fall' : 'Free fall';
    if(w.wallKick>0)return 'Wall kick';
    if(w.rebound)return 'Rebound';
    if(w.edgeLeap || w.jumpOriginY>w.groundY+.21 && w.jumpTime<JUMP_LAND)return 'Gap jump';
    return w.verticalVelocity>0?'Jump':'Descent';
  }
  if(ruins?.crossing.riding)return 'Ride the ferry';
  if(ruins?.tide.rider>=0)return 'Tilting platform';
  if(w.balance>.15)return 'Balance';
  if(k?.cover?.active>=0) {
    if(k.cover.turn)return 'Turn corner';
    if(k.cover.dashing || carry.dash>.1)return 'Cover dash';
    if(k.blindTime)return 'Blind fire';
    if(carry.focus>.2)return 'Peek';
    const face=k.cover.faces[k.cover.active];
    const along=w.vx*face.nz-w.vz*face.nx;
    return !k.cover.approach && Math.abs(along)>.25?'Shuffle':'Take cover';
  }
  if(k?.reload)return 'Reload';
  if(k?.cooldown>0)return 'Fire';
  if(w.crouch>.5)return 'Crouch';
  if(carry?.focus>.35)return w.leftStep+w.rightStep>.1?'Strafe':'Aim';
  if(w.speed>.4 && Math.abs(w.leftStep)+Math.abs(w.rightStep)>.5)return 'Strafe';
  return w.speed>5?'Sprint':w.speed>2.2?'Jog':w.speed>.15?'Walk':'Ready';
}

export const moveId=name=>name.toLowerCase().replaceAll(' ','-');

export function moveLink(href,profile,index) {
  const [label,start,line]=index===null ? [null,{adventure:'canyon',shooter:'drop',cover:'squad',explorer:'ruins'}[profile]] : moves[profile][index];
  const url=new URL(href),ch=url.searchParams.get('character');
  url.search='';
  const p=url.searchParams;
  p.set('start',start);p.set('play','1');
  if(ch)p.set('character',ch);
  if(label)p.set('move',moveId(label));
  if(line==='stairs')p.set('climb','stairs');
  else if(line==='window')p.set('window','1');
  else if(line)p.set(start==='ruins'?'stage':'line',line);
  if(profile==='adventure')p.set('profile',profile);
  if(profile==='shooter' && start!=='drop')p.set('gear','1');
  return url.href;
}
