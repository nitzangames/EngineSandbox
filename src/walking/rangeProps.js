import { weapons, PISTOL, MACHINE_GUN, SHOTGUN, LAUNCHER, UZI } from './equipment.js';
import { silhouette, swatch } from './propSurface.js';

// Original third-person props. Keep the origin in the firing hand and
// use the same barrel line for the art, the muzzle flash and the reticle.
const black=swatch(0x090b0d,.18), rubber=swatch(0x17191b,.22,.02);
const polymer=swatch(0x25272a,.32,.03), grip=swatch(0x191b1d,.15,.01);
const blued=swatch(0x222831,.57,.47), iron=swatch(0x373c43,.56,.46);
const steel=swatch(0x50575d,.64,.52), worn=swatch(0x81868a,.67,.6);
const white=swatch(0xebe6d1), brass=swatch(0xaf823f,.63,.42);
const walnut=swatch(0x8c4728,.50,.05,1), endgrain=swatch(0x542814,.43,.04,1);
const olive=swatch(0x596043,.37,.14), enamel=swatch(0x353e30,.47,.22);
const red=swatch(0x9d3921,.39,.1);

function pin(g,x,u,y,r=3.5){
  g.dot(black,x,u,y,r+1,12);
  g.dot(steel,x+1.2,u,y,r,12);
  g.line(blued,x+2,u-r*.55,y-r*.35,r*1.1,r*.7,1);
}

// A dark recessed end with a narrow, light-catching crown.
function crown(g,id,start,r,hole,ink=iron){
  const spec=weapons[id-1], y=spec.height*1000, t=spec.tip*1000;
  g.sweep(y,[[start,0,black],[start,r,ink],[t-2,r,ink],[t,r-1.4,steel],
    [t,hole+1,ink],[t-1.4,hole,worn],[t-9,hole,blued],[t-9,0,black]],24);
}

function handle(g,ink=polymer){
  const {panel,trim,line}=g;
  panel(ink,20,[-38,42,-30,22,-31,5,-54,-78,-51,-89,-4,-89,26,14,30,38],4);
  trim(grip,21.6,[-28,0,13,0,-10,-76,-46,-76]);
  for(let j=0;j<9;j++)line(rubber,22.35,-28-2*j,-8-7.5*j,34-j*.65,0,2.1);
  panel(rubber,22.5,[-54,-81,-3,-81,-2,-92,-55,-92],1.4);
  pin(g,22.8,-10,12,3);
}
function guard(g,end,top){
  g.panel(blued,9,[15,1,25,-5,end-9,-5,end,5,end+4,top,end-3,top,end-7,8,end-13,3,17,3],1.25);
  g.panel(iron,4,[32,top,32,top*.62,39,10,48,6,41,15,40,top*.68,47,top],1.2);
}

function pistol(g){
  const {panel}=g;
  handle(g);
  guard(g,86,39);
  // Squared dust cover and polymer frame below a chamfered steel slide.
  panel(polymer,21,[-47,56,-46,39,-34,37,-27,25,16,26,29,37,79,37,90,31,176,35,188,47,188,59],2.4);
  panel(iron,3,[-8,49,26,49,26,45,5,44,0,39,-11,39],.8,-22);
  for(let i=0;i<3;i++)panel(steel,1,[-7,41+i*3,1,41+i*3,2,42+i*3,-7,42+i*3],.18,-24.9);
  pin(g,22.9,44,45);
  panel(blued,16,[102,38,108,30,126,30,126,35,138,35,138,30,166,30,171,39],1.2);
  crown(g,PISTOL,144,13.6,7);
  g.band(blued,49,183,202,7.25,1.1);
}

