// Stack each pair into a single video so frame stepping cannot desynchronize
// two decoders. The resulting folder also opens offline via index.html.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [before,after,out,...routes]=process.argv.slice(2);
assert.ok(out,'Usage: node tools/animation-compare.mjs before after output [routes...]');
const page=await readFile(new URL('./animation-review.html',import.meta.url),'utf8');
const files=await readdir(after);
const names=routes.length ? routes : files.filter(f=>f.endsWith('.mp4')).map(f=>f.slice(0,-4));
assert.ok(names.length,'Set VIDEO_LABEL during capture to generate movies.');
await mkdir(out,{recursive:true});
const frameCount=file=>Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0',
  '-show_entries','stream=nb_frames','-of','default=nw=1:nk=1',file],{encoding:'utf8'}).split('\n')[0]);

for(const name of names){
  assert.ok(/^[a-z-]+$/.test(name) && page.includes("['"+name+"',"),'Unknown action '+name);
  const [a,b]=[before,after].map(dir=>join(dir,name+'.mp4'));
  const frames=frameCount(a);
  assert.ok(frames>0 && frames===frameCount(b),name+' frame count differs');
  const [oldTrace,newTrace]=await Promise.all([before,after].map(async dir=>
    JSON.parse(await readFile(join(dir,name+'.json'),'utf8'))));
  assert.equal(oldTrace.length,newTrace.length);
  for(const [i,s] of oldTrace.entries()){
    const n=newTrace[i];
    assert.equal(s.frame,n.frame);
    assert.equal(s.character,n.character);
    assert.ok(Math.hypot(s.x-n.x,s.y-n.y,s.z-n.z)<.001,name+' position differs at '+s.frame);
  }
  execFileSync('ffmpeg',['-y','-loglevel','error','-i',a,'-i',b,'-filter_complex','[0:v][1:v]vstack=inputs=2',
    '-an','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',
    join(out,name+'.mp4')]);
  console.log(name,frames,'frames');
}
const html=page.replace('/* selected clips */true',JSON.stringify(names)+'.includes(c[0])');
await writeFile(join(out,'index.html'),html);
