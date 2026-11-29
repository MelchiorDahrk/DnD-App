import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';
import {findChromium} from '../../scripts/lib/chromium.mjs';
import {demoCharacter,uid} from '../../model.js';
import {linkWeaponActions} from '../../inventory.js';
import {walletTotal} from '../../shop-model.js';

test('party browser: layout, DM assignment, initiative, transfers, rests, stores, and Session Mode',{timeout:180000},async()=>{
  const root=resolve(import.meta.dirname,'../..'),assetRoot=process.env.QUESTLOG_TEST_BUILD?resolve(root,process.env.QUESTLOG_TEST_BUILD):root,diagnostics=resolve(root,'.tmp/browser-diagnostics/party');
  const emulatorConfig={host:'127.0.0.1',auth:Number(process.env.FIREBASE_AUTH_EMULATOR_HOST?.split(':').at(-1)||9099),
    firestore:Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').at(-1)||8080)};
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
  const server=http.createServer(async(req,res)=>{try{let path=resolve(assetRoot,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(path!==assetRoot&&!path.startsWith(assetRoot+sep))throw Error();if((await stat(path)).isDirectory())path=resolve(path,'index.html');res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(await readFile(path));}catch{res.writeHead(404);res.end();}});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));const url=`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({executablePath:await findChromium(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const errors=[],messages=[],instances=[];let alice,bob,phase='setup';await mkdir(diagnostics,{recursive:true});
  // Party snapshots replace cards between resolving a selector and scrolling it
  // into view. Locators re-resolve detached controls before dispatching a click.
  const press=(page,selector)=>page.locator(selector).click();
  const click=(page,action)=>press(page,action==='close'?'#modal[open] .modal-header [data-action="close"]':`[data-action="${action}"]`);
  const submit=page=>press(page,'#modal button[type="submit"]');
  const text=(page,value)=>page.waitForFunction(value=>document.body.innerText.includes(value),{},value);
  const fill=(page,name,value)=>page.$eval(`#modal [name="${name}"]`,(el,value)=>el.value=value,value);
  const closed=page=>page.waitForSelector('#modal:not([open])');
  const accountState=page=>page.evaluate(async()=>{const s=await import('./firebase-sdk/firebase.js');return JSON.parse(localStorage.getItem('questlog.v2.account.'+s.getAuth().currentUser.uid));});
  const waitForValue=(page,characterId,key,expected)=>page.waitForFunction(async(characterId,key,expected)=>{const sdk=await import('./firebase-sdk/firebase.js');return JSON.parse(localStorage.getItem('questlog.v2.account.'+sdk.getAuth().currentUser.uid)).characters.find(c=>c.id===characterId)?.[key]===expected;},{},characterId,key,expected);
  const waitForQuantity=(page,characterId,itemId,expected)=>page.waitForFunction(async(characterId,itemId,expected)=>{const sdk=await import('./firebase-sdk/firebase.js');return JSON.parse(localStorage.getItem('questlog.v2.account.'+sdk.getAuth().currentUser.uid)).characters.find(c=>c.id===characterId)?.items.find(i=>i.id===itemId)?.qty===expected;},{},characterId,itemId,expected);
  async function open(name,characters){
    const context=await browser.createBrowserContext(),page=await context.newPage();await page.setViewport({width:1440,height:1100});page.on('pageerror',error=>errors.push(error.message));
    const instance={name,context,page,characters};instances.push(instance);page.on('console',message=>messages.push(`${name}: ${message.type()}: ${message.text()}`));
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
    await page.evaluateOnNewDocument(config=>{window.QUESTLOG_FIREBASE_CONFIG={apiKey:'fake-key',projectId:'demo-questlog',appId:'emulator',authDomain:'demo-questlog.firebaseapp.com'};window.QUESTLOG_FIREBASE_EMULATORS=config;},emulatorConfig);
    await page.goto(url,{waitUntil:'networkidle0'});
    const uid=await page.evaluate(async(name,characters)=>{const sdk=await import('./firebase-sdk/firebase.js'),{CloudStore}=await import('./cloud-store.js');const credential=await sdk.createUserWithEmailAndPassword(sdk.getAuth(),`${name}-${crypto.randomUUID()}@example.com`,'party-test-password');const store=new CloudStore({sdk,db:sdk.getFirestore()},credential.user.uid);for(const c of characters)await store.apply(c.id,{id:crypto.randomUUID(),create:c});return credential.user.uid;},name,characters);
    await text(page,characters[0].name);await page.goto(url+'#party');return Object.assign(instance,{uid});
  }
  async function storeCall(instance,method,args){return instance.page.evaluate(async(method,args)=>{const sdk=await import('./firebase-sdk/firebase.js'),{CloudStore}=await import('./cloud-store.js');return new CloudStore({sdk,db:sdk.getFirestore()},sdk.getAuth().currentUser.uid)[method](...args);},method,args);}
  try{
    const make=(name,id)=>{const c=demoCharacter();c.name=name;c.id=id;linkWeaponActions(c);return c;};
    const a=make('Melchior','alice-main'),a2=make('Teyla','alice-second'),a3=make('Balin','alice-third'),b=make('Jane','bob-main');
    const b2=make('Rook','bob-private');
    alice=await open('alice',[a,a2,a3]);bob=await open('bob',[b,b2]);
    const party=await storeCall(alice,'createParty',['The Brick Fellowship','Alice']),invite=await storeCall(alice,'invite',[party]);await storeCall(bob,'join',[invite,'Bob']);
    for(const c of [a,a2,a3])await storeCall(alice,'share',[party,c]);await storeCall(bob,'share',[party,b]);
    await Promise.all([alice,bob].map(({page})=>page.waitForFunction(()=>document.querySelectorAll('.party-player').length===4)));
    phase='balanced cards';
    assert.deepEqual(await bob.page.$$eval('.party-player-row',rows=>rows.map(r=>r.children.length)),[2,2]);
    const widths=await bob.page.$$eval('.party-player',cards=>cards.map(c=>c.getBoundingClientRect().width));assert.ok(Math.max(...widths)-Math.min(...widths)<1);
    await bob.page.screenshot({path:resolve(diagnostics,'party-four-desktop.png'),fullPage:true});
    await storeCall(alice,'unshare',[party,a3.id]);await bob.page.waitForFunction(()=>document.querySelectorAll('.party-player').length===3);
    assert.deepEqual(await bob.page.$$eval('.party-player-row',rows=>rows.map(r=>r.children.length)),[3]);
    await bob.page.screenshot({path:resolve(diagnostics,'party-three-desktop.png'),fullPage:true});
    await storeCall(alice,'unshare',[party,a2.id]);await bob.page.waitForFunction(()=>document.querySelectorAll('.party-player').length===2);
    assert.ok(Math.abs((await bob.page.$eval('.party-player',c=>c.getBoundingClientRect().width))-widths[0])<1,'Two members retain the three-column card width.');
    await storeCall(bob,'unshare',[party,b.id]);await bob.page.waitForFunction(()=>document.querySelectorAll('.party-player').length===1);
    assert.ok(await bob.page.$eval('.party-player-row',row=>{const card=row.firstElementChild.getBoundingClientRect(),bounds=row.getBoundingClientRect();return Math.abs((card.left+card.right)/2-(bounds.left+bounds.right)/2)<1;}),'A single member is centered.');
    assert.ok(Math.abs((await bob.page.$eval('.party-player',c=>c.getBoundingClientRect().width))-widths[0])<1,'One member retains the three-column card width.');
    await storeCall(alice,'share',[party,a2]);await storeCall(bob,'share',[party,b]);await bob.page.waitForFunction(()=>document.querySelectorAll('.party-player').length===3);
    for(const width of [320,390]){
      await bob.page.setViewport({width,height:844});
      const cards=await bob.page.$$eval('.party-player',nodes=>nodes.map(node=>{
        const {top,left,right}=node.getBoundingClientRect();
        const portrait=node.querySelector('.character-portrait').getBoundingClientRect();
        return {top,left,right,portraitWidth:portrait.width};
      }));
      assert.ok(cards.every(card=>Math.abs(card.top-cards[0].top)<1&&card.left>=0&&card.right<=width&&card.portraitWidth>50),`Three portraits fit on one row at ${width}px`);
      assert.equal(await bob.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await bob.page.screenshot({path:resolve(diagnostics,'party-mobile.png'),fullPage:true});await bob.page.setViewport({width:1440,height:1100});
    phase='DM assignment';
    assert.equal(await bob.page.$('[data-action="party-start-combat"]'),null);
    assert.equal(await bob.page.$('[data-action="party-rest"]'),null);
    await alice.page.goto(url+'#party-manage');
    await press(alice.page,`[data-action="cloud-edit-party"][data-id="${party}"]`);
    await click(alice.page,'cloud-assign-dm');
    const sharedBob=`${bob.uid}_${b.id}`;
    assert.match(await alice.page.$eval('select[name="sharedId"]',node=>node.textContent),/Jane — Bob/);
    await alice.page.select('select[name="sharedId"]',sharedBob);
    await submit(alice.page);await closed(alice.page);
    await bob.page.waitForSelector('[data-party-character="bob-main"] .party-dm-badge');
    await bob.page.waitForSelector('[data-action="party-start-combat"]');
    await alice.page.goto(url+'#party');await alice.page.waitForSelector('[data-party-character="bob-main"] .party-dm-badge');
    assert.equal(await alice.page.$('[data-action="party-start-combat"]'),null);
    await alice.page.goto(url+'#party-manage');
    if(!await alice.page.$('[data-action="cloud-assign-dm"]'))await press(alice.page,`[data-action="cloud-edit-party"][data-id="${party}"]`);
    await click(alice.page,'cloud-assign-dm');await alice.page.select('select[name="sharedId"]','');await submit(alice.page);await closed(alice.page);
    await alice.page.goto(url+'#party');await alice.page.waitForSelector('[data-action="party-start-combat"]');
    await bob.page.waitForFunction(()=>!document.querySelector('[data-party-character="bob-main"] .party-dm-badge'));
    await bob.page.goto(url+'#sheet');
    await press(bob.page,'[data-action="rest"][data-kind="long"]');
    await bob.page.waitForSelector('.rest-illustration');await click(bob.page,'close');
    await bob.page.goto(url+'#party');
    phase='initiative';
    assert.equal(await bob.page.$('[data-action="party-initiative"]'),null,'Initiative waits for an encounter.');
    await bob.page.goto(url+'#inventory');await click(alice.page,'party-start-combat');
    await Promise.all([alice,bob].map(({page})=>page.waitForSelector('#modal[open] [data-initiative-method]')));
    assert.match(await bob.page.$eval('#modal',n=>n.textContent),/Jane/,'Encounter prompts appear on other pages for the owner.');
    await bob.page.select('[data-initiative-method]','physical');await fill(bob.page,'initiativeTotal','12');await submit(bob.page);await closed(bob.page);
    for(const name of ['Melchior','Teyla']){await alice.page.waitForFunction(name=>document.querySelector('#modal[open]')?.textContent.includes(name),{},name);await alice.page.select('[data-initiative-method]','physical');await fill(alice.page,'initiativeTotal',name==='Melchior'?'80':'50');await submit(alice.page);}
    await closed(alice.page);await bob.page.goto(url+'#party');await bob.page.waitForFunction(()=>document.querySelector('[data-party-character="alice-main"] .party-player-turn')?.textContent.includes('80'));
    assert.equal(await bob.page.$('[data-party-character="alice-main"] [data-action="party-initiative"]'),null,'Other players’ initiative is read-only.');
    assert.equal(await alice.page.$('[data-party-character="bob-main"] [data-action="party-initiative"]'),null);
    await press(bob.page,'[data-action="party-initiative"][aria-label="Enter initiative for Jane"]');await fill(bob.page,'temporaryModifier','0');await submit(bob.page);await closed(bob.page);await bob.page.waitForFunction(()=>document.querySelector('.party-feed')?.textContent.includes('Jane rolled'));
    await click(alice.page,'party-next-turn');await Promise.all([alice,bob].map(({page})=>page.waitForFunction(()=>document.querySelector('.party-player.is-current h2')?.textContent==='Melchior')));await click(alice.page,'party-next-turn');await bob.page.waitForFunction(()=>document.querySelector('.party-player:first-child h2')?.textContent==='Teyla');
    assert.equal(await bob.page.$('[data-action="party-next-turn"]'),null);
    assert.equal(await bob.page.$('[data-action="party-end-combat"]'),null);
    await click(alice.page,'party-end-combat');await bob.page.waitForFunction(()=>!document.querySelector('[data-action="party-initiative"]'));
    await click(alice.page,'party-start-combat');await bob.page.waitForSelector('[data-initiative-method]');assert.equal(await bob.page.$eval('#modal [name="temporaryModifier"]',n=>n.value),'0');await click(bob.page,'close');await alice.page.waitForSelector('[data-initiative-method]');await click(alice.page,'close');await alice.page.waitForFunction(()=>document.querySelector('#modal[open]')?.textContent.includes('Teyla'));await click(alice.page,'close');await click(alice.page,'party-end-combat');
    phase='member sheet';await press(bob.page,`[data-action="party-member"][aria-label="Interact with Melchior"]`);await click(bob.page,'cloud-view');await text(bob.page,'Saving throws');assert.equal(await bob.page.$('#modal [data-action="hp-apply"]'),null);await click(bob.page,'close');
    phase='money acceptance';
    await press(alice.page,'[data-action="party-member"][aria-label="Interact with Jane"]');await click(alice.page,'party-offer-money');await alice.page.waitForSelector('#modal [name="coin"]');await alice.page.select('#modal [name="coin"]','gold');await fill(alice.page,'amount','7');await submit(alice.page);await closed(alice.page);await bob.page.waitForSelector('[data-action="party-transfer-accept"]');
    await waitForValue(alice.page,a.id,'gold',a.gold-7);
    assert.equal((await accountState(bob.page)).characters.find(c=>c.id===b.id).gold,b.gold);await click(bob.page,'party-transfer-accept');await waitForValue(bob.page,b.id,'gold',b.gold+7);
    phase='item decline';
    const arrows=a.items.find(i=>i.name==='Arrows');
    await press(alice.page,'[data-action="party-member"][aria-label="Interact with Jane"]');await click(alice.page,'party-offer-item');await alice.page.waitForSelector('#modal [name="itemId"]');await alice.page.select('#modal [name="itemId"]',arrows.id);await fill(alice.page,'amount','3');await submit(alice.page);await closed(alice.page);await bob.page.waitForSelector('[data-action="party-transfer-decline"]');
    await waitForQuantity(alice.page,a.id,arrows.id,arrows.qty-3);
    await click(bob.page,'party-transfer-decline');await waitForQuantity(alice.page,a.id,arrows.id,arrows.qty);
    phase='live damage and notifications';await bob.page.goto(url+'#inventory');await alice.page.goto(url+'#sheet');await click(alice.page,'hp');await fill(alice.page,'amount','4');await press(alice.page,'[data-action="hp-apply"][data-kind="damage"]');await bob.page.waitForSelector('#party-notification:not([hidden])');await press(bob.page,'#party-notification [data-action="navigate"]');await bob.page.waitForFunction(()=>location.hash==='#party'&&document.querySelector('.party-feed')?.textContent.includes('takes 4 damage'));
    phase='notifications follow the active character';
    await bob.page.goto(url+'#inventory');
    await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:1,kind:'damage'}}]);
    await bob.page.waitForFunction(()=>document.querySelector('#party-notification:not([hidden])')?.textContent.includes('takes 1 damage'));
    await press(bob.page,'#topbar [data-action="characters"]');await press(bob.page,`[data-action="switch-character"][data-id="${b2.id}"]`);await closed(bob.page);
    await bob.page.waitForSelector('#party-notification[hidden]');
    await bob.page.goto(url+'#settings');await press(bob.page,'.party-settings [data-action="party-session-toggle"]');await bob.page.goto(url+'#inventory');await bob.page.reload();
    const aliceSessionCard=`#party-session-header .session-member[data-id="${alice.uid}_${a.id}"]`;
    await bob.page.waitForSelector(aliceSessionCard);
    assert.equal((await accountState(bob.page)).activeId,b2.id,'Background party setup keeps the active character');
    await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:1,kind:'heal'}}]);
    await bob.page.waitForSelector(aliceSessionCard+'.reaction-healing');
    assert.equal(await bob.page.$eval('#party-notification',node=>node.hidden),true,'Party activity stays quiet for an unshared active character');
    await bob.page.goto(url+'#settings');await press(bob.page,'.party-settings [data-action="party-session-toggle"]');
    await press(bob.page,'#topbar [data-action="characters"]');await press(bob.page,`[data-action="switch-character"][data-id="${b.id}"]`);await closed(bob.page);await bob.page.goto(url+'#party');
    phase='portrait reactions';await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:2,kind:'heal'}}]);await bob.page.waitForSelector('[data-party-character="alice-main"].reaction-healing');assert.equal(await bob.page.$eval('[data-party-character="alice-main"] .party-heal-sparks',node=>getComputedStyle(node).display),'block');
    await storeCall(alice,'apply',[a.id,{id:uid(),live:[{key:'inspiration',before:0,after:1}]}]);await bob.page.waitForSelector('[data-party-character="alice-main"] .party-portrait.is-inspired');
    await press(bob.page,'[data-party-character="alice-main"] [data-action="party-status"]');await bob.page.waitForFunction(()=>document.querySelector('#modal-title')?.textContent==='Heroic Inspiration');await click(bob.page,'close');
    await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:999,kind:'damage'}}]);await bob.page.waitForSelector('[data-party-character="alice-main"].is-unconscious');await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:20,kind:'heal'}}]);await bob.page.waitForFunction(()=>!document.querySelector('[data-party-character="alice-main"]')?.classList.contains('is-unconscious'));
    phase='shared roll';await alice.page.goto(url+'#dice');
    await press(alice.page,'[data-action="navigate"][data-route="party"]');
    await Promise.all([alice,bob].map(({page})=>page.evaluate(async()=>{
      const {sound}=await import('./sound.js'),play=sound.play;
      window.sharedRollSounds=[];
      sound.play=(event,options)=>{if(event==='dice.multiple')window.sharedRollSounds.push(options);return play(event,options);};
    })));
    const trayHeight=await alice.page.$eval('#party-roll',n=>n.getBoundingClientRect().height);
    assert.equal(await alice.page.$('.party-roll-controls .dice-notation, [name="party-expression"]'),null);
    const quantity=await alice.page.$('[data-dice-wheel="quantity"]'),dieType=await alice.page.$('[data-dice-wheel="sides"]');
    await quantity.press('ArrowUp');await dieType.press('Home');await dieType.press('ArrowUp');
    await alice.page.select('[name="party-label"]','custom');
    assert.equal(await alice.page.$eval('[name="party-custom-label"]',input=>input.disabled),false);
    await alice.page.select('[name="party-label"]','Stealth');
    await click(alice.page,'party-roll');assert.equal(await alice.page.$('#modal[open]'),null);
    const rollId=await alice.page.$eval('#party-roll',n=>n.dataset.rollId);await bob.page.waitForFunction(rollId=>document.querySelector('#party-roll')?.dataset.rollId===rollId&&['settled','static'].includes(document.querySelector('#party-roll .dice-stage')?.dataset.state),{},rollId);
    const remote=await bob.page.$$eval('#party-roll .dice-stage-faces span',nodes=>nodes.map(n=>Number(n.textContent)));await alice.page.waitForFunction(()=>['settled','static'].includes(document.querySelector('#party-roll .dice-stage')?.dataset.state));assert.deepEqual(remote,await alice.page.$$eval('#party-roll .dice-stage-faces span',nodes=>nodes.map(n=>Number(n.textContent))));assert.equal(await alice.page.$eval('#party-roll',n=>n.getBoundingClientRect().height),trayHeight);
    assert.match(await bob.page.$eval('.party-last-roll',node=>node.textContent),/Stealth.*2d6/);
    const sharedCues=await Promise.all([alice,bob].map(({page})=>page.evaluate(()=>window.sharedRollSounds)));
    assert.deepEqual(sharedCues,[[{variant:remote[0]}],[{variant:remote[0]}]],'Both players hear the same multiple-dice sample.');
    phase='shared quick roll';
    await alice.page.goto(url+'#dice');
    await press(alice.page,'#dice-form button[value="quick"]');
    await bob.page.waitForFunction(rollId=>{
      const tray=document.querySelector('#party-roll');
      return tray?.dataset.rollId!==rollId&&tray?.querySelector('.dice-stage[data-state="static"]');
    },{},rollId);
    assert.equal(await bob.page.$('#party-roll .dice-stage canvas'),null);
    await alice.page.goto(url+'#party');
    phase='rest vote';
    await click(alice.page,'party-rest');await click(alice.page,'party-rest-short');
    await bob.page.waitForSelector('[data-action="party-rest-yes"]');await click(bob.page,'party-rest-yes');
    await bob.page.waitForSelector('.rest-illustration');await click(bob.page,'close');
    await bob.page.waitForFunction(()=>document.querySelector('.party-requests')?.textContent.includes('2 yes · 0 no'));
    await click(alice.page,'close');
    phase='town stores';
    const balance=walletTotal((await accountState(bob.page)).characters.find(c=>c.id===b.id));
    await click(alice.page,'party-stores');await click(alice.page,'party-shop-new');
    await fill(alice.page,'shopName','Camp & Kettle');
    await alice.page.select('[name="shopType"]','outfitter');
    await alice.page.waitForSelector('[data-shop-line][data-id="rope"][data-key="stock"]');
    await alice.page.$eval('[data-shop-line][data-id="rope"][data-key="stock"]',input=>input.value='1');
    await alice.page.$eval('[data-shop-line][data-id="rope"][data-key="priceOverride"]',input=>input.value='125');
    await alice.page.$eval('[data-shop-line][data-id="rope"][data-key="sellOverride"]',input=>input.value='42');
    await press(alice.page,'.shop-editor-tool:has([name="magicRarity"]) summary');
    await alice.page.select('[name="magicRarity"]','Rare');
    assert.equal(await alice.page.$('[name="magicType"] option[value="Rings"]'),null,'The outfitter offers magic adventuring gear.');
    await alice.page.select('[name="magicType"]','Wondrous Items');
    await click(alice.page,'party-shop-random');
    await alice.page.waitForFunction(()=>document.querySelector('[data-shop-feedback]')?.textContent==='Added 3 magic items.');
    await press(alice.page,'[name="shopOpen"]');await submit(alice.page);
    await alice.page.waitForSelector('[data-action="party-shop-browse"]');
    await alice.page.screenshot({path:resolve(diagnostics,'stores-management-desktop.png')});
    await click(bob.page,'party-stores');await click(bob.page,'party-shop-browse');
    await bob.page.waitForFunction(()=>document.querySelector('.shop-item-price [aria-label="Unlimited stock"]')?.textContent==='∞');
    assert.equal(await bob.page.$('[data-action="party-shop-new"]'),null);
    await bob.page.setViewport({width:390,height:844});
    await bob.page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    for(const theme of ['dark','light']){
      await bob.page.evaluate(theme=>QuestlogTheme.set(theme),theme);
      assert.ok(await bob.page.$eval('#modal',node=>node.scrollWidth<=node.clientWidth+1),'Store fits the mobile dialog');
      await bob.page.screenshot({path:resolve(diagnostics,`storefront-${theme}-mobile.png`)});
    }
    await bob.page.setViewport({width:1440,height:1100});
    await bob.page.type('[name="shopSearch"]','Magic · Wondrous');
    await bob.page.waitForFunction(()=>document.querySelectorAll('.shop-item').length===3);
    await bob.page.$eval('[name="shopSearch"]',input=>{input.value='torch';input.dispatchEvent(new Event('input',{bubbles:true}));});
    await press(bob.page,'[data-action="party-shop-detail"][data-id="torch"]');
    await fill(bob.page,'shopQuantity','99999');await submit(bob.page);
    await bob.page.waitForFunction(()=>document.querySelector('#form-error:not([hidden])')?.textContent.includes('enough coins'));
    assert.equal(walletTotal((await accountState(bob.page)).characters.find(c=>c.id===b.id)),balance);
    await click(bob.page,'party-shop-back');
    await bob.page.waitForSelector('.shop-item');
    await bob.page.type('[name="shopSearch"]','rope');
    await press(bob.page,'[data-action="party-shop-detail"][data-id="rope"]');await submit(bob.page);
    await bob.page.waitForFunction(()=>Array.from(document.querySelectorAll('.shop-item')).some(row=>row.textContent.includes('Rope')&&row.textContent.includes('Sold Out')));
    const shopper=(await accountState(bob.page)).characters.find(c=>c.id===b.id),rope=shopper.items.find(item=>item.catalogId==='rope');
    assert.equal(rope.qty,1);assert.equal(walletTotal(shopper),balance-125);
    await press(bob.page,'[data-action="party-shop-mode"][data-mode="sell"]');
    await press(bob.page,`[data-action="party-shop-detail"][data-id="${rope.id}"]`);await submit(bob.page);
    await bob.page.waitForSelector('[data-shop-view="browse"]');
    const sold=(await accountState(bob.page)).characters.find(c=>c.id===b.id);
    assert.equal(sold.items.some(item=>item.id===rope.id),false);assert.equal(walletTotal(sold),balance-125+42);
    await click(alice.page,'close');await click(bob.page,'close');
    phase='session header and notification preference';await press(bob.page,'.party-heading [data-action="party-session-toggle"]');await bob.page.goto(url+'#journal');await bob.page.waitForSelector('body.session-mode #party-session-header:not([hidden])');assert.equal(await bob.page.$eval('#topbar',node=>getComputedStyle(node).display),'none');await bob.page.goto(url+'#settings');await click(bob.page,'party-notifications-toggle');assert.equal((await accountState(bob.page)).settings.partyNotifications,false);await bob.page.reload();await bob.page.waitForSelector('body.session-mode');assert.equal((await accountState(bob.page)).settings.partyNotifications,false);
    phase='session portrait effects';
    await bob.page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
    const sessionPortrait=`#party-session-header .session-member[data-id="${alice.uid}_${a.id}"]`;
    await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:2,kind:'damage'}}]);
    await bob.page.waitForSelector(sessionPortrait+'.reaction-damage .party-portrait');
    assert.equal(await bob.page.$eval(sessionPortrait+' .party-portrait',node=>getComputedStyle(node).animationName),'party-shake');
    await storeCall(alice,'apply',[a.id,{id:uid(),hpAction:{amount:2,kind:'heal'}}]);
    await bob.page.waitForSelector(sessionPortrait+'.reaction-healing .party-heal-sparks',{visible:true});
    phase='skill finder';await bob.page.goto(url+'#party');assert.equal(await bob.page.$('.party-skill-finder'),null);await click(bob.page,'party-skills');await bob.page.select('[data-party-skill]','Stealth');await bob.page.waitForFunction(()=>document.querySelector('#modal .party-skill-results')?.textContent.includes('+6'));await click(bob.page,'close');
    await bob.page.screenshot({path:resolve(diagnostics,'party-session-desktop.png'),fullPage:true});
    phase='sticky session filters';assert.equal(await bob.page.$eval('.session-party-name',n=>n.textContent),'');
    for(const width of [390,1440]){await bob.page.setViewport({width,height:700});await bob.page.goto(url+'#inventory');await bob.page.waitForSelector('.list-toolbar');await bob.page.evaluate(()=>scrollTo(0,700));assert.ok(await bob.page.$eval('.list-toolbar',n=>{const header=document.querySelector('#party-session-header');return getComputedStyle(n).position==='sticky'&&Math.abs(n.getBoundingClientRect().top-header.getBoundingClientRect().bottom)<1;}),'Session header keeps regular filters sticky below it');}
    await press(bob.page,'.session-party-name');await bob.page.waitForSelector('.party-player');
    phase='party management and switching';const second=await storeCall(alice,'createParty',['The second fellowship','Alice']);await storeCall(alice,'share',[second,a3]);await alice.page.goto(url+'#party-manage');await alice.page.waitForFunction(()=>document.querySelectorAll('.party-management-card').length===2);
    assert.equal(await alice.page.$('.party-character'),null);assert.doesNotMatch(await alice.page.$eval('#main',n=>n.textContent),/Open party/);
    await press(alice.page,`[data-action="cloud-edit-party"][data-id="${second}"]`);assert.equal((await accountState(alice.page)).activeId,a.id,'Editing another party keeps the current character');
    for(const width of [320,390]){await alice.page.setViewport({width,height:844});assert.ok(await alice.page.$eval('[data-action="cloud-join"]',n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}),'Join invitation fits mobile');assert.equal(await alice.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
    await alice.page.screenshot({path:resolve(diagnostics,'party-management-mobile.png'),fullPage:true});
    await press(alice.page,`[data-action="cloud-select-party"][data-id="${second}"]`);await alice.page.waitForSelector('[data-party-character="alice-third"]');assert.equal((await accountState(alice.page)).activeId,a3.id);
    await alice.page.goto(url+'#party-manage');await press(alice.page,`[data-action="cloud-select-party"][data-id="${party}"]`);await alice.page.waitForSelector('[data-party-character="alice-main"]');assert.equal((await accountState(alice.page)).activeId,a.id);
    await alice.page.setViewport({width:390,height:844});assert.ok(await alice.page.$$eval('.party-player',nodes=>nodes.every(n=>n.getBoundingClientRect().height<250)),'Mobile cards stay compact');await alice.page.screenshot({path:resolve(diagnostics,'party-updated-mobile.png'),fullPage:true});

    phase='encounter preparation';
    await alice.page.setViewport({width:1440,height:1000});
    await bob.page.setViewport({width:390,height:844});
    const third=make('Mira','third-main'),charlie=await open('charlie',[third]);
    await storeCall(charlie,'join',[await storeCall(alice,'invite',[party]),'Charlie']);
    await storeCall(charlie,'share',[party,third]);
    await charlie.page.waitForSelector('[data-party-character="third-main"]');
    await click(charlie.page,'party-rest-no');await closed(charlie.page);
    await alice.page.waitForSelector('[data-action="encounter-library"]');
    assert.equal(await bob.page.$('[data-action="encounter-library"]'),null);
    assert.equal(await charlie.page.$('[data-action="encounter-library"]'),null);
    await click(alice.page,'encounter-library');
    const creatureCredits='#modal a[href^="./assets/creatures/"]';
    assert.equal(await alice.page.$(creatureCredits),null);
    await click(alice.page,'encounter-create');
    await fill(alice.page,'name','Goblin road ambush');await submit(alice.page);
    await click(alice.page,'encounter-catalog');
    assert.equal(await alice.page.$(creatureCredits),null);
    await alice.page.type('[name="query"]','Goblin Warrior');
    await alice.page.select('#modal [name="type"]','fey');
    await alice.page.select('#modal [name="cr"]','1/4');
    await press(alice.page,'[data-action="encounter-select"][data-template="srd-goblin-warrior"]');
    assert.equal(await alice.page.$eval('#modal [name="visibility"]',node=>node.value),'named');
    await fill(alice.page,'quantity','2');await fill(alice.page,'notes','Hide the scout behind the cart.');
    await submit(alice.page);
    await alice.page.waitForFunction(()=>document.querySelector('[data-encounter-dialog="builder"]')?.textContent.includes('Goblin Warrior #2'));
    await alice.page.screenshot({path:resolve(diagnostics,'encounter-builder-desktop.png')});
    await click(alice.page,'encounter-start');
    await Promise.all([bob,charlie].map(({page})=>page.waitForSelector('[data-initiative-method]')));
    const physical=async (page,total)=>{
      await page.select('[data-initiative-method]','physical');
      await fill(page,'initiativeTotal',String(total));await submit(page);
    };
    // Keep the first two turns ahead of the other goblin's rolled d20 + 2.
    const melchiorInitiative=30, scoutInitiative=25;
    await physical(bob.page,12);await physical(charlie.page,8);
    for(const [name,value] of [['Melchior',melchiorInitiative],['Teyla',5]]){
      await alice.page.waitForFunction(name=>document.querySelector('#modal[open]')?.textContent.includes(`Enter initiative for ${name}`),{},name);
      await physical(alice.page,value);
    }
    await closed(alice.page);
    for(const {page} of [bob,charlie]){
      await page.waitForFunction(()=>document.querySelectorAll('.encounter-card').length===2);
      assert.deepEqual(await page.$$eval('.encounter-card strong',nodes=>nodes.map(n=>n.textContent)),['Goblin Warrior #1','Goblin Warrior #2']);
      assert.doesNotMatch(await page.$eval('.encounter-section',node=>node.textContent),/ambush|scout/);
    }

    phase='open creature after initiative sync';
    await alice.page.waitForFunction(melchiorInitiative=>{
      const scores=Array.from(document.querySelectorAll('.encounter-turns > li'),row=>row.textContent);
      return scores.join('|')===`Melchior · ${melchiorInitiative}|Jane · 12|Mira · 8|Teyla · 5` &&
        document.querySelectorAll('.encounter-card [data-action="encounter-creature"]').length===2;
    },{},melchiorInitiative);
    const first=await alice.page.$$eval('.encounter-card [data-action="encounter-creature"]',nodes=>
      nodes.find(node=>node.querySelector('strong')?.textContent==='Goblin Warrior #1').dataset.id);
    const firstCreature=`[data-action="encounter-creature"][data-id="${first}"]`;
    const firstCard=`.encounter-card ${firstCreature}`;
    phase='bulk creature initiative';
    await click(alice.page,'encounter-initiative');
    const secondCreature=await alice.page.$$eval('[name="creature"]',nodes=>nodes[1].value);
    const secondCheckbox=`[name="creature"][value="${secondCreature}"]`;
    await press(alice.page,secondCheckbox);
    await submit(alice.page);
    const results='[data-encounter-dialog="initiative-results"]';
    await alice.page.waitForSelector(results);
    assert.deepEqual(await alice.page.$$eval(`${results} dt`,nodes=>nodes.map(node=>node.textContent)),['Goblin Warrior #1']);
    const total=await alice.page.$eval(`${results} dd`,node=>node.textContent);
    await press(alice.page,`${results} [data-action="close"]`);
    await closed(alice.page);
    await alice.page.waitForFunction((firstCard,total)=>document.querySelector(firstCard)?.parentElement.textContent.includes(`Initiative ${total}`),{},firstCard,total);
    assert.match(await alice.page.$eval(`[data-action="encounter-creature"][data-id="${secondCreature}"]`,node=>node.parentElement.textContent),/Awaiting initiative/);
    await click(alice.page,'encounter-initiative');
    await press(alice.page,'[name="group"]');
    await alice.page.select('[name="mode"]','advantage');
    await submit(alice.page);
    await alice.page.waitForSelector(results);
    assert.deepEqual(await alice.page.$$eval(`${results} dt`,nodes=>nodes.map(node=>node.textContent)),['Goblin Warrior #1','Goblin Warrior #2']);
    const totals=await alice.page.$$eval(`${results} dd`,nodes=>nodes.map(node=>node.textContent));
    assert.match(totals[0],/^\d+$/);
    assert.equal(totals[0],totals[1],'Identical creatures share one roll when grouped');
    await press(alice.page,`${results} [data-action="close"]`);
    await closed(alice.page);

    phase='mobile creature conditions';
    await alice.page.setViewport({width:320,height:844});
    await press(alice.page,firstCard);
    await alice.page.waitForSelector('#modal[open] [data-encounter-dialog="combat"]');
    await press(alice.page,'details:has(.condition-grid) > summary');
    const conditions='[data-action="encounter-condition"]';
    assert.ok(await alice.page.$$eval(conditions,buttons=>buttons.length>0&&buttons.every(button=>{
      const box=button.getBoundingClientRect(),icon=button.firstElementChild.getBoundingClientRect();
      return button.getAttribute('aria-label')&&button.textContent.trim()===''&&box.width>=44&&box.height>=44&&
        Math.abs((box.left+box.right)-(icon.left+icon.right))<2&&
        Math.abs((box.top+box.bottom)-(icon.top+icon.bottom))<2&&box.left>=0&&box.right<=innerWidth;
    })),'Creature condition controls are centered and accessible on a 320px screen');
    const poisoned=`${conditions}[data-condition="Poisoned"]`;
    await press(alice.page,poisoned);
    await alice.page.waitForSelector(`${poisoned}[aria-pressed="true"]`);
    assert.ok(await alice.page.$eval(poisoned,button=>button===document.activeElement));
    await press(alice.page,poisoned);
    await alice.page.waitForSelector(`${poisoned}[aria-pressed="false"]`);
    await alice.page.setViewport({width:1440,height:1000});
    phase='reveal creature';
    await press(alice.page,'[data-encounter-dialog="combat"] [data-action="encounter-setup"]');
    await alice.page.select('#modal [name="visibility"]','unknown');
    await fill(alice.page,'publicName','Cloaked scout');await fill(alice.page,'initiative',String(scoutInitiative));
    await submit(alice.page);await closed(alice.page);
    for(const {page} of [bob,charlie]){
      await page.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('Cloaked scout'),{},firstCard);
      assert.match(await page.$eval(firstCard,node=>node.textContent),/Cloaked scout.*Healthy/s);
      assert.match(await page.$eval(firstCard+' img',node=>node.src),/silhouette\.svg$/);
      assert.equal(await page.$$eval('.encounter-card',cards=>cards.length),2);
    }
    phase='player creature notes';
    await press(bob.page,firstCard);
    await click(bob.page,'encounter-edit-notes');
    await fill(bob.page,'creatureName','Cart lookout');
    await fill(bob.page,'creatureNotes','Keep an eye on <the cart>.');
    await submit(bob.page);
    assert.equal(await bob.page.$eval('#modal-title',node=>node.textContent),'Cart lookout');
    assert.equal(await bob.page.$eval('.encounter-notes p',node=>node.textContent),'Keep an eye on <the cart>.');
    await click(bob.page,'close');
    await bob.page.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('Cart lookout'),{},firstCard);
    assert.match(await charlie.page.$eval(firstCard,node=>node.textContent),/Cloaked scout/);
    assert.match(await alice.page.$eval(firstCard,node=>node.textContent),/Goblin Warrior #1/);

    phase='advance mixed encounter turns';
    await click(alice.page,'party-next-turn');
    const melchiorTurn='.party-player.is-current[data-party-character="alice-main"]';
    await Promise.all([bob,alice].map(({page})=>page.waitForSelector(melchiorTurn)));
    await click(alice.page,'party-next-turn');
    await alice.page.waitForSelector(`.encounter-card.is-current ${firstCreature}`);
    await bob.page.waitForFunction(()=>document.querySelector('.encounter-turns [aria-current="true"]')?.textContent==='Creature turn');
    assert.doesNotMatch(await bob.page.$eval('.encounter-turns',node=>node.textContent),/Goblin|Cloaked scout|Cart lookout/);
    assert.equal(await bob.page.$('.encounter-card.is-current'),null);
    assert.equal(await bob.page.$eval('.party-encounter-status',node=>node.textContent),'Round 1 · Creature turn');
    const sessionTurn='#party-session-header .session-member.is-current[aria-current="true"]';
    assert.equal(await bob.page.$eval(sessionTurn,node=>node.textContent.trim()),'Creature turn');
    assert.equal(await bob.page.$('#party-session-header [data-action="encounter-creature"]'),null);
    assert.equal(await bob.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await bob.page.screenshot({path:resolve(diagnostics,'encounter-playing-mobile.png'),fullPage:true});
    phase='creature damage and targeted notice';
    await press(alice.page,firstCard);await fill(alice.page,'amount','6');await click(alice.page,'encounter-damage');
    await bob.page.waitForFunction(()=>document.querySelector('.encounter-card')?.textContent.includes('Bloodied'));
    await click(alice.page,'encounter-record');
    await press(alice.page,`#modal [name="target"][value="${sharedBob}"]`);
    await press(alice.page,`#modal [name="target"][value="${alice.uid}_${a.id}"]`);
    await fill(alice.page,'attackTotal','19');await fill(alice.page,'amount','3');await fill(alice.page,'damageType','Piercing');
    const aliceTarget='#modal .encounter-target:has([value="'+alice.uid+'_'+a.id+'"])';
    await press(alice.page,aliceTarget+' summary');
    await alice.page.$eval(aliceTarget+' [data-target-component] input',el=>el.value='1');
    const beforeHit=(await accountState(bob.page)).characters.find(c=>c.id===b.id).hp;
    await submit(alice.page);
    await bob.page.waitForSelector('.encounter-inbox [data-action="encounter-review-hit"]');
    await alice.page.waitForFunction(()=>document.querySelector('.encounter-inbox')?.textContent.includes('1 Piercing damage'));
    assert.equal(await charlie.page.$('.encounter-inbox'),null);
    assert.equal((await accountState(bob.page)).characters.find(c=>c.id===b.id).hp,beforeHit);
    await click(bob.page,'encounter-review-hit');
    assert.equal(await bob.page.$eval('#modal [name="amount"]',node=>node.value),'3');
    await press(bob.page,'#modal [data-action="hp-apply"][data-kind="damage"]');
    await waitForValue(bob.page,b.id,'hp',beforeHit-3);
    phase='return to the party and dismiss the reviewed notice';
    // Chromium can throttle the animation frames used by Locator.click in a
    // background tab. Foreground the player before interacting with their inbox.
    await bob.page.bringToFront();
    await press(bob.page,'.session-party-name');
    const dismissHit='.encounter-inbox [data-action="encounter-dismiss-hit"]';
    await bob.page.waitForSelector(dismissHit,{visible:true});
    await press(bob.page,dismissHit);
    await bob.page.waitForFunction(()=>!document.querySelector('.encounter-inbox'));
    await bob.page.reload();
    await bob.page.waitForSelector(firstCard);
    assert.match(await bob.page.$eval(firstCard,node=>node.textContent),/Cart lookout.*Bloodied/s);
    await press(bob.page,firstCard);
    assert.equal(await bob.page.$eval('.encounter-notes p',node=>node.textContent),'Keep an eye on <the cart>.');
    await click(bob.page,'close');
    phase='typed area damage';
    await alice.page.evaluate(async party=>{
      const sdk=await import('./firebase-sdk/firebase.js'),{CloudStore}=await import('./cloud-store.js');
      const store=new CloudStore({sdk,db:sdk.getFirestore()},sdk.getAuth().currentUser.uid);
      const {id,runId}=(await sdk.getDocFromServer(store.ref(`parties/${party}/session/encounter`))).data();
      await store.encounters.mutate(party,id,{kind:'add',runId,quantity:1,template:{id:'venom-trap',name:'Venom trap',stats:{actions:[
        {name:'Poisoned volley',damage:[{formula:'3',type:'Piercing'},{formula:'2',type:'Poison'}]}
      ]}}});
    },party);
    const trap=await alice.page.waitForFunction(()=>[...document.querySelectorAll('.encounter-card button')]
      .find(button=>button.querySelector('strong')?.textContent==='Venom trap')?.dataset.id);
    await press(alice.page,`.encounter-card [data-action="encounter-creature"][data-id="${await trap.jsonValue()}"]`);
    await click(alice.page,'encounter-attack');
    await press(alice.page,`#modal [name="target"][value="${sharedBob}"]`);
    await press(alice.page,`#modal [name="target"][value="${alice.uid}_${a.id}"]`);
    await click(alice.page,'encounter-roll-damage');
    assert.match(await alice.page.$eval('[data-damage-roll]',el=>el.textContent),/Piercing.*3.*Poison.*2.*Total 5/);
    const bobTarget=`#modal .encounter-target:has([value="${sharedBob}"])`;
    await press(alice.page,bobTarget+' summary');
    await alice.page.$eval(bobTarget+' [data-target-component="1"] input',el=>el.value='0');
    await submit(alice.page);
    await alice.page.waitForFunction(()=>document.querySelector('.encounter-inbox')?.textContent.includes('3 Piercing + 2 Poison'));
    await bob.page.waitForFunction(()=>document.querySelector('.encounter-inbox')?.textContent.includes('3 Piercing damage'));
    assert.equal(await charlie.page.$('.encounter-inbox'),null);
    const network=(page,online)=>page.evaluate(async online=>{
      const sdk=await import('./firebase-sdk/firebase.js');
      await sdk[online?'enableNetwork':'disableNetwork'](sdk.getFirestore());
    },online);
    await network(alice.page,false);
    await alice.page.waitForFunction(()=>document.querySelector('.encounter-section')?.textContent.includes('last known state'));
    await click(alice.page,'encounter-pause');
    await text(alice.page,'Connect to the party before changing an encounter.');
    await network(alice.page,true);
    await alice.page.waitForFunction(()=>!document.querySelector('.encounter-section')?.textContent.includes('last known state'));
    await click(alice.page,'encounter-pause');
    await charlie.page.waitForFunction(()=>document.querySelector('.party-encounter-status')?.textContent.includes('Encounter paused'));
    await click(alice.page,'encounter-resume');
    await alice.page.waitForSelector('[data-action="encounter-pause"]');
    await click(alice.page,'encounter-end');await submit(alice.page);
    await Promise.all([bob,charlie].map(({page})=>page.waitForFunction(()=>!document.querySelector('.encounter-section'))));
    await bob.page.waitForFunction(key=>localStorage.getItem(key)===null,{},`questlog.encounterNotes.${bob.uid}.${party}`);
    await click(alice.page,'encounter-library');await click(alice.page,'encounter-builder');await click(alice.page,'encounter-archive');
    await alice.page.waitForFunction(()=>document.querySelector('[data-encounter-dialog="builder"]')?.textContent.includes('Archived'));
    assert.deepEqual(errors,[]);
  }catch(error){
    const states={};
    for(const {name,page} of instances){
      states[name]=await page.evaluate(()=>({url:location.href,body:document.body.innerText,status:document.querySelector('[data-cloud-status]')?.textContent})).catch(()=>null);
      await page.screenshot({path:resolve(diagnostics,`${name}-failure.png`),fullPage:true}).catch(()=>{});
      const html=await page.content().catch(()=>null);if(html)await writeFile(resolve(diagnostics,`${name}-failure.html`),html).catch(()=>{});
    }
    await writeFile(resolve(diagnostics,'state.json'),JSON.stringify({phase,errors,messages,states},null,2)).catch(()=>{});
    error.message+=`\nPhase: ${phase}\nBrowser errors: ${errors.join('; ')}`;throw error;
  }
  finally{await browser.close();await new Promise(done=>server.close(done));}
});