function slide(g){
  const {panel,trim,top,line,end}=g;
  panel(iron,22.5,[-51,59,-51,95,-46,101,198,101,205,94,205,60,196,55,-39,55],3.1);
  trim(blued,23.7,[-48,61,192,61,202,67,202,71,-48,71]);
  for(let j=0;j<8;j++)line(black,24.1,-40+j*6,66,4,30,3.1);
  for(let j=0;j<5;j++)line(blued,24.2,151+j*7,65,4,30,3.4);
  // Port, hood and extractor on the right. Thumb controls on the left.
  panel(black,2.5,[24,79,26,99,97,99,95,77,33,77],.8,21.8);
  panel(steel,1.6,[30,80,30,97,89,97,89,80],.7,23.1);
  top(blued,104.6,[23,-13,96,-13,96,20,23,20],5,1);
  top(steel,105.5,[29,-10,89,-10,89,18,29,18],3,.6);
  end(blued,54,[-16,67,-16,91,-11,98,11,98,16,91,16,67],6,1.4);
  for(const x of [-12,12]){
    panel(blued,6.8,[-43,102,-43,116,-29,116,-22,103],1.1,x);
    end(white,44.6,[x-2,108,x+2,108,x+2,112,x-2,112],2,.25);
  }
  panel(blued,4,[175,103,178,115,190,115,194,103],1);
  end(white,-176,[ -2,109,2,109,2,114,-2,114],3,.22);
}

function rifleMagazine(g){
  const {panel,trim,line}=g;
  // A shallow curve and narrow foot distinguish the magazine from the handguard.
  panel(steel,15.5,[94,22,159,26,163,-20,171,-55,186,-91,122,-113,106,-73,98,-36],2.2);
  for(let i=0;i<3;i++){
    const u=102+19*i;
    trim(iron,17.1,[u,6+i*2,u+9,7+i*2,u+12,-27,u+19,-58,u+29,-96+i*6,
      u+21,-99+i*6,u+11,-63,u+4,-31],.8);
    line(worn,17.85,u+9,2,3,-30,1.3);
  }
  panel(blued,18.5,[120,-106,185,-86,189,-94,122,-116],1.6);
}

