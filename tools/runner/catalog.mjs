// Build both README sheets from the current transparent picker renders.
// Run after review.mjs against the local studio server.
import { chromium } from '@playwright/test';
import { runners } from '../../src/walking/runner.js';

const browser = await chromium.launch({ channel:'chrome', headless:true });
try {
  const page = await browser.newPage({viewport:{width:1800,height:2328}});
  await page.goto(new URL('credits.html', process.env.SANDBOX_URL || 'http://127.0.0.1:5190/').href);
  await page.setContent(`<!doctype html><style>
    body{margin:0;background:#10243d;font-family:system-ui;color:white}
    main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;padding:18px}
    section{display:flex;flex-direction:column;justify-content:flex-end;border-radius:14px;overflow:hidden;background:#1d3655}
    article{height:474px;display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(#fff3,transparent)}
    img{height:100%;width:100%;object-fit:contain;object-position:bottom}
    h2{font-size:28px;margin:12px 20px 0}p{font-size:20px;margin:0 20px 15px;color:#cee2ff}
    .strip article{height:390px}.strip h2,.strip p{display:none}
  </style><main></main>`);
  await page.evaluate(async roster => {
    const grid = document.querySelector('main');
    for (const {name,theme,id,color} of roster) {
      const tile=document.createElement('section'), art=document.createElement('article');
      const image=new Image(), title=document.createElement('h2'), subtitle=document.createElement('p');
      image.src='/characters/cards/'+id+'.png';
      art.style.backgroundColor=color;
      title.textContent=name;
      subtitle.textContent=theme;
      art.append(image);
      tile.append(art,title,subtitle);
      grid.append(tile);
    }
    await Promise.all([...document.images].map(image=>image.decode()));
  },runners.filter(r=>r.theme));
  const shot = name=>page.locator('main').screenshot({path:'docs/images/mascot-'+name+'.jpg',quality:95});
  await shot('roster');
  await page.evaluate(()=>{
    document.querySelector('main').className='strip';
    for (const tile of document.querySelectorAll('section:nth-child(n+6)')) tile.remove();
  });
  await shot('preview');
} finally {
  await browser.close();
}
