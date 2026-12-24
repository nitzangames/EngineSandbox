import * as T from 'three';
import {forms,v} from './forms.js';

// Model the lead rider in the same local coordinates as the padded bar.
export function leadRider(car){
 const f=forms(car),skin='#bb8465',sunSkin='#c69070',sleeve='#e1d3af',trousers='#3f6469';
 f.put('ball',v(0,.91,.015),v(.215,.32,.15),sleeve);
 for(const s of [-1,1]){
  f.beam(v(s*.115,.72,.02),v(s*.142,.68,-.36),.089,trousers);
  f.beam(v(s*.142,.68,-.36),v(s*.15,.42,-.43),.075,trousers);
  const shoulder=v(s*.205,1.1,-.015),elbow=v(s*.31,.87,-.29),wrist=v(s*.265,.925,-.681);
  f.beam(shoulder,elbow,.061,skin);f.beam(shoulder,shoulder.clone().lerp(elbow,.61),.078,sleeve);
  f.put('ball',elbow,v(.061,.061,.065),skin);
  f.put('ball',elbow.clone().lerp(wrist,.47),v(.053,.057,elbow.distanceTo(wrist)*.54),skin,new T.Quaternion().setFromUnitVectors(v(0,0,-1),wrist.clone().sub(elbow).normalize()));
  f.beam(wrist,v(s*.25,.964,-.747),.042,skin);
  f.put('ball',v(s*.251,.971,-.751),v(.053,.037,.078),sunSkin,[.16,s*.10,-s*.08]);
  for(let j=0;j<4;j++){
   const x=s*(.221+j*.0175),y=.984-.006*Math.abs(j-1),z=-.79+.003*j;
   const knuckle=v(x,y,z),joint=v(x,y-.019,z-.021),tip=v(x,.932+.003*j,z-.015);
   f.put('ball',knuckle,v(.011,.014,.021),sunSkin);f.beam(knuckle,joint,.011,skin);f.beam(joint,tip,.009,skin);f.put('ball',tip,v(.009,.01,.009),skin);
  }
  f.beam(v(s*.222,.962,-.732),v(s*.198,.947,-.771),.015,sunSkin);
  const a=wrist.clone().lerp(elbow,.1),b=wrist.clone().lerp(elbow,.19);f.beam(a,b,.052,s<0?'#30464a':'#cc8950');
  if(s<0){f.put('disk',a.clone().lerp(b,.5).add(v(0,.049,0)),v(.029,.014,.029),'#bdaf8b');f.put('disk',a.clone().lerp(b,.5).add(v(0,.057,0)),v(.023,.008,.023),'#273b3d');}
 }
 f.flush();const head=new T.Group(),g=forms(head);g.put('ball',v(0,1.398,.014),v(.108,.153,.109),skin);g.put('ball',v(0,1.47,.037),v(.114,.094,.111),'#483d32');g.beam(v(0,1.14,.018),v(0,1.29,.014),.061,skin);g.flush();car.add(head);return head;
}
