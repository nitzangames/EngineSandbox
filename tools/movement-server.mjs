import { mkdir, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

// Local development only. Accept numeric game samples from this origin.
// The client never supplies a path or a filename.
export function movementServer() {
  return {
    name: 'walking-studio-recordings',
    apply: 'serve',
    configureServer(server) {
      const folder = resolve(server.config.root, 'artifacts/walking/movements');
      server.middlewares.use('/__walking/record', async (req,res) => {
        const reject = code => { res.statusCode = code; res.end(); };
        const host = req.headers.host;
        if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
            !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
            req.headers.origin !== 'http://'+host) return reject(403);
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return reject(400);
        let take;
        try {
          let data = '';
          req.setEncoding('utf8');
          for await (const chunk of req) {
            data += chunk;
            if (data.length > 4_000_000) return reject(413);
          }
          take = JSON.parse(data);
          const {session, reason, count, ticks, drill, columns} = take;
          if (!/^[0-9a-f]{16}$/.test(session) || typeof session !== 'string' ||
              !['landing','manual','stop'].includes(reason) || typeof drill !== 'string' || !/^[a-z0-9-]{0,48}$/.test(drill) ||
              !Number.isSafeInteger(ticks) || !Number.isInteger(count) || count<1 || count>600 || ticks<count ||
              take.hz!==60 || !Array.isArray(columns.jumpTap) || !Array.isArray(columns.speed) ||
              Object.keys(columns).length>320 || !Object.entries(columns).every(([name,values]) =>
                /^[a-zA-Z][a-zA-Z0-9_]{0,48}$/.test(name) && Array.isArray(values) &&
                values.length===count && values.every(Number.isFinite))) return reject(400);
          take = {session,reason,count,ticks,drill,hz:60,columns};
        } catch { return reject(400); }
        try {
          await mkdir(folder,{recursive:true});
          const id = randomUUID();
          const file = resolve(folder,id+'.json');
          await writeFile(file+'.tmp',JSON.stringify(take),{flag:'wx'});
          await rename(file+'.tmp',file);
          res.setHeader('Content-Type','application/json');
          res.end(JSON.stringify({id}));
        } catch { reject(500); }
      });
    }
  };
}
