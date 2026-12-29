import {HANG,SWING,WALL} from '../traversal.js';
import {TURN_END} from '../wallTurn.js';
import {kickStart,kickEnd,lazyLine} from '../../parkour/layout.js';

export function stagesMenu(route,parent) {
  const menu=document.createElement('select');
  menu.id='route-stage';menu.setAttribute('aria-label','Start at a checkpoint');
  for(const [i,c] of route.stages.entries())menu.add(new Option((i+1)+' / '+route.stages.length+'   ·   '+c.name,c.id));
  menu.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('checkpoint',menu.value);
    location.href=url;
  };
  parent.prepend(menu);
  return menu;
}

export function routeHint(r,w,k,match,move,pad,tap,learned){
  const id=r.stages[r.index].id;
  const forward=pad || tap?'forward':'W',left=pad || tap?'left':'A',right=pad || tap?'right':'D';
  const jump=pad?'A / ×':tap?'Jump':'Space',low=pad?'R3':tap?'Crouch':'C',run=pad?'L3':tap?'Run':'Shift';
  const cover=pad?'B / ○':tap?'Take cover':'E',lower=pad?'B / ○':tap?'Lower':'F';
  const fire=pad?'RT':tap?'Fire':'Left click',aim=pad?'LT':tap?'Aim':'Right click';
  const sprint=run+' + '+forward,atGold=sprint+'   ·   '+jump+' at the gold stripe';
  if(r.finished)return 'Replay the course or pick a move to practice.';
  if(r.summit){
    if(id==='canyon'){
      if(Math.abs(w.groundY-r.summit.frontY)<.01)return 'Run through the finish';
      const panel=r.decks[w.face]?.panel;
      if(w.action===WALL && panel===0)return 'Wall 1 / 3   ·   Tap '+jump;
      if(w.action===WALL && panel===1)return 'Wall 2 / 3   ·   Hold '+jump;
      if(w.action===HANG || (w.action===WALL && panel===2))return 'Hold '+jump+' to pull up at the finish';
      return 'Hold '+forward+'   ·   Tap '+jump+' on wall 1   ·   Hold on wall 2';
    }
    if(move==='Ledge jump')return 'Hold '+jump+' to climb onto the runway';
    if(w.action===HANG){
      if(r.decks[w.face]!==r.ledge && r.decks[w.face]!==r.runway)return jump+' to pull up';
      if(r.decks[w.face]===r.runway)return jump+' to pull up onto the runway';
      if(!learned('Lower to ledge'))return jump+' to pull up   ·   '+lower+' to lower at the edge';
      return 'Shimmy '+left+'   ·   Hold '+left+' + '+jump+' to leap and climb';
    }
    switch(id){
      case 'speed':return atGold;
      case 'lazy':
        if(move==='Lazy vault')return pad || tap ? 'Straighten the stick for the slide' : 'Release A   ·   Keep holding Shift + W';
        if(move==='Speed vault' || move==='Vault' || -w.z>lazyLine.rail)
          return 'Steer '+left+' toward the slide gate';
        if(-w.z>=lazyLine.stripe-.35)return pad || tap ? 'Up-left + '+jump+' now' : 'W + A + Space now';
        return pad || tap ? 'Sprint forward   ·   Aim up-left + '+jump+' at gold' : 'Shift + W   ·   Add A + Space at gold';
      case 'slide':
        if(w.x>r.x+1.5)return 'Steer '+left+' toward the slide gate';
        break;
      case 'balance':return 'Line up with the beam   ·   Hold '+forward+' to balance';
      case 'swing':return w.action===SWING?jump+' on the upswing to release':atGold;
      case 'precision':return -w.z>85?jump+' again from the small block':atGold;
      case 'rebound':return -w.z>97?jump+' just before landing to rebound':atGold;
      case 'rise':return 'Hold '+forward+' to scale the wall   ·   Release to hang';
      case 'ledge':
        if(w.groundY>0 && w.x<r.ledge.x+r.ledge.w/2-r.ledge.lowerReach)return 'Back up to the gold lip   ·   '+lower+' to lower';
        return lower+' at the gold lip to hang   ·   Shimmy '+left;
      case 'corner':
        if(w.action===WALL && w.turnTravel>=TURN_END+kickStart && w.turnTravel<TURN_END+kickEnd)
          return 'Hold '+jump+' now   ·   Release '+forward+' at the ledge';
        return 'Hold '+forward+' around the corner   ·   Hold '+jump+' on gold';
    }
  }
  switch(id){
    case 'vault':return atGold;
    case 'fire':
      if(match.result>0)return low+' to crouch   ·   Keep moving toward the shutter';
      if(!learned('Aim') || !learned('Fire'))return aim+' to aim   ·   '+fire+' to shoot';
      if(!learned('Strafe'))return 'Hold '+aim+' and move sideways to strafe';
      if(!learned('Reload'))return (pad?'X / □':tap?'Tap ammo':'R')+' to reload   ·   '+low+' to crouch';
      return low+' to crouch   ·   Advance to the shutter';
    case 'slide':return sprint+'   ·   '+low+' at the stripe to slide';
    case 'window':case 'gap':return atGold;
    case 'cargo':return 'Hold '+forward+' + '+jump+' at the container to mantle';
    case 'roll':case 'shoulder':return sprint+' off the edge'+(r.range?'   ·   Hold '+jump+' as you fall':' to roll on landing');
    case 'stairs':return w.groundY>1?'Follow the steps up to the ladder':'Go right to walk up   ·   Or '+right+' + '+jump+' from the side';
    case 'ladder':case 'wall':return 'Face the '+id+'   ·   Hold '+forward+' + '+jump+' to climb';
    case 'dive':
      if(w.groundY>1)return forward+' + '+jump+' at the stripe   ·   Land on the pad';
      return w.y>0?'Draw in free fall   ·   Land on the gold pad':sprint+' through the finish';
    case 'low':
      if(k.cover.active<0)return cover+' to take cover at the first crate';
      if(!learned('Peek') || move==='Peek')return aim+' to peek   ·   Release before blind firing';
      if(!learned('Blind fire'))return fire+' without aiming to blind fire';
      return left+' / '+right+' to shuffle   ·   Hold '+cover+' to dash';
    case 'corner':
      if(k.cover.active<0)return cover+' to take cover at the tall container';
      if(learned('Turn corner'))return 'Hold '+cover+' to dash to the last crate';
      if(!learned('Switch shoulder'))return (pad?'Hold LT and tap D-pad right':tap?'Aim and tap Swap':'V')+' to switch shoulders';
      return 'Shuffle to the right end, then push '+forward+' to turn';
    case 'duel':case 'out':
      if(w.groundY>1)return 'Move '+forward+' off the crate toward the finish';
      if(k.cover.active>=0)return 'Hold '+jump+' to climb out of cover';
      if(w.z>-9.4)return cover+' at the last crate   ·   '+jump+' to climb over';
      return match.result>0?'Follow the gold arrows through the finish':aim+' + '+fire+'   ·   Defeat the remaining rivals';
  }
}