function rifle(g){
  const {panel,trim,line,band,sweep,end}=g;
  const axis=weapons[MACHINE_GUN-1].height*1000;
  handle(g);
  guard(g,86,36);

  // Fixed stock with a separate rubber heel and a recessed sling loop.
  panel(polymer,23,[-328,109,-305,115,-83,115,-56,103,-56,66,-93,61,-152,46,-312,-21,-327,-18],5);
  panel(rubber,25,[-340,111,-324,112,-316,-22,-333,-26],3);
  trim(grip,24.4,[-318,94,-302,103,-87,103,-86,90,-124,82,-278,44,-310,20]);
  trim(iron,26,[-300,1,-293,19,-274,24,-277,8]);
  line(black,27.1,-294,8,14,6,5);
  for(let j=0;j<13;j++){
    const y=-10+9*j,u=334+j*.52;
    end(grip,u,[-16,y,16,y,16,y+3,-16,y+3],8,.45);
  }
  // Upper and lower receiver, raised fences and flush fasteners.
  band(blued,axis,-90,-57,26);
  panel(iron,24,[-71,109,180,109,180,60,166,53,159,20,86,9,76,33,-31,33,-62,60],2.5);
  panel(blued,25,[-56,64,-47,42,78,42,84,24,166,32,177,66],1.4);
  panel(iron,26,[-63,63,-64,105,177,107,178,63],2.2);
  line(steel,27.3,-49,65,213,0,2.4);
  panel(iron,26.7,[82,42,168,51,165,21,87,10],1.8);
  trim(blued,28,[85,18,165,29,165,20,87,11]);
  pin(g,28,-32,56,4);pin(g,28,155,55,4);
  panel(black,2.2,[6,78,14,75,116,75,123,82,120,98,8,98],.8,25.9);
  panel(steel,1.8,[15,82,113,82,113,94,15,94],.5,27.4);
  panel(blued,1.5,[10,69,122,69,122,82,10,82],1.1,28.3);
  band(iron,72,10,116,3.5,.6,30,10);
  panel(iron,5,[-14,72,-3,88,6,100,9,75],1.5,27);
  panel(blued,3,[35,64,35,92,47,92,48,66],1,-27.5);
  panel(iron,4,[28,84,50,84,50,94,28,94],1,-29);
  line(black,27.8,2,51,19,0,7);
  pin(g,29,2,51,4);
  g.dot(red,27.7,-4,59,1.8);
  // The daylight under the carry handle and front sight is visible in the HUD.
  panel(blued,15,[-58,107,-53,154,-42,163,120,163,166,106,143,106,112,145,-33,145,-34,106],2.6);
  panel(iron,18,[-59,154,123,154,128,166,-58,166],1.5);
  panel(iron,22,[-64,147,-64,176,-28,175,-15,158,-18,145],1.8);
  pin(g,24,-44,158,10);
  g.dot(blued,26.7,-44,158,5);
  for(const x of [-14,14])panel(blued,4,[-59,173,-59,187,-39,187,-25,173],1,x);
  end(iron,65,[-8,164,-8,178,8,178,8,164],7,1);
  end(black,66.3,[-3,170,-3,175,3,175,3,170],2,.5);
  // Ribbed, tapered black handguard, thin exposed barrel, front post.
  band(blued,axis,156,652,12,2);
  band(iron,axis,169,192,35,2.2);
  sweep(axis,[[187,0,black],[187,32,grip],[202,34,polymer],[446,26,polymer],
    [462,24,polymer],[462,0,black]],24);
  for(let i=0;i<16;i++)band(polymer,axis,202+i*15.5,209+i*15.5,36.4-i*.49,1.7,0,24);
  for(let j=0;j<9;j++){
    const u=217+j*25;
    g.top(black,126-j*.78,[u,-4,u+12,-4,u+12,4,u,4],6,.8);
  }
  band(blued,axis,451,466,28,2);
  band(iron,axis,471,486,19,1.6);
  band(iron,axis,521,538,18,1.5);
  panel(iron,10,[468,105,500,162,520,163,536,97,522,97,510,147,505,147,483,104],1.6);
  panel(iron,13,[474,91,474,106,538,106,538,87],1);
  for(const x of [-9,9])panel(blued,3,[496,153,502,180,514,180,518,153],1.4,x);
  panel(steel,3,[506,158,507,176,511,176,512,158],.4);
  band(iron,axis,547,620,13,1.1);
  band(blued,axis,625,640,15,1.5);
  crown(g,MACHINE_GUN,638,15.5,6,blued);
  for(const x of [-1,1])for(const v of [-6,6]){
    panel(black,1.6,[650,axis+v-2,679,axis+v-2,679,axis+v+2,650,axis+v+2],.6,13*x);
  }
  band(iron,axis,642,647,16.6,1);
}

