import {equipmentWeaponBonus} from './equipment-effects.js';
// Attack helpers for the 2024 rules. Summaries and sources: docs/attacks.md.
import {attackBonus,mod,abilityModifier,effectiveAbilityScore,characterProficiency,proficiency,randomDie,rollDice,signed} from './model.js';
import {WEAPONS,WEAPON_MASTERY_RULES,hasWeaponMastery} from './catalog.js';
import {armorTrainingEffects} from './armor-class.js';
import {characterClasses,characterClassLevel} from './character-classes.js';

export function attacksPerAction(character,{pactWeapon=false}={}){
  const fighter=characterClassLevel(character,'Fighter');
  if(fighter>=20)return 4;
  if(fighter>=11)return 3;
  const invocations=character.features.map(feature=>feature.name);
  const warlock=characterClassLevel(character,'Warlock');
  if(pactWeapon&&warlock>=12&&invocations.includes('Devouring Blade'))return 3;
  if(pactWeapon&&warlock>=5&&invocations.includes('Thirsting Blade'))return 2;
  const extra=characterClasses(character).some(row=>
    row.level>=5&&(['Barbarian','Fighter','Monk','Paladin','Ranger'].includes(row.class)||
      ['Armorer','Battle Smith'].includes(row.subclass)&&row.class==='Artificer')||
    row.level>=6&&(['College of Valor','College of Swords'].includes(row.subclass)&&row.class==='Bard'||
      row.class==='Wizard'&&['Bladesinger','Bladesinging'].includes(row.subclass)));
  return extra?2:1;
}

