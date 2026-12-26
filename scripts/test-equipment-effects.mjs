import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {makeCharacter,SAVE_VERSION,parseBackup} from '../model.js';
import {findEquipment,itemFromEquipment} from '../catalog.js';

const root=resolve(import.meta.dirname,'..'),port=process.env.EQUIPMENT_TEST_PORT||'4211';
const base=process.env.EQUIPMENT_TEST_URL||`http://127.0.0.1:${port}/`;
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files/Mozilla Firefox/firefox.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
let server,browser;
try {
  if(!process.env.EQUIPMENT_TEST_URL) {
    server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:port},stdio:['ignore','pipe','pipe'],windowsHide:true});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server did not start')),10000);server.once('error',reject);server.stdout.once('data',()=>{clearTimeout(timer);resolve();});});
  }
  browser=await puppeteer.launch({executablePath,browser:/firefox/i.test(executablePath)?'firefox':'chrome',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await page.goto(base,{waitUntil:'networkidle0'});
  const c=makeCharacter({name:'Equipment test',class:'Rogue',skills:['Sleight of Hand']});
  c.items=[{...itemFromEquipment(findEquipment('magic-gloves-of-thievery')),id:'gloves'}];
  await page.evaluate(state=>localStorage.setItem('questlog.v2',JSON.stringify(state)),{version:SAVE_VERSION,characters:[c],activeId:c.id,settings:{sound:false}});
  await page.reload({waitUntil:'networkidle0'});
  const selector='[data-action="skill-roll"][data-skill="Sleight of Hand"]';
  const check=async expected=>{await page.goto(base+'#sheet');await page.waitForSelector(selector);assert.equal(await page.$eval(selector,node=>node.textContent.trim()),'+'+expected);};
  await check(4);
  await page.goto(base+'#inventory');await page.waitForSelector('[data-action="equip"][data-id="gloves"]');await page.click('[data-action="equip"][data-id="gloves"]');
  await check(9);
  assert.match(await page.$eval('[data-sheet-entry="skill-Sleight of Hand"]',node=>node.textContent),/Gloves of Thievery: \+5/);
  await page.$eval(selector,node=>node.scrollIntoView({block:'center',behavior:'instant'}));await page.click(selector);
  await page.waitForSelector('#modal[open] .roll-expression');
  assert.match(await page.$eval('#modal .roll-expression',node=>node.textContent),/1d20\+9/);
  await page.reload({waitUntil:'networkidle0'});await check(9);
  await page.goto(base+'#inventory');await page.waitForSelector('[data-action="equip"][data-id="gloves"]');await page.click('[data-action="equip"][data-id="gloves"]');
  await check(4);
  const saved=parseBackup(await page.evaluate(()=>localStorage.getItem('questlog.v2'))).characters[0];
  assert.equal(saved.stats.dex,c.stats.dex);assert.equal(saved.items[0].equipped,false);
  assert.deepEqual(errors,[]);console.log('PASS phone-size sheet, equip/unequip, +5 source, actual roll, reload, and unchanged base scores.');
} finally{await browser?.close();server?.kill();}