function pump(g){
  const {panel,trim,line,band,end}=g;
  const axis=weapons[SHOTGUN-1].height*1000;
  // Rounded walnut comb and a pistol wrist under the action.
  panel(walnut,23,[-342,82,-302,100,-244,102,-180,95,-97,71,-72,68,-47,86,-15,82,
    24,42,13,-10,-8,-78,-48,-77,-55,-64,-37,0,-59,19,-103,22,-164,9,-286,-40,-341,-53],6);
  trim(endgrain,24.4,[-84,50,-75,62,-51,70,-16,60,-8,32,-24,22,-50,31]);
  trim(endgrain,24.6,[-33,0,10,3,-10,-67,-46,-66]);
  for(let j=0;j<6;j++)line(walnut,25.5,-33-j*2,-8-j*10,33-j*1.4,4,2.2);
  panel(rubber,24,[-51,-76,-6,-76,-7,-84,-51,-84],1.6);
  panel(endgrain,26,[-346,84,-332,90,-330,-54,-346,-55],2);
  panel(rubber,28,[-363,79,-346,84,-344,-54,-361,-51,-365,-6],3);
  for(const y of [-29,55])end(black,366,[-5,y-4,5,y-4,5,y+4,-5,y+4],7,1);
  panel(iron,7,[-290,-40,-288,-56,-269,-51,-266,-35,-272,-33,-273,-47,-283,-49,-284,-38],1);
  guard(g,92,36);
  // Rounded blued steel receiver with a bright bolt inside the port.
  panel(blued,25,[-62,76,-47,97,-24,106,177,106,183,97,183,23,115,22,82,30,9,30,-25,44],4);
  panel(iron,22,[-52,91,-27,110,178,110,186,97,5,97],2);
  trim(iron,26.3,[-40,55,-45,76,-20,97,169,97,177,89,177,31,116,31,78,39,2,39]);
  panel(black,2,[32,66,39,59,145,59,153,68,153,89,47,89,32,80],1.2,25.9);
  panel(steel,1.6,[38,67,46,63,142,63,145,70,145,85,48,85,38,78],.9,27.3);
  panel(worn,1,[54,76,141,76,141,83,54,83],.4,28.5);
  panel(blued,1.7,[128,62,150,62,150,68,128,68],.5,28.8);
  pin(g,28,-9,57,3);pin(g,28,106,45,3);
  for(let i=0;i<5;i++)line(blued,27.6,-30+i*7,67,5,12,2.2);
  g.top(iron,113,[-29,-5,180,-5,180,5,-29,5],4,.7);
  // Two distinct tubes with a slim barrel rib and bead sight.
  crown(g,SHOTGUN,168,17.5,12,blued);
  panel(iron,5,[169,108,706,108,706,112,170,112],.75);
  for(let i=0;i<9;i++){
    const u=194+i*62;
    panel(blued,4,[u,101,u+17,101,u+17,109,u,109],.5);
  }
  panel(brass,3,[688,112,688,117,694,117,694,112],1.4);
  band(blued,30,152,619,17);
  band(iron,30,601,629,20);
  for(let i=0;i<4;i++)band(blued,30,606+i*5,608+i*5,21,.5);
  for(const y of [30,axis])band(iron,y,549,564,20.5);
  panel(blued,13,[550,43,563,43,563,76,550,76],1);
}

function foreEnd(g){
  const {band,sweep}=g;
  // A single turned contour preserves a rounded, grooved fore-end.
  const wood=[[254,0,black],[254,23,endgrain],[262,31,walnut],[272,33,walnut]];
  for(let i=0;i<10;i++){
    const u=279+i*12;
    wood.push([u,33,walnut],[u+2,30,endgrain],[u+5,30,endgrain],[u+7,33,walnut]);
  }
  wood.push([404,33,walnut],[416,30,walnut],[421,23,endgrain],[421,0,endgrain]);
  sweep(30,wood,24);
  band(iron,30,418,428,24);
}

