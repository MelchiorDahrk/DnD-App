// Declarative passive magic item effects. Catalog IDs, not arbitrary description
// text, determine executable rules; a renamed catalog item still works.
// Situational, charge-based, cursed and permanent changes require adjudication.
import {MAGIC_ITEMS} from './magic-item-data.js';
import {LEGACY_MAGIC_ITEMS} from './legacy-magic-item-data.js';
import {equipmentName} from './inventory-rules.js';

const RULES={
  'ioun-stone-agility':{increase:{dex:[2,20]}},
  'ioun-stone-awareness':{initiativeAdv:true,skillAdv:['Perception']},
  'ioun-stone-fortitude':{increase:{con:[2,20]}},
  'ioun-stone-insight':{increase:{wis:[2,20]}},
  'ioun-stone-intellect':{increase:{int:[2,20]}},
  'ioun-stone-leadership':{increase:{cha:[2,20]}},
  'ioun-stone-mastery':{proficiency:1},
  'ioun-stone-protection':{ac:1},
  'ioun-stone-strength':{increase:{str:[2,20]}},
  'bracers-of-archery':{weaponTraining:['longbow','shortbow'],weaponDamage:{longbow:2,shortbow:2}},
  '2014-eldritch-claw-tattoo':{carried:true,weaponAttack:{unarmed:1},weaponDamage:{unarmed:1}},
  '2014-insignia-of-claws':{weaponAttack:{unarmed:1},weaponDamage:{unarmed:1}},
  '2014-staff-of-defense':{ac:1},
  '2014-badge-of-the-watch':{ac:2,acCondition:'Without shield'},
  '2014-ruidium-shield':{carried:true,swim:'walk'},
  '2014-ring-of-red-fury':{swim:'walk'},
  '2014-piwafwi-of-fire-resistance':{skillAdv:['Stealth']},
  'cloak-of-arachnida':{climb:'walk'},
  'eyes-of-the-eagle':{conditionalSkills:{Perception:['Check relies on sight',0,true]}},
  'eyes-of-minute-seeing':{conditionalSkills:{Investigation:['Examining something within 1 foot',0,true]}},
  'robe-of-eyes':{conditionalSkills:{Perception:['Check relies on sight',0,true]}},
  '2014-knaves-eye-patch':{conditionalSkills:{Perception:['Check relies on sight',0,true]}},
  '2014-watchful-helm':{ac:1,conditionalSkills:{Perception:['Check relies on sight',0,true]}},
  '2014-ring-of-truth-telling':{conditionalSkills:{Insight:['Checking whether someone is lying',0,true]}},
  '2014-goggles-of-object-reading':{conditionalSkills:{Arcana:['Learning about a visible creature or object',0,true]}},
  'defias-leather':{conditionalSkills:{Stealth:['Hiding behind stone',0,true]}},
  'spellguard-shield':{conditionalSave:['Saving against a spell or magical effect',0,true]},
  'ring-of-spell-turning':{conditionalSave:['Saving against a spell',0,true]},
  'mantle-of-spell-resistance':{conditionalSave:['Saving against a spell',0,true]},
  'scarab-of-protection':{conditionalSave:['Saving against a spell',0,true]},
  'necklace-of-adaptation':{conditionalSave:['Avoiding or ending Poisoned',0,true]},
  'periapt-of-health':{conditionalSave:['Avoiding or ending Poisoned',0,true]},
  '2014-orb-of-skoraeus':{conditionalSave:['Maintaining concentration',2,false,'con']},
  'gloves-of-thievery':{skills:{'Sleight of Hand':5}},
  'eyes-of-deceit':{skills:{Deception:5}},
  'stone-of-good-luck-luckstone':{carried:true,checks:1,saves:1},
  'harkon-s-bite':{checks:1,saves:1},
  'ring-of-protection':{saves:1},
  'cloak-of-protection':{saves:1},
  'robe-of-stars':{saves:1},
  'luck-blade':{carried:true,saves:1},
  'staff-of-power':{saves:2,spellAttack:2},
  'staff-of-the-magi':{spellAttack:2,conditionalSave:['Saving against a spell',0,true]},
  'staff-of-the-woodlands':{spellAttack:2},
  'robe-of-the-archmagi':{spellAttack:2,spellDC:2,conditionalSave:['Saving against a spell or magical effect',0,true]},
  'talisman-of-pure-good':{spellAttack:2},
  'talisman-of-ultimate-evil':{spellAttack:2},
  'amulet-of-health':{floor:{con:19}},
  'gauntlets-of-ogre-power':{floor:{str:19}},
  'headband-of-intellect':{floor:{int:19}},
  'belt-of-dwarvenkind':{increase:{con:[2,20]},conditionalSkills:{Persuasion:['Interacting with dwarves or duergar',0,true]},conditionalSave:['Avoiding or ending Poisoned',0,true]},
  'belt-of-giant-strength-hill':{floor:{str:21}},
  'belt-of-giant-strength-frost':{floor:{str:23}},
  'belt-of-giant-strength-stone':{floor:{str:23}},
  'belt-of-giant-strength-fire':{floor:{str:25}},
  'belt-of-giant-strength-cloud':{floor:{str:27}},
  'belt-of-giant-strength-storm':{floor:{str:29}},
  '2014-gloves-of-soul-catching':{floor:{con:20}},
  '2014-orb-of-the-veil':{carried:true,increase:{wis:[2,30]}},
  '2014-shard-of-xeluan':{carried:true,increase:{str:[4,22]},heldSpellAttack:1},
  '2014-chronolometer':{saveAbilities:{int:1}},
  '2014-dimensional-loop':{saveAbilities:{str:1}},
  '2014-far-gear':{carried:true,saveAbilities:{cha:1},skillAdv:['Intimidation']},
  '2014-rotor-of-return':{saveAbilities:{con:1}},
  '2014-timepiece-of-travel':{saveAbilities:{dex:1}},
  '2014-wheel-of-stars':{saveAbilities:{wis:1}},
  '2014-scorpion-armor':{initiative:5,initiativeRequiresConscious:true,noStealthPenalty:true},
  '2014-shield-of-the-silver-dragon':{initiative:2,initiativeRequiresConscious:true,ac:2},
  'sentinel-shield':{initiativeAdv:true,skillAdv:['Perception']},
  'rod-of-alertness':{initiativeAdv:true,skillAdv:['Perception']},
  'helm-of-awareness':{initiativeAdv:true},
  'weapon-of-warning':{carried:true,initiativeAdv:true},
  'boots-of-elvenkind':{skillAdv:['Stealth']},
  'cloak-of-elvenkind':{skillAdv:['Stealth']},
  'cloak-of-the-bat':{skillAdv:['Stealth']},
  '2014-kagonesti-forest-shroud':{skillAdv:['Stealth']},
  '2014-shadowfell-brand-tattoo':{carried:true,skillAdv:['Stealth']},
  '2014-zephyr-armor':{skillAdv:['Acrobatics'],saveAdv:['dex']},
  '2014-helm-of-perfect-potential':{skillAdv:['Deception','Insight']},
  '2014-mindguard-crown':{saveAdv:['int','wis','cha']},
  '2014-mind-carapace-armor':{saveAdv:['int','wis','cha']},
  '2014-amethyst-lodestone':{carried:true,saveAdv:['str']},
  '2014-stonespeaker-crystal':{carried:true,skillAdv:['Investigation']},
  '2014-peregrine-mask':{initiativeAdv:true,fly:60},
  'boots-of-striding-and-springing':{speedFloor:30,ignoreArmorSpeed:true},
  '2014-bracers-of-celerity':{speed:10},
  '2014-wayfarers-boots':{speed:10,skillAdv:['Survival']},
  'ring-of-swimming':{swim:40},
  'cloak-of-the-manta-ray':{swim:60},
  'gloves-of-swimming-and-climbing':{swim:'walk',climb:'walk',conditionalSkills:{Athletics:['Climbing or swimming',5,false]}},
  'slippers-of-spider-climbing':{climb:'walk'},
  '2014-helm-of-underwater-action':{swim:30},
  'mithral-armor':{noStealthPenalty:true,ignoreArmorSpeed:true},
  '2014-molten-bronze-skin':{noStealthPenalty:true},
  '2014-serpent-scale-armor':{noStealthPenalty:true,fullDex:true},
  'efreeti-chain':{ac:3},
  'repulsion-shield':{ac:1},
  'shield-of-the-cavalier':{ac:2},
  'salubrious-armor':{ac:1},
  'tramontane-armor':{ac:1},
  'wand-of-orcus':{ac:3},
  '2014-powered-armor':{floor:{str:18},deathAdv:true,ac:1},
  '2014-leather-golem-armor':{ac:1},
  '2014-obsidian-flint-dragon-plate':{ac:2},
  '2014-skyblinder-staff':{spellAttack:1},
  '2014-staff-of-the-ivory-claw':{spellAttack:1},
  '2014-voyager-staff':{spellAttack:1},
  '2014-radiance':{spellAttack:1},
  '2014-revelers-concertina':{spellDC:2,classes:['Bard']},
  '2014-jesters-mask':{spellAttack:3,spellDC:3,spellAbility:'cha'},
  'wand-of-the-war-mage-1-2-or-3-1':{spellAttack:1},
  'wand-of-the-war-mage-1-2-or-3-2':{spellAttack:2},
  'wand-of-the-war-mage-1-2-or-3-3':{spellAttack:3},
  'rod-of-the-pact-keeper':{potency:true,classes:['Warlock']},
  '2014-moon-sickle':{potency:true,classes:['Druid','Ranger']},
  '2014-all-purpose-tool':{potency:true,classes:['Artificer']},
  '2014-arcane-grimoire':{potency:true,classes:['Wizard']},
  '2014-bloodwell-vial':{potency:true,classes:['Sorcerer']},
  '2014-amulet-of-the-devout':{potency:true},
  '2014-rhythm-makers-drum':{potency:true,classes:['Bard']},
  '2014-fate-dealers-deck':{potency:true},
};
const catalog=[...MAGIC_ITEMS,...LEGACY_MAGIC_ITEMS];
const byID=new Map(catalog.map(entry=>[entry.id,entry]));
const byName=new Map(catalog.map(entry=>[equipmentName(entry.name),entry]));
const variants=new Map();
const belt=byID.get('magic-belt-of-giant-strength');
for(const giant of ['hill','frost','stone','fire','cloud','storm']){
  const entry={...belt,id:belt.id+'-'+giant,parentId:belt.id,name:belt.name+' ('+giant+')'};
  variants.set(entry.id,entry);byName.set(equipmentName(entry.name),entry);
}
const ioun=byID.get('magic-ioun-stone');
for(const type of ['agility','awareness','fortitude','insight','intellect','leadership','mastery','protection','strength']){
  const entry={...ioun,id:ioun.id+'-'+type,parentId:ioun.id,name:ioun.name+' ('+type[0].toUpperCase()+type.slice(1)+')'};
  variants.set(entry.id,entry);byName.set(equipmentName(entry.name),entry);
}
for(const entry of catalog){
  if(!RULES[entry.id.replace(/^magic-/,'')]?.potency)continue;
  for(const rarity of entry.rarities||[]){
    const choice={...entry,id:entry.id+'-'+rarity.toLowerCase().replaceAll(' ','-'),parentId:entry.id,name:entry.name+' ('+rarity+')',rarity};
    variants.set(choice.id,choice);byName.set(equipmentName(choice.name),choice);
  }
}
export const itemCatalogEntry=item=>byID.get(item.catalogId)||variants.get(item.catalogId)||byName.get(equipmentName(item.name));
export function itemEffect(item){
  const entry=itemCatalogEntry(item),id=entry?.id?.replace(/^magic-/,'');
  const parent=entry?.parentId?.replace(/^magic-/,'');
  let rule=RULES[id]||RULES[parent];
  if(!rule)return null;
  const key=entry.parentId==='magic-ioun-stone'?entry.id:entry.parentId||entry.variantOf||entry.id;
  if(rule.potency){
    const rarity=entry.rarity,table=entry.tables?.find(t=>t[0].includes('Rarity')&&t[0].includes('Bonus'));
    const row=table?.find(r=>r[0]===rarity);
    const bonus=Number(row?.[1]||(/^(?:Uncommon|Rare|Very Rare)$/.test(rarity)?{Uncommon:1,Rare:2,'Very Rare':3}[rarity]:0));
    // An unselected multi-rarity catalog entry has no known potency.
    rule={...rule,spellAttack:bonus,spellDC:bonus};
  }
  const requiresAttunement=/^requires attunement/i.test(entry?.attunement||'')||item.requiresAttunement===true;
  return {item,entry,key,rule,requiresAttunement};
}
export function activeEquipmentEffects(character){
  const active=new Map();
  for(const item of character.items||[]){
    if(!(item.qty>0))continue;
    const effect=itemEffect(item);
    if(!effect||(!item.equipped&&!effect.rule.carried)||effect.requiresAttunement&&!item.attuned)continue;
    // Same magic item does not stack; prefer the strongest resolved variant.
    const old=active.get(effect.key);
    const potency=x=>(x.rule.spellAttack||0)+(x.rule.spellDC||0)+Object.values(x.rule.floor||{}).reduce((a,b)=>a+b,0);
    if(!old||potency(effect)>potency(old))active.set(effect.key,effect);
  }
  return [...active.values()];
}
export function equipmentAbilityScore(character,ability){
  const base=character.stats[ability];let value=base,floor=0;
  for(const {rule} of activeEquipmentEffects(character)){
    const increase=rule.increase?.[ability];
    if(increase)value=Math.max(value,Math.min(value+increase[0],increase[1]));
    floor=Math.max(floor,rule.floor?.[ability]||0);
  }
  return Math.max(value,floor);
}
export function equipmentBonus(character,kind,key,context={}){
  return activeEquipmentEffects(character).reduce((total,{item,rule})=>{
    if(kind==='skill')return total+(rule.skills?.[key]||0);
    if(kind==='save')return total+(rule.saves||0)+(rule.saveAbilities?.[key]||0);
    if(kind==='initiative'&&rule.initiativeRequiresConscious&&character.conditions?.some(c=>['Incapacitated','Paralyzed','Petrified','Stunned','Unconscious'].includes(c)))return total;
    if(kind==='spellAttack'||kind==='spellDC'){
      if(rule.classes&&!rule.classes.includes(context.className)||rule.spellAbility&&rule.spellAbility!==context.ability)return total;
      return total+(rule[kind]||0)+(kind==='spellAttack'&&item.equipped?rule.heldSpellAttack||0:0);
    }
    return total+(typeof rule[kind]==='number'?rule[kind]:0);
  },0);
}
export function equipmentWeaponTraining(c,id){return activeEquipmentEffects(c).some(({rule})=>rule.weaponTraining?.includes(id));}
export function equipmentWeaponBonus(c,attack,kind){
  const id=attack.weaponId||(/^unarmed strike$/i.test(attack.name)?'unarmed':'');
  return activeEquipmentEffects(c).reduce((n,{rule})=>n+(rule[kind]?.[id]||0),0);
}
export function equipmentAdvantage(c,kind,key){
  return activeEquipmentEffects(c).some(({rule})=>kind==='skill'?rule.skillAdv?.includes(key):kind==='save'?rule.saveAdv?.includes(key):kind==='initiative'?rule.initiativeAdv:kind==='death'?rule.deathAdv:false);
}
export function equipmentCheckOptions(c,kind,key){
  return activeEquipmentEffects(c).flatMap(({item,rule,key:id})=>{
    const effect=kind==='save'?rule.conditionalSave:kind==='skill'?rule.conditionalSkills?.[key]:null;
    if(!effect||effect[3]&&effect[3]!==key)return [];
    return [{id,label:item.name+': '+effect[0],bonus:effect[1],advantage:effect[2]}];
  });
}
export function equipmentSkillSources(c,skill){
  return activeEquipmentEffects(c).flatMap(({item,rule})=>{
    const bonus=(rule.checks||0)+(rule.skills?.[skill]||0);
    return bonus?[item.name+': '+(bonus>0?'+':'')+bonus]:rule.skillAdv?.includes(skill)?[item.name+': Advantage']:[];
  });
}
export function equipmentMovement(c,armorPenalty=0){
  const rules=activeEquipmentEffects(c).map(x=>x.rule),speed=Math.max(c.speed,...rules.map(r=>r.speedFloor||0))+rules.reduce((a,r)=>a+(r.speed||0),0);
  const walking=Math.max(0,speed-(rules.some(r=>r.ignoreArmorSpeed)?0:armorPenalty)-5*c.exhaustion);
  const mode=k=>Math.max(0,...rules.map(r=>r[k]==='walk'?walking:r[k]===undefined?0:Math.max(0,r[k]-5*c.exhaustion)));
  return {walking,swim:mode('swim'),climb:mode('climb'),fly:mode('fly')};
}
