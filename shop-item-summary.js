// A compact, non-character-specific preview of merchandise. Keep purchase
// and sale values untouched; never infer executable item rules from prose.
import {findEquipment,WEAPONS} from './catalog.js';
import {itemDefense} from './armor-class.js';
import {itemEffect} from './equipment-effects.js';
import {defaultItemUses,equipmentName} from './inventory-rules.js';

const signed=n=>n>0?'+'+n:String(n);
const cap=s=>s[0].toUpperCase()+s.slice(1);
const ability=s=>s.toUpperCase();
const weightLabel=item=>Number.isFinite(item.weight)&&item.carried!==false?item.weight+' lb':null;
const resolve=item=>findEquipment(item.catalogId)||findEquipment(item.id)||null;

export function shopItemSummary(item){
  if(!item)return [];
  const entry=resolve(item)||item;
  const stats=[],extra=[];
  const known=!!resolve(item);
  const profile=known?itemDefense({...item,catalogId:entry.id,qty:1}):null;
  const rule=known?itemEffect({...item,catalogId:entry.id})?.rule:null;
  const weight=weightLabel(item);
  if(entry.category==='Armor'&&profile?.armor){
    const a=profile.armor,bonus=profile.bonus||0,base=a.ac+bonus;
    // A selectable base is a catalog estimate, not a promise of a specific armor.
    const variable=entry.magic&&/^Default base /i.test(entry.weightStatus||'')&&!item.armorId;
    if(variable){
      stats.push(bonus?signed(bonus)+' AC bonus':'Choose base armor');
      if(bonus)extra.push('Choose base armor');
    }else{
      stats.push(a.family==='Shield'?'AC +'+base:'AC '+base+(a.family==='Light'?' + Dex':a.family==='Medium'?(rule?.fullDex?' + Dex':' + Dex (max +2)'):''));
      stats.push(a.family==='Shield'?'Shield':a.family+' armor');
      if(a.strength&&!rule?.ignoreArmorSpeed)extra.push('Str '+a.strength+' (−10 ft if lower)');
      if(a.stealth&&!rule?.noStealthPenalty)extra.push('Stealth disadvantage');
    }
  }else if(entry.category==='Armor'&&entry.magic){
    if(profile?.bonus)stats.push(signed(profile.bonus)+' AC bonus');
    extra.push('Choose base armor');
  }else if(entry.category==='Weapon'){
    const base=entry.damage?entry:findEquipment(item.weaponId)||
      WEAPONS.find(w=>equipmentName(w.name)===equipmentName(entry.weightStatus?.match(/^Base (.+?) weight/i)?.[1]||''));
    if(entry.magic){
      const potency=/^magic-weapon-1-2-or-3-([123])$/.exec(entry.id)?.[1];
      if(potency)stats.push('+'+potency+' attack/damage');
      if(base?.name)stats.push(base.name+' base');
      else if(/^Default base /i.test(entry.weightStatus||''))stats.push('Choose base weapon');
      else extra.push(entry.typeDetails?.match(/^Weapon\s*\(([^)]+)\)/i)?.[1]||'Magic weapon');
    }else if(base?.damage){
      stats.push(base.damage+(base.type?' '+base.type:''));
      if(base.properties)extra.push(base.properties);
      if(base.mastery)extra.push('Mastery: '+base.mastery);
    }
  }else if(profile?.bonus){
    stats.push(signed(profile.bonus)+' AC'+(profile.condition==='Without armor or shield'?' (unarmored, no shield)':profile.condition==='Without shield'?' (no shield)':''));
  }
  if(rule){
    for(const [skill,n] of Object.entries(rule.skills||{}))stats.push(signed(n)+' '+skill);
    if(rule.checks)stats.push(signed(rule.checks)+' ability checks');
    if(rule.saves)stats.push(signed(rule.saves)+' saves');
    for(const [key,n] of Object.entries(rule.saveAbilities||{}))stats.push(signed(n)+' '+ability(key)+' saves');
    if(rule.initiative)stats.push(signed(rule.initiative)+' initiative');
    if(rule.initiativeAdv)stats.push('Initiative advantage');
    if(rule.proficiency)stats.push(signed(rule.proficiency)+' proficiency');
    for(const [key,value] of Object.entries(rule.floor||{}))stats.push(ability(key)+' at least '+value);
    for(const [key,[n,max]] of Object.entries(rule.increase||{}))stats.push(signed(n)+' '+ability(key)+' (max '+max+')');
    if(rule.spellAttack&&rule.spellDC===rule.spellAttack)stats.push(signed(rule.spellAttack)+' spell attack/DC');
    else {if(rule.spellAttack)stats.push(signed(rule.spellAttack)+' spell attack');if(rule.spellDC)stats.push(signed(rule.spellDC)+' spell DC');}
    if(rule.classes?.length)extra.push(rule.classes.join('/'));
    if(rule.speed)stats.push(signed(rule.speed)+' ft speed');
    if(rule.speedFloor)stats.push('Speed at least '+rule.speedFloor+' ft');
    for(const mode of ['swim','climb','fly'])if(rule[mode])stats.push(cap(mode)+' '+(rule[mode]==='walk'?'= walk speed':rule[mode]+' ft'));
    if(rule.skillAdv?.length)stats.push(rule.skillAdv.join('/')+' advantage');
    if(rule.saveAdv?.length)stats.push(rule.saveAdv.map(ability).join('/')+' save advantage');
  }
  // Known potion versions, not a generic first dice expression (which might
  // be damage or a save DC). The catalog's base item is the Common potion.
  const healing={
    'potion-of-healing':'2d4 + 2','magic-potion-of-greater-healing':'4d4 + 4',
    'magic-potion-of-superior-healing':'8d4 + 8','magic-potion-of-supreme-healing':'10d4 + 20'
  }[entry.id];
  if(healing)stats.push('Heal '+healing+' HP');
  if(entry.toolAbility)stats.push(cap(entry.toolAbility)+' tool check');
  const uses=defaultItemUses(entry);
  if(uses.maxUses&&uses.consumeOnEmpty)stats.push(uses.maxUses+' uses');
  if(weight)stats.push(weight+(/^Default base /i.test(entry.weightStatus||'')&&!item.armorId&&!item.weaponId?' (default)':''));
  if(entry.magic&&/^requires attunement/i.test(entry.attunement||''))extra.push('Attunement');
  if(entry.magic&&entry.rarity)extra.push(entry.id==='potion-of-healing'?'Common':entry.rarity);
  // For ordinary equipment with no specialized stats, one short literal
  // description can help a shopper distinguish otherwise similar supplies.
  if(stats.length<=Number(!!weight)&&entry.category!=='Armor'&&entry.category!=='Weapon'){
    const line=String(entry.details||item.description||'').trim().split(/\n|(?<=[.!?])\s/).map(text=>text.trim()).find(text=>text.length>=16&&!/^(?:Wondrous Item|Ring|Rod|Staff|Wand|Potion|Scroll)(?:\s*\(.+\))?$/i.test(text));
    if(line)stats.unshift(line.length<=86?line.replace(/\.$/,''):line.slice(0,82).replace(/\s+\S*$/,'')+'…');
  }
  return [stats.slice(0,5).join(' · '),extra.join(' · ')].filter(Boolean);
}
