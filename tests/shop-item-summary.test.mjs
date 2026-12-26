import test from 'node:test';
import assert from 'node:assert/strict';
import {findEquipment,itemFromEquipment} from '../catalog.js';
import {shopItemSummary} from '../shop-item-summary.js';
import {createShopUI} from '../shop-ui.js';
import {newShop,merchandiseLine,prepareShop} from '../shop-model.js';
import {makeCharacter} from '../model.js';
const summary=id=>shopItemSummary(findEquipment(id)).join(' | ');

test('shop armor summary shows actual AC formula, armor type, weight, and penalties',()=>{
  assert.match(summary('breastplate'),/AC 14 \+ Dex \(max \+2\).*Medium.*20 lb/);
  assert.match(summary('chain-mail'),/AC 16.*Heavy.*55 lb.*Str 13.*Stealth disadvantage/);
  assert.match(summary('leather-armor'),/AC 11 \+ Dex.*Light/);
  assert.match(summary('shield'),/AC \+2/);
  assert.match(summary('magic-armor-1-2-or-3-1'),/\+1 AC bonus.*Choose base armor/);
  assert.doesNotMatch(summary('magic-armor-1-2-or-3-1'),/AC 12/);
  const saved={...itemFromEquipment(findEquipment('breastplate')),name:'Ceremonial breastplate',weight:19};
  assert.match(shopItemSummary(saved).join(' '),/AC 14.*19 lb/);
});
test('weapon, healing, magic and mundane summaries display relevant distinct stats',()=>{
  assert.match(summary('longsword'),/1d8 Slashing.*Versatile \(1d10\).*Mastery: Sap/);
  assert.match(summary('longbow'),/1d8 Piercing.*150\/600 ft.*Mastery: Slow/);
  assert.match(summary('potion-of-healing'),/Heal 2d4 \+ 2 HP/);
  assert.match(summary('magic-potion-of-greater-healing'),/Heal 4d4 \+ 4 HP/);
  assert.match(summary('magic-gloves-of-thievery'),/\+5 Sleight of Hand/);
  assert.match(summary('magic-cloak-of-protection'),/\+1 AC.*\+1 saves.*Attunement/);
  assert.match(summary('healers-kit'),/10 uses/);
  assert.match(summary('rope'),/50 feet long/);
  assert.deepEqual(shopItemSummary({name:'Unknown Plate',category:'Armor',weight:5,details:'Private custom item'}),['5 lb']);
});
test('actual storefront list renders quick stats alongside price, stock and View before opening details',async()=>{
  const c=makeCharacter({name:'Adventurer',gold:400});
  const shop={id:'armorer',...prepareShop({...newShop('armorer'),name:'Armorer',open:true,items:Object.fromEntries(['breastplate','chain-mail','shield'].map(id=>[id,merchandiseLine(findEquipment(id))]))})};
  const hosts=new Map();
  const root={querySelector:selector=>{if(selector==='[name="shopSearch"]')return {value:''};if(!hosts.has(selector))hosts.set(selector,{innerHTML:'',focus(){}});return hosts.get(selector)}};
  const modal={open:false,querySelector:selector=>selector==='[data-shop-view]'?root:selector==='#modal-title'?{}:null,addEventListener(){},close(){this.open=false}};
  const previous=globalThis.localStorage;
  Object.defineProperty(globalThis,'localStorage',{value:{length:0,key(){return null}},configurable:true});
  try{
    const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
    const ui=createShopUI({esc,btn:(name,label,style,attrs='')=>'<button data-action="'+name+'" '+attrs+'>'+label+'</button>',field:()=>'',actions:()=>'',setModal(){modal.open=true},modal,toast:message=>assert.fail(message),getState:()=>({settings:{},activeId:c.id,characters:[c]}),party:()=>({id:'party',ownerId:'other',name:'Party',characters:[{ownerId:'player',characterId:c.id}]}),user:()=>({uid:'player'}),store:()=>({watchShops(id,manage,callback){callback([shop]);return ()=>{}},watchShop(id,s,callback){callback(shop);return ()=>{}}})});
    ui.handle('party-stores',{dataset:{}});await new Promise(resolve=>setImmediate(resolve));
    ui.handle('party-shop-browse',{dataset:{id:'armorer'}});await new Promise(resolve=>setImmediate(resolve));
    const html=hosts.get('[data-shop-merchandise]').innerHTML;
    assert.match(html,/Breastplate<\/strong><small class="shop-quick-stat">AC 14 \+ Dex/);
    assert.match(html,/Chain Mail<\/strong>[\s\S]*?AC 16.*Stealth disadvantage/);
    assert.match(html,/400 gp/);assert.match(html,/Unlimited stock/);assert.match(html,/data-action="party-shop-detail"/);
  }finally{Object.defineProperty(globalThis,'localStorage',{value:previous,configurable:true})}
});