export const MASTERIES=Object.keys(WEAPON_MASTERY_RULES);
export function attackWeapon(a) {
  if(a.weaponId!==undefined)return WEAPONS.find(w=>w.id===a.weaponId)||null;
  // Word boundaries prevent a custom "shadowblade" from becoming a longsword.
  const name=a.name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  return [...WEAPONS].sort((a,b)=>b.name.length-a.name.length).find(w=>` ${name} `.includes(` ${w.name.toLowerCase()} `))||null;
}
export function attackMastery(c,a) {
  if(a.mastery!==undefined)return a.mastery;
  const weapon=attackWeapon(a);
  return weapon&&hasWeaponMastery(c,weapon)?weapon.mastery:'';
}
export const hasWeaponProperty=(a,property)=>attackWeapon(a)?.properties.includes(property)||false;
export const toppleDC=(c,a)=>8+abilityModifier(c,a.ability)+characterProficiency(c);
export function resolveRollMode(advantage,disadvantage) {
  return advantage===disadvantage?'normal':advantage?'advantage':'disadvantage';
}
// Catalog references are authoritative. Older sheets can record the exact feat
// name without a reference; never infer a grant from class, level, or prose.
function hasAttackFeat(c,name) {
  const id='general-feats-feat-'+name.toLowerCase().replaceAll(' ','-');
  return c.features.some(f=>f.catalogId?f.catalogId===id:
    !/dnd5e\.wikidot\.com|2014/i.test(f.wiki||'')&&
    f.name.trim().replace(/\s*\((?:2024|general feat|feat|2024 feat)\)$/i,'').toLowerCase()===name.toLowerCase());
}
export function attackModeSummary(context) {
  if(context.advantages.length&&context.disadvantages.length)return 'Normal: Advantage and disadvantage cancel';
  if(context.advantages.length)return 'Advantage: '+context.advantages.join(', ');
  if(context.disadvantages.length)return 'Disadvantage: '+context.disadvantages.join(', ');
  return context.sources.some(s=>!s.enabled)?'Normal: automatic sources disabled':'';
}
export function attackContext(c,a,options={}) {
  const weapon=attackWeapon(a),ranged=options.kind==='ranged'||(!options.kind&&weapon?.family.endsWith('ranged'));
  const sources=[],ignoredSources=[],warnings=[],featureConfirmations=[];
  const disabled=new Set(options.disabledSources||[]);
  const add=(id,label,mode)=>sources.push({id,label,mode,enabled:!disabled.has(id)});
  const ignore=(id,label,feature)=>ignoredSources.push({id,label,feature});
  const sharpshooter=hasAttackFeat(c,'Sharpshooter');
  const rangedWeapon=weapon?.family.endsWith('ranged');
  const crossbowExpert=hasAttackFeat(c,'Crossbow Expert')&&['hand-crossbow','heavy-crossbow','light-crossbow'].includes(weapon?.id);
  // Custom attacks have no saved spell/weapon classification. Ask only when a
  // recorded feat needs it; possession alone never makes a custom attack a spell.
  const canConfirmSpell=ranged&&!weapon&&hasAttackFeat(c,'Spell Sniper');
  if(canConfirmSpell)featureConfirmations.push({id:'spellAttack',label:'Spell Sniper: this attack is with a spell'});
  const spellSniper=canConfirmSpell&&options.spellAttack;
  const closeRangeFeature=ranged&&(sharpshooter&&rangedWeapon?'Sharpshooter':crossbowExpert?'Crossbow Expert':spellSniper?'Spell Sniper':'');
  if(['advantage','disadvantage'].includes(a.rollMode))add('saved-mode','Saved attack mode',a.rollMode);
  if(armorTrainingEffects(c).disadvantage&&['str','dex'].includes(a.ability))add('armor-training','Worn armor without training','disadvantage');
  if(weapon?.properties.includes('Heavy')&&effectiveAbilityScore(c,rangedWeapon?'dex':'str')<13)add('heavy','Heavy: ability score below 13','disadvantage');
  for(const condition of ['Blinded','Poisoned','Prone','Restrained'])if(c.conditions.includes(condition))add('condition-'+condition.toLowerCase(),condition,'disadvantage');
  if(c.conditions.includes('Frightened')&&options.fearVisible)add('condition-frightened','Frightened: source in line of sight','disadvantage');
  if(ranged&&options.closeEnemy){
    if(closeRangeFeature)ignore('nearby-enemy','Enemy within 5 ft.',closeRangeFeature);
    else add('nearby-enemy','Enemy within 5 ft.','disadvantage');
  }
  const range=a.range.match(/(\d+)\s*\/\s*(\d+)/)||weapon?.properties.match(/(\d+)\s*\/\s*(\d+)/);
  const singleRange=a.range.match(/^\s*(\d+)\s*ft/i)?.[1];
  const reach=Number(singleRange||(weapon?.properties.includes('Reach')?10:5));
  let blocked='';
  if(options.distance!==''&&options.distance!==undefined){
    const distance=Number(options.distance);
    if(!Number.isFinite(distance)||distance<0)throw new Error('Enter a nonnegative distance.');
    if(ranged&&range){
      if(distance>Number(range[2]))blocked='Target is beyond the weapon’s long range.';
      else if(distance>Number(range[1])){
        if(sharpshooter&&rangedWeapon)ignore('long-range','Long range','Sharpshooter');
        else add('long-range','Long range','disadvantage');
      }
    }else if(ranged&&singleRange&&distance>Number(singleRange))blocked='Target is beyond this attack’s range.';
    else if(!ranged&&distance>reach)blocked='Target is beyond this attack’s reach.';
  }
  if(options.cover==='total')blocked='Total cover prevents targeting directly.';
  const unable=c.conditions.find(v=>['Incapacitated','Paralyzed','Petrified','Stunned','Unconscious'].includes(v));
  if(unable)blocked=`${unable}: you cannot make attacks.`;
  if(weapon?.properties.includes('Ammunition'))warnings.push(crossbowExpert?'Expend one piece of ammunition per attack. Crossbow Expert allows loading without a free hand. Inventory quantities may be bundles.':'Check ammunition and a free loading hand; expend one piece per attack. Inventory quantities may be bundles.');
  if(weapon?.properties.includes('Loading')&&!crossbowExpert)warnings.push('Loading: one shot per action, Bonus Action, or Reaction, even with Extra Attack.');
  if(weapon?.properties.includes('Two-Handed')||options.twoHanded)warnings.push('Check both hands are free; a wielded shield can conflict. Lance: mounted exception applies.');
  if(weapon?.properties.includes('Finesse'))warnings.push('Finesse uses the same ability for accuracy and damage; check your saved damage modifier.');
  if(c.conditions.includes('Frightened'))warnings.push('Frightened attack disadvantage applies only while the source of fear is in line of sight.');
  const advantages=sources.filter(s=>s.enabled&&s.mode==='advantage').map(s=>s.label);
  const disadvantages=sources.filter(s=>s.enabled&&s.mode==='disadvantage').map(s=>s.label);
  if(options.advantage)advantages.push('Situational advantage');
  if(options.disadvantage)disadvantages.push('Situational disadvantage');
  return {weapon,ranged,sources,ignoredSources,featureConfirmations,closeEnemyRelevant:ranged&&!closeRangeFeature,advantages,disadvantages,warnings,blocked,mode:resolveRollMode(advantages.length>0,disadvantages.length>0),bonus:attackBonus(c,a),coverBonus:options.cover==='half'?2:options.cover==='three-quarters'?5:0};
}
export function attackOutcome(result,ac,coverBonus=0) {
  if(result.natural===1)return 'miss';
  if(result.natural===20)return 'critical';
  return ac===''||ac===undefined?null:result.total>=Number(ac)+coverBonus?'hit':'miss';
}
export function damageFormula(c,a,{twoHanded=false,omitAbility=false,keepAbility=false}={}) {
  let expression=a.damage.toLowerCase().replace(/\s/g,'');
  const versatile=attackWeapon(a)?.properties.match(/Versatile \((\d+d\d+)\)/)?.[1];
  if(twoHanded&&versatile)expression=expression.replace(/^\d*d\d+/,versatile);
  // Stored damage formula uses base scores; only add equipment deltas at roll time.
  const delta=abilityModifier(c,a.ability)-mod(c.stats[a.ability])+equipmentWeaponBonus(c,a,'weaponDamage');
  if(delta&&(a.weaponId||/^unarmed strike$/i.test(a.name))){
    if(/^\d+$/.test(expression))expression=String(Math.max(0,Number(expression)+delta));
    else {const m=expression.match(/^(\d*d\d+)([+-]\d+)?$/);if(m){const value=Number(m[2]||0)+delta;expression=m[1]+(value?signed(value):'');}}
  }
  if(omitAbility&&!keepAbility){
    const remove=Math.max(0,abilityModifier(c,a.ability));
    if(/^\d+$/.test(expression))return String(Math.max(0,Number(expression)-remove));
    const match=expression.match(/^(\d*d\d+)([+-]\d+)?$/);
    if(match){const bonus=Number(match[2]||0)-remove;expression=match[1]+(bonus?signed(bonus):'');}
  }
  return expression;
}
export function attackDamageParts(attack,baseFormula=attack.damage) {
  return [{formula:baseFormula,type:attack.type},...(attack.extraDamage||[])];
}
export function rollAttackDamage(expression,critical=false,roller=randomDie) {
  const result=rollDice(expression,'normal',roller);
  if(critical&&result.rolls.length){
    const match=result.expression.match(/^(\d*)d(\d+)/),count=Number(match[1]||1),sides=Number(match[2]);
    const extra=Array.from({length:count},()=>roller(sides));
    result.rolls.push(...extra);result.total+=extra.reduce((sum,n)=>sum+n,0);
    result.expression=`${count*2}d${sides}${result.bonus?signed(result.bonus):''}`;
  }
  result.total=Math.max(0,result.total);result.natural=null;
  return result;
}
export function rollDamageParts(parts,critical=false,roller=randomDie) {
  const results=parts.map(part=>rollAttackDamage(part.formula,critical&&part.critical!==false,roller));
  if(results.length===1)return results[0];
  return {
    expression:results.map(r=>r.expression).join(' + '), mode:'normal', natural:null,
    rolls:results.flatMap(r=>r.rolls), total:results.reduce((sum,r)=>sum+r.total,0),
    bonus:results.reduce((sum,r)=>sum+r.bonus,0),
    components:results.map(({expression,rolls,total,bonus},i)=>({expression,count:rolls.length,total,bonus,type:parts[i].type}))
  };
}
export function rerollAttackDie(result,index,roller=randomDie) {
  if(!Number.isInteger(index)||index<0||index>=result.rolls.length)throw new Error('Choose one attack die to reroll.');
  const rolls=[...result.rolls];rolls[index]=roller(20);
  const natural=result.mode==='advantage'?Math.max(...rolls):result.mode==='disadvantage'?Math.min(...rolls):rolls[0];
  return {...result,rolls,natural,total:natural+result.bonus};
}
export function attackDamageFeatures(c,a) {
  return c.features.filter(f=>f.rollFormula&&(/superiority dice|colossus slayer|radiant strikes/i.test(f.name)||(/sneak attack/i.test(f.name)&&(hasWeaponProperty(a,'Finesse')||attackWeapon(a)?.family.endsWith('ranged')))));
}
