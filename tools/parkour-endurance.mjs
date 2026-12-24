import { mkdir, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { yardLine } from './yard-lines.mjs';
import { TRAVERSAL_VERSION } from '../src/walking/traversal.js';

const { values } = parseArgs({ options: {
  seed: { type:'string', default:'0' }, cases: { type:'string', default:'96' },
  until: { type:'string' }, interval: { type:'string', default:'600' }, out: { type:'string' }
}});
const first=Number(values.seed), size=Number(values.cases);
const end=values.until && Date.parse(values.until), period=Number(values.interval)*1000;
if (!Number.isSafeInteger(first) || first<0 || !Number.isSafeInteger(size) || size<1 || size>10000 ||
    !Number.isSafeInteger(period) || period<1000 || (values.until!==undefined && !(end>Date.now())))
  throw new Error('Expected a nonnegative seed, 1–10000 cases, a positive interval in seconds and a future ISO timestamp');
const out = values.out && resolve(values.out);
if (out) await mkdir(out,{recursive:true});
const iso = () => new Date().toISOString();
const report = {
  version: TRAVERSAL_VERSION, started: iso(), until: values.until, status: 'running',
  first, next: first, batches:0, passed:0, failed:0, ticks:0,
  finishes: { canyon:0, yard:0, swings:0, vaults:0, jumps:0 },
  failures:[], updated:iso()
};
async function publish() {
  report.updated=iso();
  console.log([report.updated, report.status, report.batches+' batches',report.passed+' passed',report.failed+' failed'].join('  '));
  if (out) {
    const path=resolve(out,'report.json');
    await writeFile(path+'.tmp',JSON.stringify(report,null,2)+'\n');
    await rename(path+'.tmp',path);
  }
}
let stopping=false;
const controller=new AbortController();
for (const name of ['SIGTERM','SIGINT']) process.on(name,()=>{ stopping=true; controller.abort(); });
do {
  // Take distinct contiguous samples. Resume with fresh inputs after sleep
  // without running a burst of missed batches when the computer wakes.
  const start=Date.now();
  for (let i=0; i<size && !stopping && (!end || Date.now()<end); i++) {
    const seed=report.next++;
    try {
      const run=yardLine(seed), replay=yardLine(seed);
      if (run.ticks!==replay.ticks || run.signature!==replay.signature) throw new Error('Replay diverged');
      report.passed++;
      report.ticks+=run.ticks+replay.ticks;
      report.finishes[run.canyon?'canyon':'yard']++;
      report.finishes[['swings','vaults','jumps'][run.lane+1]]++;
    } catch(error) {
      const failure={seed, message:error.message, rerun:'node tools/parkour-endurance.mjs --cases 1 --seed '+seed};
      if (report.failures.length<25) report.failures.push(failure);
      console.error(failure);
      report.failed++;
    }
    if (i%24===23) await sleep(1);
  }
  report.batches++;
  if (!end || stopping || Date.now()>=end) break;
  await publish();
  const wait=Math.min(end,Math.max(Date.now()+1000,start+period))-Date.now();
  if (wait>0) await sleep(wait,undefined,{signal:controller.signal}).catch(error=>{
    if (error.name!=='AbortError') throw error;
  });
} while (!stopping && Date.now()<end);
report.status=stopping?'stopped':report.failed?'failed':'passed';
await publish();
if (report.failed) process.exitCode=1;
