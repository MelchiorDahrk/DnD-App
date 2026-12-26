import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCharacter,skillBonus,abilityCheckBonus,saveBonus,attackBonus,initiative,passivePerception,effectiveAbilityScore,characterProficiency,walkingSpeed,deathSaveBonus} from '../model.js';
import {findEquipment,itemFromEquipment,WEAPONS,attackFromWeapon} from '../catalog.js';
import {armorCheckMode,armorClass,setItemEquipped} from '../armor-class.js';
import {spellCastingStats} from '../level-up.js';
import {damageFormula} from '../attack-rules.js';
import {equipmentMovement,itemEffect,equipmentCheckOptions} from '../equipment-effects.js';
import {renderSkills} from '../training-ui.js';
const add=(c,id,options={})=>{const entry=findEquipment(id);assert.ok(entry,id);const item={...itemFromEquipment(entry),...options};c.items.push(item);return item};
test('Gloves of Thievery immediately change the sheet and roll, without editing base stats',()=>{
  const c=makeCharacter({skills:['Sleight of Hand']});
  const gloves=add(c,'magic-gloves-of-thievery');
  assert.equal(skillBonus(c,'Sleight of Hand'),4);
  setItemEquipped(c,gloves,true);
  assert.equal(skillBonus(c,'Sleight of Hand'),9);assert.equal(skillBonus(c,'Stealth'),2);
  assert.match(renderSkills(c),/Gloves of Thievery: \+5/);
  gloves.name='Renamed Gloves';gloves.qty=2;add(c,'magic-gloves-of-thievery',{equipped:true});
  assert.equal(skillBonus(c,'Sleight of Hand'),9);
  c.expertise=['Sleight of Hand'];c.exhaustion=1;
  assert.equal(skillBonus(c,'Sleight of Hand'),9);
  c.items[1].qty=0;setItemEquipped(c,gloves,false);assert.equal(skillBonus(c,'Sleight of Hand'),4);
  assert.equal(c.stats.dex,14);
});
test('Name-only old inventory works, and unrelated free-form text is never executed',()=>{
  const c=makeCharacter();c.items=[{name:'Gloves of Thievery',equipped:true,qty:1},{name:'Custom Gloves',equipped:true,qty:1,description:'+99 to Sleight of Hand'}];
  assert.equal(skillBonus(c,'Sleight of Hand'),7);
});
test('Attunement, held and carried effects stack once per distinct item; checks do not leak into attacks or saves',()=>{
  const c=makeCharacter({saves:['dex']});
  const ring=add(c,'magic-ring-of-protection',{equipped:true});
  const cloak=add(c,'magic-cloak-of-protection',{equipped:true,attuned:true});
  const luck=add(c,'magic-stone-of-good-luck-luckstone',{attuned:true});
  assert.equal(saveBonus(c,'dex'),6);assert.equal(abilityCheckBonus(c,'dex'),3);assert.equal(deathSaveBonus(c),2);
  assert.equal(attackBonus(c,{name:'Test',ability:'dex',bonus:0,proficient:false}),2);
  assert.equal(initiative(c),3);assert.equal(passivePerception(c),12);
  ring.attuned=true;assert.equal(saveBonus(c,'dex'),7);assert.equal(armorClass(c),14);
  luck.qty=0;cloak.equipped=false;assert.equal(saveBonus(c,'dex'),5);
});
test('Ability score floors and distinct Ioun Stones affect live stats, proficiency, armor and spellcasting',()=>{
  const c=makeCharacter({class:'Wizard',level:5,stats:{str:10,dex:14,con:12,int:14,wis:12,cha:10}});
  const head=add(c,'magic-headband-of-intellect',{attuned:true,equipped:true});
  add(c,'magic-ioun-stone-agility',{attuned:true,equipped:true});
  add(c,'magic-ioun-stone-mastery',{attuned:true,equipped:true});
  add(c,'magic-ioun-stone-protection',{attuned:true,equipped:true});
  assert.equal(effectiveAbilityScore(c,'int'),19);assert.equal(effectiveAbilityScore(c,'dex'),16);
  assert.equal(characterProficiency(c),4);assert.equal(armorClass(c),14);
  assert.deepEqual(spellCastingStats(c),{ability:'int',attack:8,dc:16});
  head.equipped=false;assert.equal(effectiveAbilityScore(c,'int'),14);
  assert.equal(c.stats.int,14);
  add(c,'magic-belt-of-giant-strength-fire',{equipped:true,attuned:true});assert.equal(effectiveAbilityScore(c,'str'),25);
});
test('Spellcasting focus variants are class-specific, and carried check bonuses do not boost spell attacks',()=>{
  const c=makeCharacter({class:'Warlock',level:5});
  const rod=add(c,'magic-rod-of-the-pact-keeper-rare',{equipped:true,attuned:true});
  add(c,'magic-stone-of-good-luck-luckstone',{attuned:true});
  assert.equal(spellCastingStats(c,'Warlock').attack,5);assert.equal(spellCastingStats(c,'Warlock').dc,13);
  assert.equal(spellCastingStats(c,'Wizard').attack,3);rod.attuned=false;assert.equal(spellCastingStats(c,'Warlock').attack,3);
});
test('Unconditional advantage and movement are live, and conditional bonuses are not treated as generic',()=>{
  const c=makeCharacter({speed:25});
  add(c,'magic-boots-of-elvenkind',{equipped:true});assert.equal(armorCheckMode(c,'dex',false,false,'Stealth'),'advantage');
  add(c,'magic-sentinel-shield',{equipped:true});assert.equal(armorCheckMode(c,'dex',false,false,'','initiative'),'advantage');
  assert.equal(passivePerception(c),16);
  add(c,'magic-boots-of-striding-and-springing',{equipped:true,attuned:true});
  add(c,'magic-gloves-of-swimming-and-climbing',{equipped:true,attuned:true});
  assert.equal(walkingSpeed(c,10),30);assert.equal(equipmentMovement(c).climb,30);
  assert.equal(skillBonus(c,'Athletics'),0,'climbing and swimming-only bonus is not a generic Athletics bonus');
  assert.equal(equipmentCheckOptions(c,'skill','Athletics')[0].bonus,5);
});
test('Bracers of Archery add damage and proficiency, not attack accuracy without proficiency',()=>{
  const c=makeCharacter({class:'Wizard',stats:{str:10,dex:14,con:12,int:14,wis:12,cha:10},training:{armor:[],weapons:[],tools:[],languages:[]}});
  const attack=attackFromWeapon(WEAPONS.find(w=>w.id==='longbow'),c);
  const bracers=add(c,'magic-bracers-of-archery',{equipped:true,attuned:true});
  assert.equal(attackBonus(c,attack),4);assert.equal(damageFormula(c,attack),'1d8+4');
  bracers.equipped=false;assert.equal(attackBonus(c,attack),2);assert.equal(damageFormula(c,attack),'1d8+2');
});