function launcher(g){
  const {panel,band,sweep}=g;
  const y=weapons[LAUNCHER-1].height*1000,x=42;
  // Shoulder tube. The flared rear bell is open in the follow camera.
  sweep(y,[[-477,0,black],[-477,49,rubber],[-531,72,blued],[-534,76,steel],
    [-534,82,iron],[-528,85,iron],[-516,85,blued],[-506,78,iron],[-372,44,blued],
    [-335,39,iron],[248,39,blued],[253,37,steel],[253,30,iron],[230,28,rubber],[230,0,black]],32,x);
  band(iron,y,-395,-382,53,2,x,32);
  // Oiled wood heat shield with dark retaining bands.
  sweep(y,[[-351,0,black],[-351,46,endgrain],[-335,54,walnut],[-77,54,walnut],
    [-66,48,endgrain],[-66,0,black]],24,x);
  for(const u of [-345,-225,-92]){
    band(blued,y,u,u+17,57,2,x,24);
    band(iron,y,u+3,u+5,58,.5,x,24);
  }
  for(const side of [-1,1])for(const h of [-12,12]){
    panel(endgrain,1.65,[-332,y+h-1,-332,y+h+1,-85,y+h+1,-85,y+h-1],.25,x+side*51);
  }
  for(const u of [-45,70,191,231])band(iron,y,u,u+15,44,2,x,24);
  // Distinct grips sit on the two existing hand contacts.
  panel(blued,31,[-44,163,212,163,208,110,189,93,68,95,46,66,-40,66],3,23);
  panel(iron,23,[-49,109,88,110,77,44,50,30,-33,29,-42,52],3);
  handle(g,endgrain);
  guard(g,78,41);
  panel(iron,27,[134,110,161,134,204,136,197,43,154,32],3,-19);
  panel(iron,21,[137,88,144,108,173,89,197,33,191,12,150,10],2,-50);
  panel(walnut,22,[150,44,195,44,193,-21,182,-81,142,-79,138,-64],4,-53);
  for(const s of [-1,1]){
    panel(endgrain,1.7,[159,29,186,29,184,-21,175,-68,147,-68],.8,-53+s*21.7);
  }
  pin(g,25,58,65,5);
  pin(g,25,-21,70,4);
  // Raised post and offset black optic with rubber eyecup.
  panel(iron,7,[189,219,192,282,205,282,211,217],1.9,x);
  panel(blued,15,[187,271,192,294,204,294,210,271],1.5,x);
  panel(steel,3,[194,290,195,301,201,301,202,290],.6,x);
  panel(iron,19,[-67,188,51,190,53,234,21,266,-38,263,-60,222],3,-4);
  sweep(269,[[-145,0,black],[-145,19,black],[-159,23,rubber],[-159,30,rubber],
    [-144,30,rubber],[-124,21,grip],[-65,20,blued],[-48,27,iron],
    [39,27,blued],[59,34,iron],[87,34,blued],[89,30,iron],[89,25,black],[81,23,enamel],[81,0,black]],24,-9);
  for(const u of [-107,-95,-83])band(rubber,269,u,u+6,24,1,-9);
  band(iron,269,59,67,35,1,-9);
  panel(blued,14,[-19,286,-19,307,5,307,5,286],1.2,-9);
  panel(iron,17,[-22,303,-22,317,8,317,8,303],1.5,-9);
}

// The round is a separate visual so the tube can be empty during reload.
function launcherRound(g){
  const y=weapons[LAUNCHER-1].height*1000,x=42;
  g.sweep(y,[[235,0,black],[235,22,blued],[282,22,iron],[290,25,enamel],[372,63,olive],
    [399,66,olive],[416,65,olive],[525,33,olive],[561,16,enamel],
    [568,14,iron],[581,14,steel],[590,9,iron],[590,0,steel]],32,x);
  g.band(enamel,y,376,390,67,1.6,x,32);
  g.band(olive,y,398,410,67,1.4,x,32);
  g.band(brass,y,427,432,63,.8,x,32);
}

function uziMagazine(g){
  const {panel,line}=g;
  // Long narrow straight magazine in the grip, with a rolled metal heel.
  panel(iron,14,[-41,-57,-7,-57,-22,-184,-56,-184],2);
  panel(blued,17,[-57,-180,-20,-180,-20,-188,-57,-188],1.7);
  for(const u of [-30,-17])line(blued,15.5,u,-94,-10,-77,3);
}

