import { chromium } from '@playwright/test';
import { SPEED_VAULT, LAZY_VAULT } from '../src/walking/vault.js';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { TURN_END } from '../src/walking/wallTurn.js';
import { turnLips, kickStart, kickEnd, ascentLedges, swingLine, wallJumpStripe, wallGap, wallLip, drills, yardLane, yardHeight, yardExit, yardGaps, yardLip, yardRails, gardenDecks, gardenStripe } from '../src/parkour/layout.js';
import { HANG, LEDGE_JUMP, REACH, SWING, WALL, UP, PRECISION, DEEP, SHOULDER, ROLL, HARD } from '../src/walking/traversal.js';
const base = process.env.WALK_URL || 'http://127.0.0.1:5190/walking/';
const out = process.env.SHOTS || 'artifacts/parkour';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const p = await browser.newPage({ viewport: { width: 1140, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(9300);
const snap = (name) => p.screenshot({ path: out + '/' + name + '.png' });
// A screenshot can take longer than the next grip or release window.
// Start the following input observation immediately and keep the same
// assertions. Flush the captures before resetting or leaving this drill.
const pending = [];
const captureDuringPlay = name => pending.push(snap(name).catch(e => errors.push(e.message)));
const finishCaptures = async () => { await Promise.all(pending.splice(0)); };
const sample = () =>
  p.evaluate(() => {
    const { x, z, groundY, y, action, impact, slide, vaultTime, speed } = window.__walking.sample();
    return { x, z, groundY, y, action, impact, slide, vaultTime, speed };
  });
const mode = (n) => p.waitForFunction((n) => window.__walking.sample().action === n, n);
const run = async (drill) => {
  const yardSide = drill === 'yard-swings' ? -1 : drill === 'yard-jumps' ? 1 : 0;
  const name = yardSide ? 'playground' : drill === 'deep' ? 'roll' : drill === 'kick' ? 'wall' : drill === 'slide-jump' ? 'slide'
    : drill === 'rebound-landed' ? 'rebound' : drill === 'precision-link' ? 'precision'
    : drill === 'beam-jump' || drill === 'beam-hold' ? 'balance' : drill === 'edge-climb' || drill === 'jump-climb' ? 'vertical' : drill;
  await p.goto(base + '?start=' + name + '&compare=1');
  await p.waitForFunction(() => window.__walking?.sample().comparison, undefined, { timeout: 30000 });
  if (name === 'ladder' || name === 'high-wall') {
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().climbReady);
    await p.keyboard.down('Space');
    await mode(UP);
    await p.keyboard.up('w');
    await p.waitForFunction(() => window.__walking.sample().y > .75);
    await snap(name + '-follow');
    await p.keyboard.press('c');
    await mode(0);
    await p.waitForFunction(() => !window.__walking.sample().y);
    await p.keyboard.up('Space');
    await p.keyboard.press('r');
    await p.waitForFunction(z => window.__walking.sample().z === z && !window.__walking.sample().impact, drills[name].z);
    await p.click('#orbit');
    await p.mouse.move(540,300);
    await p.mouse.down();
    // The camera can pass all the way through a thin ladder if only the
    // end point of the boom is tested. Look back at the runner from the face.
    await p.mouse.move(933,300,{steps:10});
    await p.waitForFunction(() => Math.cos(window.__walking.sample().viewAngle)<-.998);
    await snap(name + '-orbit');
    assert.ok(await p.evaluate(()=>window.__walking.sample().cameraDistance<4));
    await p.mouse.move(690,321,{steps:8});
    await p.mouse.up();
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().climbReady);
    await p.keyboard.down('Space');
    await mode(UP);
    await p.keyboard.up('w');
    await p.waitForFunction(() => window.__walking.sample().y > 1.35);
    await snap(name + '-step');
    await p.keyboard.down('Shift');
    await p.waitForFunction(() => window.__walking.sample().y > 3.1);
    captureDuringPlay(name + '-sprint');
    await p.waitForFunction(() => window.__walking.sample().vaultTime < .5);
    await p.keyboard.up('Shift');
    await p.keyboard.up('Space');
    await p.waitForFunction(() => window.__walking.sample().vaultTime > .32);
    await snap(name + '-pull');
    await p.waitForFunction(() => window.__walking.sample().vaultTime === .96);
    const top = await sample();
    assert.ok(!top.action && !top.y && top.groundY > 6 && !top.speed);
    await snap(name + '-top');
    await finishCaptures();
    console.log('PASS', drill, 'drop, retry, sprint and pull-up');
    return;
  }
  if (!['footwork', 'lower', 'wall', 'walls', 'kick', 'chain', 'edge-climb', 'beam-hold', 'gardens', 'ledges', 'ascent', 'corner', 'canyon', 'yard-jumps', 'yard-swings'].includes(drill)) {
    await p.getByRole('button', { name: 'Orbit', exact: true }).click();
    await p.mouse.move(540, 300);
    await p.mouse.down();
    await p.mouse.move(drill === 'hang' || name === 'vertical' ? 655 : 706, 318, { steps: 9 });
    await p.mouse.up();
  }
  if (name==='canyon' || yardSide) {
    await p.keyboard.press('t');
    await p.waitForFunction(()=>document.querySelector('#yard-time').getAttribute('aria-pressed')==='true');
  }
  if (drill === 'footwork') {
    await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().speed > 5.69);
    await p.waitForTimeout(250);
    const full = await sample();
    await p.keyboard.up('w');
    await p.keyboard.up('Shift');
    await p.waitForFunction(() => window.__walking.sample().drive < -.55);
    await snap('brake');
    await p.waitForFunction(() => window.__walking.sample().weight === 0);
    const stop = await sample();
    assert.ok(full.z - stop.z > 1 && full.z - stop.z < 1.6);
    await p.keyboard.down('q');
    await p.mouse.move(320, 340);
    await p.mouse.down();
    await p.mouse.move(665, 340, { steps: 7 });
    await p.mouse.up();
    await p.waitForFunction(() => {
      const w = window.__walking.sample();
      return w.leftLift + w.rightLift > .6;
    });
    await snap('pivot');
    await p.waitForFunction(() => {
      const w = window.__walking.sample();
      return !w.leftYaw && !w.rightYaw && !w.pivotFoot;
    });
    const yaw = await p.evaluate(() => window.__walking.sample().yaw);
    assert.ok(Math.abs(yaw - Math.PI) > 1);
    assert.equal((await sample()).z, stop.z);
    for (const key of ['a', 'd', 's']) {
      await p.keyboard.down(key);
      await p.waitForFunction(key => {
        const w = window.__walking.sample();
        return (key === 'a' ? w.leftStep : key === 'd' ? w.rightStep : w.backStep) > .95;
      }, key);
      assert.equal(await p.evaluate(() => window.__walking.sample().yaw), yaw);
      await p.keyboard.up(key);
    }
    await p.keyboard.up('q');
    await p.keyboard.press('r');
    await p.waitForFunction(() => window.__walking.sample().z === 12);
    await p.mouse.move(360,350);
    await p.mouse.down();
    await p.mouse.move(555,350,{steps:10});
    await p.mouse.up();
    await p.waitForFunction(() => window.__walking.sample().viewAngle < -1.5);
    assert.equal(await p.evaluate(() => window.__walking.sample().yaw),Math.PI);
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().vx > 2.65);
    await p.keyboard.up('w');
    await p.keyboard.down('s');
    await p.waitForFunction(() => {
      const w = window.__walking.sample();
      return w.vx < -2.65 && Math.sin(w.yaw) < -.999 && w.backStep < .001;
    });
    await snap('adventure-reverse');
    await p.keyboard.up('s');
  } else if (drill==='corner') {
    await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    await mode(WALL);
    await p.waitForFunction(()=>window.__walking.sample().turnAngle>.33);
    captureDuringPlay('corner-bend');
    // React to the on-screen cue, including its first available frame.
    await p.waitForFunction(()=>document.querySelector('#lesson').classList.contains('release'));
    const exit=await p.evaluate(()=>window.__walking.sample());
    assert.ok(exit.vx < -4 && Math.abs(exit.vz)<.01 && exit.cameraDistance>4);
    assert.ok(exit.turnTravel>=TURN_END+kickStart-.09 && exit.turnTravel<=TURN_END+kickEnd);
    await p.keyboard.press('Space');
    await p.waitForFunction(()=>window.__walking.sample().wallKick>.4);
    captureDuringPlay('corner-kick');
    await mode(HANG);
    await p.keyboard.up('w');
    await p.keyboard.up('Shift');
    await snap('corner-grip');
    assert.equal(await p.evaluate(()=>window.__walking.sample().vaultTop),turnLips[0].frontY);
    await p.keyboard.down('a');
    await p.keyboard.down('Space');
    await mode(LEDGE_JUMP);
    await p.keyboard.up('a');
    await p.waitForFunction(()=>window.__walking.sample().actionTime>.4);
    captureDuringPlay('corner-leap');
    await mode(0);
    await p.keyboard.up('Space');
    await p.waitForFunction(y => {
      const w=window.__walking.sample();
      return w.groundY===y && !w.y && w.vaultTime===.96;
    },turnLips[1].frontY);
    await snap('corner-summit');
  } else if (drill === 'ascent' || drill === 'ledges') {
    if (drill === 'ascent') {
      await p.keyboard.down('Shift');
      await p.keyboard.down('w');
      for (let i=0; i<3; i++) {
        await p.waitForFunction(wall => {
          const w=window.__walking.sample();
          return w.action===wall && w.actionTime>.24;
        }, WALL);
        captureDuringPlay('ascent-wall-'+(i+1));
        if (i<2) {
          await p.keyboard.press('Space');
          await mode(0);
        }
      }
      await mode(HANG);
      await p.keyboard.up('w');
      await p.keyboard.up('Shift');
    }
    await mode(HANG);
    await snap(drill+'-grip');
    for (let i=1; i<=3; i++) {
      const dir = i===3 ? 's' : 'a';
      const pull = i===3 && drill==='ascent';
      // On the full route, keep the direction held between jumps.
      if (drill!=='ascent' || i!==2) await p.keyboard.down(dir);
      await p.keyboard.down('Space');
      await mode(LEDGE_JUMP);
      if (drill!=='ascent' || i!==1) await p.keyboard.up(dir);
      if (!pull) await p.keyboard.up('Space');
      await p.waitForFunction(n => {
        const w=window.__walking.sample();
        return w.action===n && w.actionTime>.4;
      }, LEDGE_JUMP);
      captureDuringPlay(drill+'-jump-'+i);
      if (pull) {
        await mode(0);
        await p.keyboard.up('Space');
      } else {
        await p.waitForFunction(n=>{
          const w=window.__walking.sample();
          return w.action===n && w.actionTime>.12;
        },HANG);
        assert.equal(await p.evaluate(()=>window.__walking.sample().vaultTop), ascentLedges[i].frontY);
        await snap(drill+'-grip-'+i);
      }
    }
    if (drill==='ledges') await p.keyboard.press('Space');
    await p.waitForFunction(y => {
      const w=window.__walking.sample();
      return w.groundY===y && !w.y && w.vaultTime===.96;
    },ascentLedges[3].frontY);
    await snap(drill+'-summit');
  } else if (drill === 'jump-wall') {
    await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    await p.waitForFunction(z => window.__walking.sample().z <= z, wallJumpStripe);
    await p.keyboard.down('Space');
    await p.waitForFunction(() => {
      const w = window.__walking.sample();
      return !w.action && w.y > 0;
    });
    captureDuringPlay('jump-wall-flight');
    await mode(WALL);
    await p.waitForFunction(() => window.__walking.sample().actionTime > .38);
    assert.equal((await sample()).action, WALL);
    await snap('jump-wall-plant');
    await p.keyboard.up('Space');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => window.__walking.sample().wallKick > .4);
    await p.waitForTimeout(160);
    await snap('jump-wall-kick');
    await p.waitForFunction(() => !window.__walking.sample().y);
    assert.ok((await sample()).x < drills['jump-wall'].x - 1);
    await p.keyboard.up('w');
    await p.keyboard.up('Shift');
  } else if (drill === 'jump-climb') {
    // Reach the wall while the takeoff foot is still loaded. The same
    // press has to start the ascent without bouncing or kicking back.
    await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().z < -1.7);
    await p.keyboard.down('Space');
    await p.waitForFunction(() => {
      const s = window.__walking.sample();
      return s.jumpTime > 0 && s.jumpTime < .24 && !s.action;
    });
    await mode(UP);
    await p.waitForFunction(() => window.__walking.sample().actionTime > .12);
    captureDuringPlay('jump-climb');
    await mode(REACH);
    captureDuringPlay('jump-climb-grip');
    await p.waitForFunction(() => {
      const s = window.__walking.sample();
      return !s.action && s.groundY > 2.68 && s.vaultTime === .96;
    });
    await p.keyboard.up('Space');
    await p.keyboard.up('w');
    await p.keyboard.up('Shift');
    await snap('jump-climb-top');
  } else if (drill === 'edge-climb') {
    await p.keyboard.down('q');
    await p.keyboard.down('d');
    await p.waitForFunction(x => window.__walking.sample().x > x + 1.67, drills.vertical.x);
    await p.keyboard.up('d');
    await p.keyboard.up('q');
    await p.waitForFunction(() => window.__walking.sample().speed < .01);
    const start = (await sample()).x;
    assert.ok(start > drills.vertical.x + 1.7 && start < drills.vertical.x + 2.05);
    await p.keyboard.down('Shift');
    await p.keyboard.down('w');
    await mode(UP);
    await p.waitForFunction(() => window.__walking.sample().vaultTime < .96);
    await snap(drill);
    await p.waitForFunction(() => window.__walking.sample().groundY > 2.68);
    assert.ok((await sample()).x < start - .1);
  } else if (drill === 'beam-hold') {
    await p.keyboard.down('w');
    await p.waitForFunction(() => window.__walking.sample().balance === 1);
    await p.keyboard.down('d');
    await p.waitForTimeout(520);
    await snap(drill);
    await p.keyboard.up('w');
    await p.waitForTimeout(215);
    await p.keyboard.up('d');
    await p.waitForTimeout(420);
    const balanced = await sample();
    assert.ok(balanced.groundY === 2.1 && Math.abs(balanced.x - drills.balance.x) < .005);
    await p.keyboard.down('d');
    await p.waitForFunction(() => window.__walking.sample().groundY === 0);
  } else if (name === 'lower') {
    await p.keyboard.press('f');
    await mode(HANG);
    await snap('lowered');
    await p.keyboard.down('d');
    await p.waitForFunction(() => {
      const s = window.__walking.sample();
      return s.corner > 0.25 && s.corner < 0.8;
    });
    await snap('corner');
    await p.waitForFunction(() => window.__walking.sample().z > -7.2);
    await p.keyboard.up('d');
    await snap('shimmy');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => {
      const s = window.__walking.sample();
      return !s.action && s.vaultTime === 0.96 && s.groundY > 1.7;
    });
    await snap('pull-up');
  } else {
    if (drill === 'deep' || name === 'safety') await p.keyboard.down('Alt');
    else await p.keyboard.down('Shift');
    if (yardSide) {
      await p.keyboard.down('q');
      const key = yardSide < 0 ? 'a' : 'd';
      await p.keyboard.down(key);
      await p.waitForFunction(({dir,goal}) => dir*(window.__walking.sample().x-goal) > -.56,
        {dir:yardSide,goal:drills.playground.x+yardSide*yardLane});
      await p.keyboard.up(key);
      await p.keyboard.up('q');
    }
    await p.keyboard.down('w');
    if (name === 'canyon' || yardSide) {
      const at = end => p.waitForFunction(end => -window.__walking.sample().z >= end, end);
      const jump = () => p.keyboard.press('Space');
      if (name === 'canyon') {
        for (let i=0;i<3;i++) {
          await p.waitForFunction(wall => {
            const w=window.__walking.sample();
            return w.action===wall && w.actionTime>.24;
          }, WALL);
          captureDuringPlay('canyon-wall-'+(i+1));
          if (i===0) await jump();
          if (i===1) await p.keyboard.down('Space');
          if (i<2) await mode(0);
        }
        await p.waitForFunction(() => {
          const w=window.__walking.sample();
          return w.vaultGapCatch && w.vaultTime>.21 && w.vaultTime<.83;
        });
        await p.keyboard.up('Space');
        captureDuringPlay('canyon-grip');
        await at(18);
        assert.equal((await sample()).groundY,yardHeight);
        for (const [i,r] of yardRails.entries()) {
          await at(-r.z-1.58);
          if (i===1) await p.keyboard.down('a');
          await jump();
          await p.waitForFunction(style=>{
            const w=window.__walking.sample();
            return w.vaultStyle===style && w.vaultTime>.32 && w.vaultTime<.81;
          },[SPEED_VAULT,LAZY_VAULT][i]);
          if (i===1) await p.keyboard.up('a');
          captureDuringPlay(['yard-speed','yard-lazy'][i]);
        }
      } else if (yardSide<0) {
        await p.waitForFunction(()=>window.__walking.sample().balance>.95);
        captureDuringPlay('yard-beam');
        await at(yardLip-1.35);
        await jump();
        for(let i=0;i<swingLine.count;i++) {
          await mode(SWING);
          await p.waitForFunction(()=>window.__walking.sample().swingAngle>.35);
          captureDuringPlay('yard-swing-'+(i+1));
          await jump();
          await mode(0);
        }
      } else {
        await at(25.05);
        await p.keyboard.press('c');
        await p.waitForFunction(()=>window.__walking.sample().slide>.68);
        captureDuringPlay('yard-slide');
        for (const lip of yardGaps) {
          await at(lip-1.21);
          await jump();
          await p.waitForFunction(()=>window.__walking.sample().y>.25);
          captureDuringPlay('yard-jump-'+lip);
          await p.waitForFunction(()=>!window.__walking.sample().y);
          assert.equal((await sample()).groundY,yardHeight);
        }
      }
      await at(yardExit+2.3);
      const end=await sample();
      assert.ok(!end.y && end.groundY===yardHeight && end.speed>4,JSON.stringify(end));
      assert.match(await p.locator('#yard-time').innerText(),/New best|Best /);
      await snap(drill+'-finish');
    }
    if (name === 'slide') {
      await p.waitForFunction(() => window.__walking.sample().speed > 4.1);
      await p.keyboard.press('c');
      await p.waitForFunction(() => window.__walking.sample().slide > 0.71);
      await p.keyboard.press('Space');
      await p.waitForFunction(() => window.__walking.sample().y > 0.26);
      await snap(drill);
    }
    if (name === 'safety' || name === 'hang') {
      await p.waitForFunction(() => window.__walking.sample().z < -2.51);
      await p.keyboard.press('Space');
      if (name === 'safety') {
        await p.waitForFunction(() => window.__walking.sample().safety && window.__walking.sample().vaultTime > 0.44);
        await snap(drill);
      } else {
        // A deliberate hang needs neutral movement as the hands take weight.
        await p.keyboard.up('w');
        await mode(HANG);
        await p.keyboard.down('d');
        await p.waitForFunction(x => window.__walking.sample().x > x + .61, drills.hang.x);
        await p.keyboard.up('d');
        assert.equal((await sample()).action, HANG);
        await snap(drill);
        await p.keyboard.press('c');
        await mode(0);
      }
    }
    if (name === 'vertical') {
      await mode(UP);
      await p.waitForTimeout(245);
      captureDuringPlay(drill);
      await mode(REACH);
      captureDuringPlay('high-grip');
      await p.waitForFunction(() => window.__walking.sample().vaultTime > 0.46);
      await snap('high-pull');
      await p.waitForFunction(() => {
        const s = window.__walking.sample();
        return !s.action && s.groundY > 2.68 && s.vaultTime === 0.96;
      });
      await snap('high-finish');
      await p.keyboard.up('w');
      await p.keyboard.press('r');
      await p.waitForFunction(() => window.__walking.sample().groundY === 0);
      await p.keyboard.down('w');
      await mode(UP);
      await p.keyboard.up('w');
      await mode(HANG);
      await snap('high-hang');
      await p.keyboard.down('w');
      await p.keyboard.press('Space');
      await p.waitForFunction(() => window.__walking.sample().groundY > 2.68);
    }
    if (name === 'wall') {
      await mode(WALL);
      await p.waitForTimeout(370);
      captureDuringPlay(drill);
      if (drill === 'kick') {
        await p.keyboard.press('Space');
        await p.waitForFunction(() => window.__walking.sample().wallKick > 0.18);
        await p.waitForFunction(() => {
          const s = window.__walking.sample();
          return s.action === 4 && s.nx < -0.9;
        });
        await snap('opposite-wall');
      } else
        await p.waitForFunction(() => {
          const s = window.__walking.sample();
          return s.groundY > 2.5 && !s.action && s.z < -7.4;
        });
    }
    if (name === 'walls') {
      for (let i = 0; i < 3; i++) {
        await mode(WALL);
        await p.waitForFunction(() => window.__walking.sample().actionTime > .21);
        assert.equal(await p.evaluate(() => window.__walking.sample().nx), i === 1 ? -1 : 1);
        captureDuringPlay('walls-contact-' + (i + 1));
        if (i === 2) break;
        await p.keyboard.press('Space');
        await mode(0);
        await p.waitForTimeout(235);
        captureDuringPlay('walls-flight-' + (i + 1));
      }
      await p.waitForFunction(([end, y]) => {
        const w = window.__walking.sample();
        return !w.y && !w.action && -w.z > end && w.groundY === y;
      }, [wallLip + wallGap, drills.walls.y]);
      await snap('walls-landing');
    }
    if (name === 'gardens') {
      for (const [i, key] of ['d', 'a', 's', ''].entries()) {
        if (key) await p.waitForFunction(mark => window.__walking.sample().z <= mark,
          gardenDecks[i].back + gardenStripe + .08);
        await p.keyboard.press('Space');
        await p.waitForFunction(() => window.__walking.sample().verticalVelocity > 0);
        if (key) await p.keyboard.down(key);
        await p.waitForFunction(() => window.__walking.sample().verticalVelocity < .85);
        captureDuringPlay('gardens-jump-' + (i + 1));
        await p.waitForFunction(() => !window.__walking.sample().y);
        if (key) await p.keyboard.up(key);
        const l = await sample(), top = gardenDecks[i + 1];
        assert.ok(l.groundY === top.frontY && Math.abs(l.x - top.x) < top.w / 2 + .09);
        assert.ok(l.z <= top.front + .09 && l.z >= top.back - .09);
        if (i === 2) assert.equal(l.impact, PRECISION);
      }
      await p.waitForFunction(() => document.getElementById('lesson').textContent.includes('4 / 4'));
      await snap('gardens-finish');
    }
    if (name === 'rebound') {
      const landed = drill === 'rebound-landed';
      await p.waitForFunction(() => window.__walking.sample().z < -1.7);
      await p.keyboard.press('Space');
      await p.waitForFunction(late => {
        const w = window.__walking.sample();
        return document.getElementById('lesson').classList.contains('release') &&
          (late ? !w.y && w.z < -6.95 : w.verticalVelocity < 0);
      }, landed);
      const foot = await p.evaluate(() => window.__walking.sample().launchFoot);
      await p.keyboard.press('Space');
      captureDuringPlay(drill + '-approach');
      await p.waitForFunction(() => {
        const w = window.__walking.sample();
        return w.rebound && w.y > .1;
      });
      const next = await p.evaluate(() => window.__walking.sample());
      assert.ok(foot && next.speed > 5.6);
      if (!landed) assert.equal(next.launchFoot, -foot);
      captureDuringPlay(drill + '-flight');
      await p.waitForFunction(y => {
        const w = window.__walking.sample();
        return w.z < -10 && !w.y && w.groundY === y && w.speed > 5.6;
      }, drills.rebound.y);
      await snap(drill + '-finish');
    }
    if (name === 'chain') {
      await p.waitForFunction(() => window.__walking.sample().z < -1.68);
      await p.keyboard.press('Space');
      for (let i = 0; i < swingLine.count; i++) {
        await mode(SWING);
        await p.waitForFunction(() => window.__walking.sample().swingAngle > -.32);
        captureDuringPlay('chain-catch-' + (i + 1));
        await p.waitForFunction(() => window.__walking.sample().swingAngle > .36);
        await p.keyboard.press('Space');
        await mode(0);
        await p.waitForTimeout(220);
        captureDuringPlay('chain-release-' + (i + 1));
      }
      await p.waitForFunction(() => {
        const w = window.__walking.sample();
        return !w.y && w.groundY === 2.6 && w.speed > 5.5;
      });
      await snap('chain-landing');
    }
    if (name === 'swing' || name === 'precision') {
      await p.waitForFunction(() => window.__walking.sample().z < -1.77);
      if (name === 'swing') {
        await p.keyboard.down('Space');
        await mode(SWING);
        await p.keyboard.up('w');
        await p.waitForFunction(() => {
          const s = window.__walking.sample();
          return s.actionTime > 1.3 && s.swingAngle === 0 && s.swingRate === 0;
        });
        assert.equal((await sample()).action, SWING);
        await p.keyboard.up('Space');
        await snap('swing-rest');
        await p.keyboard.down('s');
        await p.waitForFunction(() => window.__walking.sample().swingAngle < -0.72);
        await snap('swing-back');
        await p.keyboard.up('s');
        await p.keyboard.down('w');
        await p.waitForFunction(() => window.__walking.sample().swingAngle > 0.14);
        await snap(drill);
        await p.waitForFunction(() => window.__walking.sample().swingAngle > 0.5);
        await p.keyboard.press('Space');
        await mode(0);
        await p.waitForTimeout(220);
        await snap('swing-release');
        await p.waitForFunction(() => {
          const s = window.__walking.sample();
          return s.z < -7.6 && s.groundY > 2.5 && !s.y;
        });
        await snap('swing-land');
      } else if (drill === 'precision-link') {
        await p.keyboard.press('Space');
        await p.waitForFunction(() => window.__walking.sample().verticalVelocity < 0);
        await p.keyboard.press('Space');
        await p.waitForFunction(() => {
          const w = window.__walking.sample();
          return w.z < -7.58 && !w.y && w.groundY === 2.1;
        });
        await snap(drill);
      } else {
        await p.keyboard.press('Space');
        await p.waitForFunction((n) => window.__walking.sample().impact === n, PRECISION);
        await p.keyboard.up('w');
        await p.waitForTimeout(416);
        await snap(drill);
        assert.equal((await sample()).groundY, 2.1);
      }
    }
    if (name === 'balance') {
      if (drill === 'beam-jump') {
        await p.waitForFunction(() => window.__walking.sample().z < -1.77);
        await p.keyboard.press('Space');
        await p.waitForFunction(() => window.__walking.sample().y > 0.25);
        await snap('beam-flight');
        await p.waitForFunction(() => window.__walking.sample().balance > 0.2);
        const contact = await sample();
        assert.ok(!contact.impact && contact.speed > 1.2 && !contact.y);
        await snap('beam-contact');
      }
      await p.waitForFunction(() => window.__walking.sample().balance > 0.98);
      const expectPace = speed => p.waitForFunction(target => {
        const w = window.__walking.sample();
        return w.narrow && w.balance === 1 && Math.abs(w.speed - target) < .001 && w.jog < .001 && !w.run;
      }, speed);
      await expectPace(1.85);
      await snap(drill);
      if (drill === 'balance') {
        await p.keyboard.up('Shift');
        await expectPace(1.32);
        await p.keyboard.down('Alt');
        await expectPace(.88);
        await snap('balance-slow');
        await p.keyboard.up('Alt');
        await expectPace(1.32);
        await p.keyboard.down('Shift');
        await expectPace(1.85);
        await snap('balance-fast');
      }
      await p.waitForFunction(() => window.__walking.sample().z < -10.5);
      assert.equal((await sample()).groundY, 2.1);
    }
    if (['roll', 'deep', 'hard', 'shoulder'].includes(drill)) {
      await p.waitForFunction(
        (kind) => window.__walking.sample().impact === kind,
        { roll: ROLL, deep: DEEP, hard: HARD, shoulder: SHOULDER }[drill]
      );
      await p.waitForTimeout(235);
      await snap(drill);
      if (name === 'roll' || name === 'shoulder') {
        await p.waitForTimeout(105);
        await snap(drill + '-transfer');
        await p.waitForTimeout(100);
        await snap(drill + '-exit');
      }
      await p.waitForFunction(() => !window.__walking.sample().impact);
    }
  }
  await finishCaptures();
  await p.keyboard.press('r');
  await p.waitForFunction(() => window.__walking.sample().speed === 0);
  console.log('PASS', drill);
};
try {
  const cases = process.argv.slice(2);
  for (const name of cases.length
    ? cases
    : [
        'footwork',
        'canyon',
        'yard-swings',
        'yard-jumps',
        'rebound',
        'rebound-landed',
        'gardens',
        'roll',
        'lower',
        'wall',
        'walls',
        'swing',
        'chain',
        'vertical',
        'ladder',
        'high-wall',
        'jump-climb',
        'jump-wall',
        'edge-climb',
        'shoulder',
        'hang',
        'ledges',
        'ascent',
        'corner',
        'precision',
        'precision-link',
        'kick',
        'safety',
        'deep',
        'hard',
        'balance',
        'beam-hold',
        'beam-jump',
        'slide-jump'
      ]) {
    try {
      await run(name);
    } catch (e) {
      await finishCaptures();
      console.log('FAIL', name, e.message, await sample().catch(() => 'Studio unavailable'));
      errors.push(name);
      await snap('error-' + name);
    }
    for (const key of ['w', 's', 'a', 'd', 'q', 'Space', 'Shift', 'Alt']) await p.keyboard.up(key);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
