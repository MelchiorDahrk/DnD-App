import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import puppeteer from 'puppeteer-core';
import {defaultPartyState} from '../tests/helpers/default-party.mjs';
import {WEAPONS,attackFromWeapon} from '../catalog.js';
import {parseBackup} from '../model.js';

const root=resolve(import.meta.dirname,'..'),port=process.env.ATTACK_TEST_PORT||'4194';
const base=process.env.ATTACK_TEST_URL||`http://127.0.0.1:${port}${process.env.ATTACK_TEST_PATH||'/'}`;
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files/Mozilla Firefox/firefox.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
assert.ok(executablePath,'Set BROWSER_PATH to a browser.');
let server,browser,calmBrowser;
try{
  if(!process.env.ATTACK_TEST_URL){
    server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:port},stdio:['ignore','pipe','pipe'],windowsHide:true});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server did not start')),10000);server.once('error',reject);server.stdout.once('data',()=>{clearTimeout(timer);resolve();});server.stderr.once('data',data=>reject(Error(String(data))));});
  }
  const firefox=/firefox/i.test(executablePath);
  browser=await puppeteer.launch({executablePath,browser:firefox?'firefox':'chrome',headless:true,
    args:['--no-sandbox',...(firefox?[]:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]});
  const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewport({width:1280,height:1000});await page.goto(base,{waitUntil:'networkidle0'});
  const initial=defaultPartyState(),c=initial.characters[1];initial.activeId=c.id;c.inspiration=true;
  for(const name of ['Greatsword','Dagger','Scimitar','Pike','Rapier','Longbow','Spear']){
    const weapon=WEAPONS.find(w=>w.name===name);c.attacks.push({id:weapon.id,...attackFromWeapon(weapon,c),mastery:weapon.mastery});
  }
  c.features.push({...initial.characters[2].features.find(f=>f.name==='Sneak Attack'),id:'sneak'});
  const superiority={...initial.characters[0].features.find(f=>/Superiority Dice/i.test(f.name)),id:'superiority'};
  assert.ok(superiority.rollFormula);c.features.push(superiority);
  await page.evaluate(state=>localStorage.setItem('questlog.v2',JSON.stringify(state)),initial);await page.reload({waitUntil:'networkidle0'});
  // Deterministic real dice for browser assertions. No attack UI or rules are mocked.
  const installTestDice=()=>{window.attackTestDice=[];const original=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=array=>{if(window.attackTestDice.length){array[0]=window.attackTestDice.shift()-1;return array;}return original(array);};};
  await page.evaluateOnNewDocument(installTestDice);await page.evaluate(installTestDice);
  const dice=values=>page.evaluate(values=>window.attackTestDice=[...values],values);
  const action=name=>`#modal [data-combat-action="${name}"]`;
  const click=async(name,suffix='')=>{
    await page.waitForFunction(()=>!document.body.classList.contains('dice-pending'),{timeout:20000});
    await page.click(action(name)+suffix);
    await page.waitForFunction(()=>!document.body.classList.contains('dice-pending'),{timeout:20000});
  };
  const open=async(id,values=[12])=>{
    const selector=`[data-action="attack-roll"][data-id="${id}"]`;
    await page.$eval(selector,n=>n.scrollIntoView({block:'center'}));
    await page.click(selector);await page.waitForSelector('#modal .combat-setup');await dice(values);
  };
  const close=async()=>{await click('close');await page.waitForFunction(()=>!document.querySelector('#modal').open);};
  const active=()=>page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('questlog.v2'));return s.characters.find(c=>c.id===s.activeId);});
  const axe=c.attacks.find(a=>a.name==='Greataxe'),battleaxe=c.attacks.find(a=>a.name==='+1 Battleaxe');

  await open(axe.id,[20]);await click('roll');
  assert.match(await page.$eval('.combat-outcome',n=>n.textContent),/Critical hit/);
  assert.match(await page.$eval('.combat-accuracy summary',n=>n.textContent),/To hit:/);
  assert.equal(await page.$eval('.combat-accuracy',n=>n.open),false,'confirmed hits keep accuracy collapsed');
  assert.equal(await page.$('#modal .big-die'),null,'accuracy no longer occupies the main result');
  await page.waitForSelector('.vfx-weapon img');
  assert.match(await page.$eval('.vfx-weapon img',n=>n.getAttribute('src')),/greataxe/);
  assert.equal(await page.$eval('.vfx-layer',n=>getComputedStyle(n).pointerEvents),'none');
  await dice([4,8]);await click('damage');
  assert.match(await page.$eval('.combat-followup .roll-expression',n=>n.textContent),/2d12\+3/);
  assert.equal(await page.$eval('.combat-followup .big-die strong',n=>n.textContent),'15');
  assert.equal(await page.$$eval('#modal .big-die',nodes=>nodes.length),1,'only damage has a prominent total');
  assert.ok(await page.$eval('.combat-damage',n=>Boolean(n.compareDocumentPosition(document.querySelector('.combat-accuracy'))&Node.DOCUMENT_POSITION_FOLLOWING)),'damage precedes the accuracy footnote');
  await click('cleave');assert.match(await page.$eval('.combat-weapon',n=>n.textContent),/Cleave/);
  await dice([12]);await click('roll');await click('hit');await dice([7]);await click('damage');
  assert.match(await page.$eval('.combat-followup .roll-expression',n=>n.textContent),/1d12$/);
  assert.equal(await page.$eval(action('cleave'),n=>n.disabled),true,'no recursive Cleave');await close();

  await open(battleaxe.id);await click('roll');await click('hit');
  assert.match(await page.$eval('[data-mastery="Topple"]',n=>n.textContent),/DC 13/);
  await page.$eval('[name="targetCon"]',n=>n.value='2');await dice([10]);await click('topple');
  assert.match(await page.$eval('.combat-save',n=>n.textContent),/12.*Failed: Prone/);await close();

  await open('greatsword',[1]);await click('roll');
  assert.match(await page.$eval('[data-mastery="Graze"]',n=>n.textContent),/3 Slashing damage/);
  assert.equal(await page.$(action('damage')),null);await close();

  await open('dagger',[9]);await click('roll');await click('hit');
  await click('light'); // Scimitar follows Dagger in the only other Light option.
  assert.match(await page.$eval('.combat-weapon',n=>n.textContent),/Scimitar.*Light extra attack/);
  await dice([12]);await click('roll');await click('hit');
  assert.match(await page.$eval('[data-mastery="Nick"]',n=>n.textContent),/does not also grant/);
  assert.equal(await page.$(action('light')),null);await close();

  for(const [id,mastery,text] of [['pike','Push','Large or smaller'],['spear','Sap','next attack'],['longbow','Slow','do not stack'],['rapier','Vex','same creature']]){
    await open(id,[14,14]);await click('roll');await click('hit');
    assert.ok((await page.$eval(`[data-mastery="${mastery}"]`,n=>n.textContent)).includes(text));await close();
  }

  await open('rapier',[3]);await click('roll');
  await click('hit');await page.click('.combat-accuracy summary');
  await dice([20]);await click('inspiration','[data-index="0"]');
  assert.match(await page.$eval('.combat-outcome',n=>n.textContent),/Critical/);
  assert.equal((await active()).inspiration,0);
  await page.click('.combat-details summary');await dice([2,3,4,5]);
  await click('feature','[data-id="sneak"]');
  assert.match(await page.$eval('.combat-extra-result .roll-expression',n=>n.textContent),/4d6/);
  const before=(await active()).features.find(f=>f.id==='superiority').used;
  await page.click('.combat-details summary');await dice([5,6]);await click('feature','[data-id="superiority"]');
  assert.equal((await active()).features.find(f=>f.id==='superiority').used,before+1);
  await page.click('.combat-details summary');assert.equal(await page.$eval(`${action('feature')}[data-id="superiority"]`,n=>n.disabled),true);
  await close();

  const claws=c.attacks.find(a=>a.name==='Beast: Claws');
  await open(claws.id);await click('roll');await click('hit');await click('claw');
  await dice([12]);await click('roll');await click('hit');await dice([4]);await click('damage');
  assert.match(await page.$eval('.combat-followup .roll-expression',n=>n.textContent),/1d6\+3/);
  assert.equal(await page.$(action('claw')),null,'the extra claw cannot trigger itself');await close();

  // Cover is added to AC; disadvantage cancels situational advantage.
  await open('longbow',[10]);await page.$eval('[name="ac"]',n=>n.value='15');await page.$eval('[name="distance"]',n=>n.value='200');await page.select('[name="cover"]','half');await page.click('[name="advantage"]');await click('roll');
  assert.match(await page.$eval('.combat-outcome',n=>n.textContent),/Miss.*AC 17/);
  assert.match(await page.$eval('.form-help',n=>n.textContent),/cancel/);await close();
  await open('longbow');await page.$eval('[name="distance"]',n=>n.value='601');await click('roll');
  assert.match(await page.$eval('#form-error',n=>n.textContent),/long range/);await close();

  // Live source controls are per attack, independent of the manual boxes and saves.
  const beforeSources=await page.evaluate(()=>localStorage.getItem('questlog.v2'));
  const source=id=>`[data-automatic-source][value="${id}"]`;
  const summary=()=>page.$eval('.combat-mode',n=>n.textContent);
  const field=async(name,value)=>page.$eval(`[name="${name}"]`,(n,value)=>{n.value=value;n.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const loadCase=async({conditions=[],features=[],savedMode='normal',spell=false}={})=>{
    const state=JSON.parse(beforeSources),character=state.characters.find(v=>v.id===state.activeId);
    character.stats.dex=14;character.conditions=conditions;
    character.features=features.map((name,i)=>({...c.features[0],id:'attack-test-'+i,name,catalogId:undefined}));
    character.attacks.forEach(a=>a.rollMode=a.id==='longbow'?savedMode:'normal');
    if(features.includes('Crossbow Expert'))character.attacks.push({id:'hand-crossbow',...attackFromWeapon(WEAPONS.find(w=>w.id==='hand-crossbow'),character)});
    if(spell)character.attacks.push({...character.attacks.find(a=>a.id==='longbow'),id:'custom-spell',name:'Custom ray',weaponId:'',range:'120 ft.',mastery:''});
    await page.evaluate(state=>localStorage.setItem('questlog.v2',JSON.stringify(state)),state);await page.reload({waitUntil:'networkidle0'});
  };
  await loadCase({conditions:['Poisoned','Prone'],savedMode:'advantage'});
  await open('longbow',[4,17]);
  assert.equal(await page.$('[name="override"]'),null);
  assert.equal(await page.$eval('.combat-advanced',n=>n.open),false);
  assert.match(await summary(),/Normal: Advantage and disadvantage cancel/);
  await field('distance','200');await page.click('[name="advantage"]');
  await page.click('.combat-advanced summary');
  assert.ok(await page.$(source('long-range')));
  for(const id of ['condition-poisoned','condition-prone','long-range'])await page.click(source(id));
  assert.match(await summary(),/^Advantage: Saved attack mode, Situational advantage$/);
  assert.equal(await page.$eval(source('saved-mode'),n=>n.checked),true);
  await page.click('[name="disadvantage"]');assert.match(await summary(),/cancel/);
  await click('defaults');
  assert.equal(await page.$eval(source('condition-poisoned'),n=>n.checked),true);
  assert.equal(await page.$eval('[name="disadvantage"]',n=>n.checked),true,'restore preserves situational choices');
  assert.equal(await page.$eval('[name="distance"]',n=>n.value),'200');
  assert.equal(await page.$eval(action('defaults'),n=>n.disabled),true);
  for(const id of ['condition-poisoned','condition-prone','long-range'])await page.click(source(id));
  await page.click('[name="disadvantage"]');
  for(const width of [390,320]){
    await page.setViewport({width,height:844});
    assert.ok(await page.$eval('#modal',n=>n.scrollWidth<=n.clientWidth),`${width}px advanced sources fit`);
    assert.ok(await page.$eval(source('long-range'),n=>n.closest('label').getBoundingClientRect().height>=36),'source labels are tappable');
  }
  await mkdir(resolve(root,'.tmp'),{recursive:true});await page.screenshot({path:resolve(root,'.tmp/attack-advanced-320.png')});
  await page.setViewport({width:1280,height:1000});
  await click('roll');
  assert.match(await page.$eval('#modal .roll-expression',n=>n.textContent),/advantage/);
  assert.match(await summary(),/^Advantage/);
  assert.match(await page.$eval('#modal',n=>n.textContent),/Poisoned — Disadvantage \(disabled for this attack\)/);
  assert.equal((await active()).attacks.find(a=>a.id==='longbow').disabledSources,undefined,'overrides never enter saves');
  await click('again');await page.click('.combat-advanced summary');
  assert.equal(await page.$eval(source('condition-poisoned'),n=>n.checked),true,'another attack restores automatic sources');
  assert.equal(await page.$eval('[name="advantage"]',n=>n.checked),false);await close();

  await loadCase();await open('spear');
  assert.equal(await page.$eval('.combat-advanced',n=>n.hidden),true,'no automatic effects keeps Advanced hidden');
  assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),true,'nearby enemies are irrelevant in melee');
  await page.select('[name="kind"]','ranged');await field('distance','30');
  assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),false);
  assert.match(await summary(),/Disadvantage: Long range/);
  await page.click('[name="closeEnemy"]');
  assert.match(await summary(),/Enemy within 5 ft., Long range/);
  await page.select('[name="kind"]','melee');await field('distance','5');
  assert.equal(await page.$eval('.combat-advanced',n=>n.hidden),true,'ranged sources disappear on melee attacks');await close();

  await loadCase({features:['Sharpshooter'],conditions:['Poisoned']});await open('longbow');await field('distance','200');
  assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),true,'Sharpshooter negates the nearby-enemy rule');
  assert.equal(await page.$(source('long-range')),null,'negated rules have no override checkbox');
  assert.match(await summary(),/^Disadvantage: Poisoned$/);
  await page.click('.combat-advanced summary');
  assert.match(await page.$eval('[data-automatic-sources]',n=>n.textContent),/Long range ignored · Sharpshooter/);await close();

  await loadCase({features:['Crossbow Expert']});
  const crossbow=(await active()).attacks.find(a=>/Hand Crossbow/i.test(a.name));assert.ok(crossbow);
  await open(crossbow.id);
  assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),true);
  await field('distance','40');assert.match(await summary(),/Disadvantage: Long range/);await close();
  await open('longbow');assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),false,'Crossbow Expert does not exempt bows');await close();

  await loadCase({features:['Spell Sniper'],spell:true});await open('custom-spell');
  await page.select('[name="kind"]','ranged');await page.click('[name="closeEnemy"]');
  assert.match(await summary(),/Disadvantage: Enemy within 5 ft./);
  await page.click('.combat-advanced summary');await page.click('[name="spellAttack"]');
  assert.equal(await page.$(source('nearby-enemy')),null);
  assert.equal(await page.$eval('[data-combat-nearby]',n=>n.hidden),true);
  await page.click('[name="disadvantage"]');assert.match(await summary(),/^Disadvantage: Situational disadvantage$/);
  await page.click('[name="spellAttack"]');assert.match(await summary(),/Enemy within 5 ft./);await close();
  await page.evaluate(saved=>localStorage.setItem('questlog.v2',saved),beforeSources);await page.reload({waitUntil:'networkidle0'});

  await open('rapier',[19]);await page.$eval('[name="ac"]',n=>n.value='99');await click('roll');
  await click('critical');assert.match(await page.$eval('.combat-outcome',n=>n.textContent),/Critical hit/);await close();

  // Editor, saved unlock, renamed magic weapon, custom option, and backup validation.
  await page.click(`[data-action="attack"][data-id="${battleaxe.id}"]`);
  assert.equal(await page.$eval('[name="mastery"]',n=>n.value),'Topple');
  assert.equal(await page.$eval('[name="weaponId"]',n=>n.value),'battleaxe');
  await page.select('[name="mastery"]','');await page.click('#modal button[type="submit"]');
  assert.equal((await active()).attacks.find(a=>a.id===battleaxe.id).mastery,'');
  parseBackup(JSON.stringify(await page.evaluate(()=>JSON.parse(localStorage.getItem('questlog.v2')))));

  // Inspiration keeps the one-point default and supports a persistent table override.
  await page.click('[data-action="inspiration"]');assert.equal((await active()).inspiration,1);
  assert.equal(await page.$eval('.hero',n=>n.dataset.inspired),'true');
  assert.equal(await page.$eval('[data-action="inspiration"]',n=>n.getAttribute('aria-pressed')),'true');
  await page.click('[data-action="inspiration"]');assert.equal((await active()).inspiration,0);
  await page.click('#sidebar [data-route="settings"]');
  assert.equal(await page.$eval('#inspiration-limit',n=>n.value),'1');
  const setLimit=async value=>page.$eval('#inspiration-limit',(n,value)=>{n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}));},value);
  for(const invalid of ['0','1.5','1000','']) {
    await setLimit(invalid);
    assert.equal(await page.$eval('#inspiration-limit',n=>n.validity.valid),false);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('questlog.v2')).settings.inspirationLimit),undefined);
  }
  await setLimit('3');
  await page.reload({waitUntil:'networkidle0'});
  assert.equal(await page.$eval('#inspiration-limit',n=>n.value),'3');
  await page.click('#sidebar [data-route="sheet"]');
  const gain='[data-action="inspiration"][data-change="gain"]',spend='[data-action="inspiration"][data-change="spend"]';
  assert.equal(await page.$eval(spend,n=>n.disabled),true);
  for(let points=1;points<=3;points++) {
    await page.click(gain);assert.equal((await active()).inspiration,points);
    assert.equal(await page.$eval('.inspiration-count',n=>n.textContent),`${points} / 3`);
    assert.equal(await page.$('.sheet-header .sheet-inspiration'),null,'Sticky header has no inspiration shortcut');
  }
  assert.equal(await page.$eval(gain,n=>n.disabled),true);
  await page.click(spend);assert.equal((await active()).inspiration,2);
  await page.click(gain);assert.equal((await active()).inspiration,3);
  await page.reload({waitUntil:'networkidle0'});
  assert.equal(await page.$eval('.inspiration-count',n=>n.textContent),'3 / 3');
  for(const width of [390,320]) {
    await page.setViewport({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px inspiration controls fit`);
    assert.ok(await page.$eval(gain,n=>n.getBoundingClientRect().width>=36),'Inspiration controls remain tappable');
    await page.goto(base+'#settings',{waitUntil:'networkidle0'});
    assert.equal(await page.$eval('#inspiration-limit',n=>n.value),'3');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px inspiration setting fits`);
    await page.goto(base+'#sheet',{waitUntil:'networkidle0'});
  }
  await page.setViewport({width:1280,height:1000});
  await page.click('#sidebar [data-route="settings"]');await setLimit('1');
  await page.click('#sidebar [data-route="sheet"]');
  assert.equal((await active()).inspiration,3,'Lowering the limit preserves saved points');
  assert.equal(await page.$eval(gain,n=>n.disabled),true);
  await page.click(spend);assert.equal((await active()).inspiration,2);
  // Each guided reroll spends exactly one point, including above the new limit.
  for(const remaining of [1,0]) {
    await open('rapier',[3]);await click('roll');
    assert.match(await page.$eval('.combat-inspiration',n=>n.textContent),new RegExp(`${remaining+1} remaining`));
    await dice([4]);await click('inspiration','[data-index="0"]');
    assert.equal((await active()).inspiration,remaining);
    assert.equal(!!await page.$('.combat-inspiration'),remaining>0);
    await close();
  }
  assert.equal(await page.$(gain),null,'At the default limit, the single-point toggle returns');
  assert.equal(await page.$eval('.hero',n=>n.dataset.inspired),'false');
  const inspirationBackup=await page.evaluate(()=>JSON.parse(localStorage.getItem('questlog.v2')));
  assert.deepEqual(parseBackup(JSON.stringify(inspirationBackup)),inspirationBackup);

  // Guided mobile attacks progress from accuracy to damage without a large hit roll above it.
  await mkdir(resolve(root,'.tmp'),{recursive:true});
  for(const viewport of [{width:390,height:844},{width:320,height:568}]){
    await page.setViewport(viewport);
    await open(axe.id,[12]);await click('roll');
    assert.match(await page.$eval('#modal .roll-expression',n=>n.textContent),/To hit/);
    assert.equal(await page.$(action('damage')),null,'wait for hit confirmation before offering damage');
    assert.ok(await page.$(action('hit')));
    await page.screenshot({path:resolve(root,`.tmp/attack-hit-${viewport.width}.png`)});
    await click('hit');
    assert.equal(await page.$('#modal .big-die'),null);
    assert.equal(await page.$eval('.combat-accuracy',n=>n.open),false);
    const visible=await page.$eval(action('damage'),n=>{const r=n.getBoundingClientRect(),dialog=n.closest('dialog').getBoundingClientRect();return r.top>=dialog.top&&r.bottom<=Math.min(dialog.bottom,innerHeight);});
    assert.ok(visible,`${viewport.width}px: Roll damage is visible immediately after confirmation`);
    await page.screenshot({path:resolve(root,`.tmp/attack-confirmed-${viewport.width}.png`)});
    if(viewport.width===320){
      await page.click('.combat-details summary');await page.$eval('[name="extraDamage"]',n=>n.value='2');await click('extra');
      assert.equal(await page.$eval('.combat-extra-result .big-die strong',n=>n.textContent),'2','extra damage can precede the weapon damage roll');
    }
    await dice([7]);await click('damage');
    assert.equal(await page.$eval('#modal .big-die strong',n=>n.textContent),'10');
    assert.equal(await page.$eval('.combat-accuracy',n=>n.open),false);
    assert.ok(await page.$eval('#modal .big-die strong',n=>{const r=n.getBoundingClientRect(),dialog=n.closest('dialog').getBoundingClientRect();return r.top>=dialog.top&&r.bottom<=Math.min(dialog.bottom,innerHeight);}),`${viewport.width}px: damage total is visible when the roll settles`);
    await page.screenshot({path:resolve(root,`.tmp/attack-damage-${viewport.width}.png`)});
    await close();
  }

  // Direct damage supports a critical toggle, and mobile dialogs remain within the viewport.
  await page.setViewport({width:390,height:844});
  await page.click(`[data-action="damage-roll"][data-id="${axe.id}"]`);await page.click('[name="directCritical"]');await dice([4,4]);await click('damage');
  await mkdir(resolve(root,'.tmp'),{recursive:true});await page.screenshot({path:resolve(root,'.tmp/attack-mobile.png')});
  for(const width of [390,320]){
    await page.setViewport({width,height:844});
    const geometry=await page.$eval('#modal',n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,overflow:n.scrollWidth>n.clientWidth};});
    assert.ok(geometry.left>=0&&geometry.right<=width&&!geometry.overflow,`${width}px attack dialog fits`);
  }
  await close();await page.waitForFunction(()=>!document.querySelector('.vfx-layer'));
  await page.setViewport({width:1280,height:1000});
  await page.click('[data-action="attack"][data-id="longbow"]');
  await page.click('[data-action="add-damage-part"]');
  await page.type('[name="extraDamageFormula"]','2d6');
  await page.type('[name="extraDamageType"]','Poison');
  await page.click('[name="extraDamageCritical"]');
  await page.click('#modal button[type="submit"]');
  assert.deepEqual((await active()).attacks.find(a=>a.id==='longbow').extraDamage,[{formula:'2d6',type:'Poison',critical:false}]);
  await page.click('[data-action="damage-roll"][data-id="longbow"]');
  await page.click('[name="directCritical"]');
  await dice([4,8,2,5]);await click('damage');
  assert.match(await page.$eval('.combat-damage .roll-breakdown',n=>n.textContent),/Piercing.*4 \+ 8.*Poison \(2d6\) · 2 \+ 5 = 7/);
  await close();
  await page.evaluate(()=>location.hash='dice');
  await page.waitForSelector('.history-row summary');
  await page.click('.history-row summary');
  assert.match(await page.$eval('.history-row[open] .history-breakdown',n=>n.textContent),/Piercing.*4 \+ 8.*Poison.*2 \+ 5/);
  await page.evaluate(()=>location.hash='sheet');
  await page.waitForSelector(`[data-action="attack-roll"][data-id="${axe.id}"]`);
  await page.setViewport({width:390,height:844});
  await page.waitForFunction(()=>navigator.serviceWorker.controller);await page.setOfflineMode(true);await page.reload({waitUntil:'networkidle0'});
  // Reload restores scroll position; center the target above the persistent mobile nav.
  await page.$eval(`[data-action="attack-roll"][data-id="${axe.id}"]`,node=>node.scrollIntoView({block:'center'}));
  await page.click(`[data-action="attack-roll"][data-id="${axe.id}"]`);await click('roll');
  assert.ok(await page.$('.combat-result, .combat-accuracy'),'guided attacks work offline');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('questlog.v2')));
  if(/firefox/i.test(executablePath))calmBrowser=await puppeteer.launch({executablePath,browser:'firefox',headless:true,extraPrefsFirefox:{'ui.prefersReducedMotion':1}});
  const calmPage=await (calmBrowser||browser).newPage();calmPage.on('pageerror',error=>errors.push(error.message));
  if(!calmBrowser)await calmPage.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await calmPage.goto(base,{waitUntil:'networkidle0'});await calmPage.evaluate(saved=>localStorage.setItem('questlog.v2',JSON.stringify(saved)),saved);await calmPage.reload({waitUntil:'networkidle0'});
  assert.equal(await calmPage.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  await calmPage.click(`[data-action="attack-roll"][data-id="${axe.id}"]`);await calmPage.click(action('roll'));
  assert.ok(await calmPage.$('.vfx-calm'));assert.equal(await calmPage.$('.vfx-weapon'),null,'reduced motion creates no moving weapon');
  assert.deepEqual(errors,[]);
  console.log('Attack browser checks passed: live summaries, individual overrides and reset, feat exceptions, damage-first results, all masteries, criticals, typed damage and roll history, resources, Inspiration, cover, range, editing, backup, mobile, reduced motion, and offline.');
}finally{await calmBrowser?.close();await browser?.close();server?.kill();}