function uzi(g){
  const {panel,trim,band,line,top,end}=g;
  const y=weapons[UZI-1].height*1000;
  // Slim folding stock with an open joint and a pressed steel butt plate.
  for(const x of [-14,14]){
    panel(iron,4.5,[-313,58,-282,58,-212,89,-131,89,-109,72,-118,62,-209,71,-276,40,-313,40],2,x);
    panel(blued,4,[-300,11,-270,11,-208,64,-135,66,-122,53,-203,49,-264,-5,-300,-5],1.6,x);
  }
  panel(iron,16,[-318,62,-303,56,-280,-53,-299,-60],2);
  panel(grip,18,[-323,62,-313,62,-293,-57,-303,-59],2);
  end(blued,323,[-15,48,-15,57,15,57,15,48],11,1);
  pin(g,20,-212,72,6);
  panel(polymer,21,[-35,40,-42,-86,-4,-86,14,20,22,39],3);
  trim(grip,22.3,[-28,11,9,11,-8,-72,-38,-72]);
  for(let i=0;i<8;i++)line(polymer,23.6,-27-i,-9-i*8,27,-1,2.2);
  panel(blued,22,[-39,3,-42,-21,-44,-59,-51,-60,-48,13],1.4);
  guard(g,85,36);
  // Blunt square receiver, stamped channels and a raised cocking knob.
  panel(iron,25,[-137,47,-137,114,192,114,195,47,65,47,52,30,-50,30,-58,47],3.4);
  panel(blued,27,[-139,104,-138,123,184,123,190,103],1.8);
  panel(blued,25.7,[-140,49,-140,116,-127,116,-127,49],1.6);
  panel(black,2,[-11,75,-11,109,79,109,79,75],.7,25.5);
  panel(steel,1.5,[-8,79,-8,103,58,103,58,79],.55,26.7);
  for(const v of [73,93])line(blued,26.5,-118,v,78,0,5);
  line(blued,26.7,-103,57,154,0,4);
  line(steel,27,-101,61,90,0,1.4);
  pin(g,27.5,-122,70,6);pin(g,27,-24,44,3);
  top(iron,127,[-86,-14,116,-14,116,14,-86,14],6,1.4);
  top(black,128.2,[-78,-5,109,-5,109,5,-78,5],3,.6);
  panel(blued,9,[22,126,22,143,36,143,36,126],1.4);
  panel(iron,19,[13,140,13,149,46,149,46,140],2);
  // Paired sight ears leave an open channel down the top.
  for(const u of [-112,144])for(const x of [-17,17]){
    panel(iron,3,[u-12,121,u-12,149,u-5,157,u+10,157,u+20,122],1.4,x);
  }
  panel(blued,4,[145,124,145,151,152,151,152,124],.85);
  panel(blued,8,[-114,124,-114,151,-106,151,-106,124],1);
  panel(polymer,29,[86,15,86,70,182,70,194,61,187,3,99,3],3.6);
  for(let j=0;j<7;j++)line(grip,30.3,100+j*12,15,3,42,6);
  pin(g,31.3,91,48,3);
  band(blued,y,181,213.4,24,2);
  for(let i=0;i<4;i++)band(iron,y,194+i*5,197+i*5,26,.7);
  crown(g,UZI,208,12.5,6,blued);
  band(iron,y,214,221,15,1);
}

export function buildWeapon(id) {
  const g=silhouette();
  if(id===PISTOL)pistol(g);
  else if(id===MACHINE_GUN)rifle(g);
  else if(id===SHOTGUN)pump(g);
  else if(id===LAUNCHER)launcher(g);
  else uzi(g);
  const model=g.finish(weapons[id-1].name);
  if(id===PISTOL || id===SHOTGUN){
    const part=silhouette();
    if(id===PISTOL)slide(part);
    else foreEnd(part);
    const piece=part.finish('Action').children[0];
    piece.name='Action';
    model.add(piece);
  }
  const ammo=id===MACHINE_GUN ? rifleMagazine : id===UZI ? uziMagazine : id===LAUNCHER ? launcherRound : null;
  if(ammo){
    const part=silhouette();
    ammo(part);
    const piece=part.finish('Ammo').children[0];
    piece.name='Ammo';
    model.add(piece);
  }
  return model;
}
