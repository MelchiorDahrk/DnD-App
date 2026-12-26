import {equipmentAbilityScore,equipmentBonus,equipmentMovement,equipmentAdvantage,equipmentWeaponBonus} from './equipment-effects.js';
import {validPortrait} from './portrait.js';
import {validSheetLayout} from './sheet-layout.js';
import {ACTION_TYPES} from './sheet-actions.js';
import {itemUses,removeEmptyItems} from './inventory-rules.js';
import {JEWEL_MAX_CHARGES} from './jewel-of-three-prayers.js';
import {wikiURL} from './reference-links.js';
import {attackIsProficient,validTraining} from './training-rules.js';
import {syncSpellSlots,validSlotSettings} from './spell-slots.js';
import {CLASSES,advanceClass,classHitDie,hitDicePools,setHitDicePools,validHitDicePools,characterSubclass} from './character-classes.js';
export {RULES_URL,wikiURL,subclassURL,referenceURL,safeURL} from './reference-links.js';

export const SAVE_VERSION = 2;
export const STORAGE_KEY = `questlog.v${SAVE_VERSION}`;
export const ABILITIES = {str:'Strength', dex:'Dexterity', con:'Constitution', int:'Intelligence', wis:'Wisdom', cha:'Charisma'};
export const SKILLS = {Acrobatics:'dex','Animal Handling':'wis',Arcana:'int',Athletics:'str',Deception:'cha',History:'int',Insight:'wis',Intimidation:'cha',Investigation:'int',Medicine:'wis',Nature:'int',Perception:'wis',Performance:'cha',Persuasion:'cha',Religion:'int','Sleight of Hand':'dex',Stealth:'dex',Survival:'wis'};
export const COINS = {copper:'cp',silver:'sp',electrum:'ep',gold:'gp',platinum:'pp'};
// A leading sign adjusts the current balance; an unsigned expression sets a total.
export function calculateMoney(balance,expression) {
  const input=String(expression).trim().replace(/−/g,'-');
  if(input.length>120||!/^[-+]?\s*\d+(?:\s*[-+]\s*\d+)*$/.test(input))throw new Error('Use whole coins, with + to add or − to subtract.');
  let total=/^[-+]/.test(input)?balance:0;
  for(const term of input.match(/[-+]?\s*\d+/g)) {
    const amount=Number(term.replace(/\s/g,''));
    total+=amount;
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(total))throw new Error('That calculation is too large.');
  }
  if(total<0)throw new Error('You don’t have enough coins for that change.');
  if(total>100000000)throw new Error('Keep each balance at 100,000,000 coins or fewer.');
  return total;
}
export const SHEET_TEXT = {personalityTraits:'Personality traits',ideals:'Ideals',bonds:'Bonds',flaws:'Flaws',languages:'Languages',armorProficiencies:'Armor training',weaponProficiencies:'Weapon proficiencies',toolProficiencies:'Tool & other proficiencies',senses:'Senses',defenses:'Armor, shield & defense notes'};
const sheetDefaults = () => Object.fromEntries([...Object.keys(SHEET_TEXT),'playerName'].map(key=>[key,'']).concat([['electrum',0],['platinum',0],['initiativeBonus',0],['passivePerceptionBonus',0]]));
export {CLASSES} from './character-classes.js';
export const XP = [0,0,300,900,2700,6500,14000,23000,34000,48000,64000,85000,100000,120000,140000,165000,195000,225000,265000,305000,355000];
export const CONDITIONS = ['Blinded','Charmed','Deafened','Frightened','Grappled','Incapacitated','Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious'];
export const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const mod = n => Math.floor((Number(n) - 10) / 2);
export const signed = n => `${n >= 0 ? '+' : ''}${n}`;
export const proficiency = level => 2 + Math.floor((level - 1) / 4);
export const characterProficiency=c=>proficiency(c.level)+equipmentBonus(c,'proficiency');
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
// Earlier version 2 saves store Inspiration as an on/off flag.
export const inspirationPoints = c => Number(c.inspiration);
export const hasResourceful = c => c.features?.some(f=>f.name==='Resourceful'&&f.origin==='Species · Human') || false;
export const inspirationLimit = (settings={}) => settings.inspirationLimit ?? 1;
export function gainInspiration(c,settings={}) {
  const points=inspirationPoints(c);
  if(points>=inspirationLimit(settings))return false;
  c.inspiration=points+1;return true;
}
export function spendInspiration(c) {
  const points=inspirationPoints(c);
  if(!points)return false;
  c.inspiration=points-1;return true;
}
export const exhaustionPenalty = c => 2 * c.exhaustion;
export const effectiveAbilityScore=equipmentAbilityScore;
export const abilityModifier=(c,ability)=>mod(effectiveAbilityScore(c,ability));
export const d20AbilityBonus=(c,ability)=>abilityModifier(c,ability)-exhaustionPenalty(c);
export const walkingSpeed = (c,armorPenalty=0) => equipmentMovement(c,armorPenalty).walking;
export const abilityCheckBonus = (c,ability) => d20AbilityBonus(c,ability)+equipmentBonus(c,'checks');
export const saveBonus = (c,ability) => d20AbilityBonus(c,ability) + (c.saves.includes(ability) ? characterProficiency(c) : 0)+equipmentBonus(c,'save',ability);
export const deathSaveBonus=c=>equipmentBonus(c,'save')-exhaustionPenalty(c);
export const attackBonus = (c,a) => d20AbilityBonus(c,a.ability) + a.bonus+equipmentWeaponBonus(c,a,'weaponAttack') + (attackIsProficient(c,a) ? characterProficiency(c) : 0);
export function skillBonus(c, skill) {
  const order=c.features?.some(feature=>feature.origin&&(skill==='Arcana'||skill==='Religion')&&feature.name==='Divine Order'&&feature.description.startsWith('Thaumaturge')) ||
    c.features?.some(feature=>feature.origin&&(skill==='Arcana'||skill==='Nature')&&feature.name==='Primal Order'&&feature.description.startsWith('Magician'));
  return abilityCheckBonus(c,SKILLS[skill]) + (c.expertise.includes(skill) ? 2 : c.skills.includes(skill) ? 1 : 0) * characterProficiency(c)
    + (order ? Math.max(1,abilityModifier(c,'wis')) : 0)+equipmentBonus(c,'skill',skill);
}
export const initiative = c => abilityCheckBonus(c,'dex') + c.initiativeBonus+equipmentBonus(c,'initiative')
  + (c.features?.some(f=>f.origin&&f.catalogId==='origin-feats-origin-alert') ? characterProficiency(c) : 0);
export const passivePerception = c => 10 + skillBonus(c,'Perception') + c.passivePerceptionBonus+(equipmentAdvantage(c,'skill','Perception')?5:0);
export function validDiceFormula(value) {
  if (typeof value!=='string') return false;
  const input=value.toLowerCase().replace(/\s/g,'');
  if (/^\d{1,4}$/.test(input)) return true;
  const m=input.match(/^(\d{0,2})d(\d{1,3})([+-]\d{1,4})?$/);
  return !!m && Number(m[1]||1)>=1 && Number(m[1]||1)<=50 && Number(m[2])>=2 && Number(m[2])<=100;
}
export function rollFeature(feature, roller = randomDie) {
  if (feature.maxUses && feature.used>=feature.maxUses) throw new Error('No uses remaining. Restore this resource before rolling.');
  const result=rollDice(feature.rollFormula,'normal',roller);
  if (feature.maxUses) feature.used++;
  return result;
}
export function castingAbility(c,className=c.class) {
  if(className===c.class&&Object.hasOwn(ABILITIES,c.spellAbility))return c.spellAbility;
  if(['Wizard','Artificer'].includes(className)||['Eldritch Knight','Arcane Trickster'].includes(characterSubclass(c,className)))return 'int';
  return ['Bard','Paladin','Sorcerer','Warlock'].includes(className)||characterSubclass(c,className)==='Warrior of the Mystic Arts'?'cha':'wis';
}
export function makeCharacter(values = {}) {
  const cls = Object.hasOwn(CLASSES, values.class) ? values.class : 'Ranger';
  const stats = values.stats || {str:10,dex:14,con:14,int:10,wis:12,cha:10};
  const maxHp = CLASSES[cls] + mod(stats.con);
  return {
    ...sheetDefaults(),id:uid(),name:'New adventurer',race:'Human',class:cls,subclass:'',background:'',alignment:'Neutral Good',campaign:'A new adventure',level:1,xp:0,
    stats,hp:maxHp,maxHp,tempHp:0,ac:12,speed:30,gold:0,silver:0,copper:0,inspiration:0,initiativeAdvantage:false,
    hitDie:CLASSES[cls],hitDice:1,skills:[],expertise:[],saves:[],conditions:[],exhaustion:0,
    items:[],spells:[],slots:Array.from({length:9},()=>({max:0,used:0})),notes:[],features:[],attacks:[],
    concentration:'',spellAbility:'auto',deathSuccess:0,deathFailure:0,...values,class:cls
  };
}
export function demoCharacter() {
  const c = makeCharacter({name:'Lyra Ashwood',race:'Wood Elf',class:'Ranger',subclass:'Hunter',background:'Soldier',campaign:'The Lost Mines',level:3,xp:1450,
    stats:{str:12,dex:18,con:14,int:10,wis:16,cha:8},hp:24,maxHp:28,ac:15,speed:35,gold:74,silver:12,copper:8,hitDice:3,
    skills:['Stealth','Perception','Survival','Nature','Athletics','Intimidation'],expertise:['Survival'],saves:['str','dex'],
    languages:'Common, Elvish, Dwarvish, Sylvan, Goblin',armorProficiencies:'Light and Medium armor; Shields',weaponProficiencies:'Simple and Martial weapons',toolProficiencies:'Gaming set (dice)',senses:'Darkvision 60 ft.; Fey Ancestry; Trance',personalityTraits:'A former army scout, happiest under an open sky.',defenses:'Leather armor: 11 + 4 Dexterity = AC 15. Ability scores use rolled starting values and Soldier background increases.'});
  c.items = [
    {id:uid(),name:'Longbow',category:'Weapon',qty:1,weight:2,equipped:true,description:'1d8 piercing; range 150/600 ft.; ammunition, heavy, two-handed. Mastery: Slow. Heavy ranged weapons require Dexterity 13 to avoid disadvantage.',wiki:wikiURL('weapons')},
    {id:uid(),name:'Shortsword',category:'Weapon',qty:2,weight:2,equipped:false,description:'1d6 piercing; finesse, light. Mastery: Vex.',wiki:wikiURL('weapons')},
    {id:uid(),name:'Leather armor',category:'Armor',qty:1,weight:10,equipped:true,description:'AC 11 + Dexterity modifier. Armor class updates automatically while equipped.',wiki:wikiURL('armor')},
    {id:uid(),name:'Potion of healing',category:'Consumable',qty:2,weight:0.5,equipped:false,description:'As a Bonus Action, drink it or administer it to a creature within 5 ft. Restores 2d4 + 2 HP; using it here heals this character.',wiki:wikiURL('Potion of healing','equipment')},
    {id:uid(),name:'Arrows',category:'Gear',qty:20,weight:0.05,equipped:false,description:'A quiver of goose-feather arrows.',wiki:wikiURL('weapons')},
    {id:uid(),name:"Explorer’s pack",category:'Gear',qty:1,weight:55,equipped:false,description:'Backpack, bedroll, 2 flasks of oil, 10 days of rations, rope, tinderbox, 10 torches, and waterskin. Adjust weight as supplies change.',wiki:wikiURL('adventuring-gear')},
    {id:uid(),name:'Moonstone pendant',category:'Treasure',qty:1,weight:0.1,equipped:false,description:'A keepsake from home. Warm to the touch under moonlight.',wiki:''}
  ];
  c.attacks = [
    {id:uid(),name:'Longbow',ability:'dex',bonus:2,proficient:true,damage:'1d8+4',type:'Piercing',range:'150 / 600 ft.',notes:'Includes +2 Archery. Slow mastery: on a damaging hit, reduce target speed by 10 ft. until the start of your next turn; repeated Slow hits do not stack.'},
    {id:uid(),name:'Shortsword',ability:'dex',bonus:0,proficient:true,damage:'1d6+4',type:'Piercing',range:'5 ft.',notes:'Vex mastery: on a damaging hit, gain advantage on your next attack against that creature before the end of your next turn. A Light extra attack uses a Bonus Action and deals 1d6 without the ability modifier.'}
  ];
  c.spells = [
    {id:uid(),name:"Hunter’s Mark",level:1,school:'Divination',castingTime:'1 Bonus Action',range:'90 ft.',duration:'Up to 1 hour',concentration:true,prepared:true,notes:'Always prepared via Favored Enemy. Adds 1d6 Force damage when an attack roll hits the marked target. For a free casting, select No slot and spend a Favored Enemy use in Features.',wiki:wikiURL('hunters-mark','spell')},
    {id:uid(),name:'Cure Wounds',level:1,school:'Abjuration',castingTime:'1 action',range:'Touch',duration:'Instantaneous',concentration:false,prepared:true,notes:'2024: heals 2d8 + Wisdom modifier (2d8+3 here). Each slot level above 1 adds 2d8. Apply healing separately.',wiki:wikiURL('cure-wounds','spell')},
    {id:uid(),name:'Speak with Animals',level:1,school:'Divination',castingTime:'1 action',range:'Self',duration:'10 minutes',concentration:false,prepared:true,notes:'Ritual: add 10 minutes to cast without a slot while prepared.',wiki:wikiURL('speak-with-animals','spell')},
    {id:uid(),name:'Ensnaring Strike',level:1,school:'Conjuration',castingTime:'1 Bonus Action, immediately after hitting with a weapon',range:'Self',duration:'Up to 1 minute',concentration:true,prepared:true,notes:'The target makes a Strength save or is Restrained. Use the 2024 spell description for damage and escape rules.',wiki:wikiURL('Ensnaring Strike','spell')},
    {id:uid(),name:'Goodberry',level:1,school:'Conjuration',castingTime:'1 action',range:'Self',duration:'24 hours',concentration:false,prepared:true,notes:'Creates 10 berries. A creature uses a Bonus Action to eat one and regain 1 HP.',wiki:wikiURL('Goodberry','spell')},
    {id:uid(),name:'Druidcraft',level:0,school:'Transmutation',castingTime:'1 action',range:'30 ft.',duration:'Instantaneous',concentration:false,prepared:true,notes:'Wood Elf lineage cantrip; uses Wisdom for this demo.',wiki:wikiURL('Druidcraft','spell')},
    {id:uid(),name:'Longstrider',level:1,school:'Transmutation',castingTime:'1 action',range:'Touch',duration:'1 hour',concentration:false,prepared:true,notes:'Wood Elf lineage: always prepared at level 3. One free casting per Long Rest; track its feature use. Otherwise spend a slot. Increase speed manually while active.',wiki:wikiURL('Longstrider','spell')}
  ];
  c.slots[0] = {max:3,used:1};
  const now = new Date().toISOString();
  c.notes = [
    {id:uid(),title:'The road to Phandalin',body:'Gundren has gone ahead with Sildar. We’re taking the supply wagon along the Triboar Trail.\n\nSomething about this job feels bigger than a simple delivery.',tag:'Session',pinned:true,updated:now},
    {id:uid(),title:'A favor for the innkeeper',body:'Find out what’s been prowling around the orchard after sundown. Ask Daran before we leave town.',tag:'Quest',pinned:false,updated:now},
    {id:uid(),title:'People worth remembering',body:'Gundren Rockseeker — our employer. Enthusiastic, terrible at keeping secrets.\nSildar Hallwinter — a steady sword and a kind word.',tag:'People',pinned:false,updated:now}
  ];
  c.features = [
    {id:uid(),name:'Favored Enemy',description:'Hunter’s Mark is always prepared. Cast it without a spell slot twice per Long Rest at this level. Spend a use here when choosing No slot in the spellbook.',maxUses:2,used:0,reset:'long',wiki:wikiURL('Ranger')},
    {id:uid(),name:'Weapon Mastery',description:'Chosen weapons: Longbow (Slow) and Shortsword (Vex). Change your choices on a Long Rest. Apply mastery effects at the table.',maxUses:0,used:0,reset:'manual',wiki:wikiURL('weapons')},
    {id:uid(),name:'Deft Explorer',description:'Expertise in Survival; two additional languages (Sylvan and Goblin) are recorded on the sheet.',maxUses:0,used:0,reset:'manual',wiki:wikiURL('Ranger')},
    {id:uid(),name:'Fighting Style: Archery',description:'The +2 bonus to ranged weapon attack rolls is included in the Longbow attack.',maxUses:0,used:0,reset:'manual',wiki:wikiURL('Archery','feat')},
    {id:uid(),name:'Hunter’s Lore',description:'While Hunter’s Mark affects a creature, learn its Immunities, Resistances, and Vulnerabilities, if any.',maxUses:0,used:0,reset:'manual',wiki:wikiURL('hunter','ranger')},
    {id:uid(),name:'Hunter’s Prey: Colossus Slayer',description:'Once per turn, a weapon hit deals an extra 1d8 damage if the target is below its HP maximum. Roll this damage separately. May switch to Horde Breaker on a Short or Long Rest.',maxUses:0,used:0,reset:'manual',rollFormula:'1d8',wiki:wikiURL('hunter','ranger')},
    {id:uid(),name:'Savage Attacker (Origin feat)',description:'Soldier background feat: once per turn when a weapon attack hits, roll the weapon’s damage dice twice and use either roll. Resolve this manually.',maxUses:0,used:0,reset:'manual',wiki:wikiURL('Savage Attacker','feat')},
    {id:uid(),name:'Wood Elf: Longstrider',description:'One free Longstrider casting per Long Rest. Choose No slot and spend this use; Wisdom is the chosen lineage spellcasting ability.',maxUses:1,used:0,reset:'long',wiki:wikiURL('Wood Elf','species')}
  ];
  c.features = c.features.map(f=>({rollFormula:'',shortRestRecovery:0,...f}));
  c.attacks = c.attacks.map(a=>({rollMode:'normal',...a}));
  return c;
}

// Unbiased integer dice. Rejection sampling avoids modulo bias.
export function randomDie(sides, random = array => crypto.getRandomValues(array)) {
  const limit = Math.floor(4294967296 / sides) * sides;
  const data = new Uint32Array(1);
  do { random(data); } while (data[0] >= limit);
  return data[0] % sides + 1;
}
export function rollDice(expression, mode = 'normal', roller = randomDie) {
  const input = String(expression).toLowerCase().replace(/\s/g,'');
  if (!['normal','advantage','disadvantage'].includes(mode)) throw new Error('Unknown roll mode.');
  if (/^\d{1,4}$/.test(input)) {
    if (mode!=='normal') throw new Error('Advantage and disadvantage use one d20.');
    return {expression:input,rolls:[],total:Number(input),bonus:0,mode,natural:null};
  }
  const match = input.match(/^(\d{0,2})d(\d{1,3})([+-]\d{1,4})?$/);
  if (!match) throw new Error('Use dice notation like 1d20+4 or 2d6, or a fixed amount from 0 to 9999.');
  const count = Number(match[1] || 1), sides = Number(match[2]), bonus = Number(match[3] || 0);
  if (count < 1 || count > 50 || sides < 2 || sides > 100) throw new Error('Choose 1–50 dice, with 2–100 sides.');
  if (!['normal','advantage','disadvantage'].includes(mode)) throw new Error('Unknown roll mode.');
  if (mode !== 'normal' && (count !== 1 || sides !== 20)) throw new Error('Advantage and disadvantage use one d20.');
  const rolls = Array.from({length: mode === 'normal' ? count : 2},()=>roller(sides));
  const kept = mode === 'advantage' ? Math.max(...rolls) : mode === 'disadvantage' ? Math.min(...rolls) : rolls.reduce((a,b)=>a+b,0);
  return {expression:input,rolls,total:kept+bonus,bonus,mode,natural:count===1&&sides===20?kept:null};
}
export function changeHP(c, amount, kind) {
  const n = Math.max(0, Math.floor(amount));
  if (kind === 'damage') { const absorbed = Math.min(c.tempHp,n); c.tempHp -= absorbed; c.hp = Math.max(0,c.hp-(n-absorbed)); }
  if (kind === 'heal') c.hp = Math.min(c.maxHp,c.hp+n);
  if (kind === 'temp') c.tempHp = Math.max(c.tempHp,n);
  if (c.hp > 0) { c.deathSuccess=0; c.deathFailure=0; }
  return c;
}
export function longRest(c,{reduceExhaustion=true,skipFeatureIds=[]}={}) {
  if (c.hp<1) throw new Error('You need at least 1 HP to start a Long Rest.');
  c.hp=c.maxHp;c.tempHp=0;
  setHitDicePools(c,hitDicePools(c).map(pool=>({...pool,available:pool.max})));
  if (reduceExhaustion) c.exhaustion=Math.max(0,c.exhaustion-1);
  c.slots.forEach(s=>s.used=0);if(c.pactSlot)c.pactSlot.used=0;
  if(c.temporarySlots){delete c.temporarySlots;syncSpellSlots(c);}
  c.concentration='';c.deathSuccess=0;c.deathFailure=0;
  c.features.filter(f=>f.reset!=='manual'&&!skipFeatureIds.includes(f.id)).forEach(f=>f.used=0);
  if(!inspirationPoints(c)&&hasResourceful(c))gainInspiration(c);
}
export function shortRest(c,dice=0,roller=randomDie,{skipFeatureIds=[]}={}) {
  if (c.hp<1) throw new Error('You need at least 1 HP to start a Short Rest.');
  const pools=hitDicePools(c),counts=typeof dice==='number'?{[c.hitDie]:dice}:dice;
  if(!counts||typeof counts!=='object'||Array.isArray(counts)||Object.entries(counts).some(([die,count])=>
    !Number.isInteger(count)||count<0||!pools.some(pool=>String(pool.die)===die&&count<=pool.available)))throw new Error('Choose an available number of Hit Dice.');
  let healing=0;
  for(const pool of pools){
    const count=counts[pool.die]??0;
    for(let i=0;i<count;i++)healing+=Math.max(0,roller(pool.die)+abilityModifier(c,'con'));
    pool.available-=count;
  }
  changeHP(c,healing,'heal');setHitDicePools(c,pools);
  if(c.pactMagic===true)c.slots.forEach(s=>s.used=0);
  if(c.pactSlot)c.pactSlot.used=0;
  for (const f of c.features) {
    if(skipFeatureIds.includes(f.id))continue;
    if (f.reset==='short') f.used=0;
    else if (f.reset==='long'&&f.shortRestRecovery) f.used=Math.max(0,f.used-f.shortRestRecovery);
  }
  return healing;
}
export function levelUp(c,gain,{className=c.class,subclass=characterSubclass(c,className)}={}) {
  if (c.level >= 20) throw new Error('You’ve reached level 20. Legendary!');
  if(!Object.hasOwn(CLASSES,className))throw new Error('Choose a class to advance.');
  const hpGain = Math.max(1,Math.floor(gain));
  const pools=hitDicePools(c);
  const hitDie=classHitDie(c,className);
  Object.assign(c,advanceClass(c,className,subclass));
  c.maxHp=Math.min(9999,c.maxHp+hpGain);c.hp=Math.min(c.maxHp,c.hp+hpGain);
  setHitDicePools(c,hitDicePools(c).map(pool=>({...pool,available:(pools.find(old=>old.die===pool.die)?.available??0)+Number(pool.die===hitDie)})));
  return c;
}

function requireThat(condition, message) { if (!condition) throw new Error(`Invalid backup: ${message}`); }
const numberIn = (v,min,max) => typeof v==='number' && Number.isFinite(v) && v>=min && v<=max;
const integerIn = (v,min,max) => Number.isInteger(v)&&numberIn(v,min,max);
const string = (v,max=20000) => typeof v==='string'&&v.length<=max;
export const validExtraDamage=parts=>parts===undefined||Array.isArray(parts)&&parts.length<=11&&parts.every(part=>
  part&&string(part.formula,30)&&validDiceFormula(part.formula)&&string(part.type,60)&&part.type.trim()&&
  (part.critical===undefined||typeof part.critical==='boolean'));
function validateCharacter(c) {
  requireThat(c && typeof c==='object' && string(c.id,100) && /^[a-zA-Z0-9_-]+$/.test(c.id) && string(c.name,120) && c.name.trim(),'each character needs a safe ID and a name.');
  requireThat(string(c.playerName,120),'invalid player name.');
  requireThat(c.portrait===undefined||validPortrait(c.portrait),'invalid character portrait.');
  requireThat(c.sheetLayout===undefined||validSheetLayout(c.sheetLayout),'invalid character sheet layout.');
  requireThat(c.training===undefined||validTraining(c.training),'invalid training selections.');
  requireThat(c.size===undefined||['Small','Medium'].includes(c.size),'invalid character size.');
  requireThat(c.lineageAbility===undefined||['int','wis','cha'].includes(c.lineageAbility),'invalid lineage casting ability.');
  if(c.trainingOrigins!==undefined){
    const map=value=>value&&typeof value==='object'&&!Array.isArray(value);
    requireThat(map(c.trainingOrigins)&&Object.entries(c.trainingOrigins).every(([group,origins])=>
      ['skills','saves','expertise','armor','weapons','tools','languages'].includes(group)
      &&map(origins)&&Object.keys(origins).length<=100&&Object.entries(origins).every(([name,sources])=>
        string(name,100)&&Array.isArray(sources)&&sources.length>0&&sources.length<=20&&sources.every(source=>string(source,500))
      )
    ),'invalid training sources.');
  }
  for (const key of Object.keys(SHEET_TEXT)) requireThat(string(c[key]),`invalid ${key}.`);
  for (const key of ['electrum','platinum']) requireThat(integerIn(c[key],0,100000000),`invalid ${key}.`);
  for (const key of ['initiativeBonus','passivePerceptionBonus']) requireThat(integerIn(c[key],-99,99),`invalid ${key}.`);
  requireThat(Object.hasOwn(CLASSES,c.class),'unknown character class.');
  for (const key of ['race','subclass','background','alignment','campaign','concentration']) requireThat(string(c[key],500),`invalid ${key}.`);
  requireThat(integerIn(c.level,1,20)&&integerIn(c.xp,0,100000000),'invalid level or XP.');
  requireThat(c.stats&&Object.keys(ABILITIES).every(k=>integerIn(c.stats[k],1,30)),'ability scores must be 1–30.');
  requireThat(integerIn(c.maxHp,1,9999)&&integerIn(c.hp,0,c.maxHp)&&integerIn(c.tempHp,0,9999),'invalid hit points.');
  for (const key of ['ac','speed','gold','silver','copper']) requireThat(integerIn(c[key],0,100000000),`invalid ${key}.`);
  requireThat([6,8,10,12].includes(c.hitDie)&&integerIn(c.hitDice,0,c.level),'invalid hit dice.');
  requireThat(typeof c.inspiration==='boolean'||integerIn(c.inspiration,0,999),'invalid inspiration.');
  requireThat(typeof c.initiativeAdvantage==='boolean','invalid initiative advantage.');
  requireThat(c.spellAbility==='auto'||Object.hasOwn(ABILITIES,c.spellAbility),'invalid casting ability.');
  requireThat(c.acBonus===undefined||integerIn(c.acBonus,-99,99),'invalid AC adjustment.');
  requireThat(c.acOverride===undefined||integerIn(c.acOverride,0,99),'invalid AC override.');
  requireThat(c.pactMagic===undefined||typeof c.pactMagic==='boolean','invalid Pact Magic flag.');
  requireThat(c.circleLand===undefined||['Arid','Polar','Temperate','Tropical'].includes(c.circleLand),'invalid Circle of the Land terrain.');
  requireThat(c.genieKind===undefined||['Dao','Djinni','Efreeti','Marid'].includes(c.genieKind),'invalid Genie kind.');
  for (const [key,values] of [['skills',Object.keys(SKILLS)],['expertise',Object.keys(SKILLS)],['saves',Object.keys(ABILITIES)],['conditions',CONDITIONS]]) requireThat(Array.isArray(c[key])&&c[key].length<=30&&c[key].every(v=>values.includes(v)),`invalid ${key}.`);
  requireThat(integerIn(c.exhaustion,0,6)&&integerIn(c.deathSuccess,0,3)&&integerIn(c.deathFailure,0,3),'invalid condition counters.');
  requireThat(Array.isArray(c.slots)&&c.slots.length===9&&c.slots.every(s=>s&&integerIn(s.max,0,99)&&integerIn(s.used,0,s.max)),'invalid spell slots.');
  requireThat(validSlotSettings(c,Object.keys(CLASSES)),'invalid spell slot settings or class levels.');
  requireThat(validHitDicePools(c),'invalid Hit Dice pools.');
  for (const key of ['items','spells','notes','features','attacks']) {
    requireThat(Array.isArray(c[key])&&c[key].length<=2000,`invalid ${key}.`);
    const ids = new Set();
    c[key].forEach(v=>{requireThat(v&&string(v.id,100)&&/^[a-zA-Z0-9_-]+$/.test(v.id)&&!ids.has(v.id),`invalid or duplicate ${key} IDs.`);ids.add(v.id);});
  }
  c.items.forEach(v=>requireThat(string(v.name,200)&&v.name.trim()&&['Weapon','Armor','Gear','Consumable','Treasure'].includes(v.category)&&integerIn(v.qty,0,99999)&&numberIn(v.weight,0,99999)&&typeof v.equipped==='boolean'&&string(v.description)&&string(v.wiki,2000),'invalid item.'));
  c.items.forEach(v=>requireThat(v.iconKey===undefined||(string(v.iconKey,100)&&/^[a-z0-9-]*$/.test(v.iconKey)),'invalid item icon.'));
  c.items.forEach(v=>requireThat(v.catalogId===undefined||(string(v.catalogId,200)&&/^[a-z0-9-]*$/.test(v.catalogId)),'invalid item catalog reference.'));
  c.items.forEach(v=>{
    requireThat(v.acBonus===undefined||integerIn(v.acBonus,-99,99),'invalid item AC bonus.');
    requireThat(v.armorId===undefined||(string(v.armorId,100)&&/^[a-z0-9-]*$/.test(v.armorId)),'invalid item armor reference.');
    requireThat(v.weaponId===undefined||(string(v.weaponId,100)&&/^[a-z0-9-]*$/.test(v.weaponId)),'invalid item weapon reference.');
    requireThat(v.acCondition===undefined||['Always','Without armor or shield','Without shield'].includes(v.acCondition),'invalid item AC condition.');
    requireThat(v.wielding===undefined||['Automatic','One hand','Two hands','Dual wield (2 from stack)'].includes(v.wielding),'invalid item wielding mode.');
    for(const key of ['requiresAttunement','attuned'])requireThat(v[key]===undefined||typeof v[key]==='boolean','invalid item attunement.');
    requireThat(v.maxUses===undefined||integerIn(v.maxUses,0,99999),'invalid item use limit.');
    requireThat(v.usesLeft===undefined||integerIn(v.usesLeft,0,v.maxUses??itemUses(v).maxUses),'invalid remaining item uses.');
    requireThat(v.consumeOnEmpty===undefined||typeof v.consumeOnEmpty==='boolean','invalid item depletion rule.');
    requireThat(v.jewelSpent===undefined||integerIn(v.jewelSpent,0,JEWEL_MAX_CHARGES),'invalid Jewel charges spent.');
    requireThat(v.jewelLit===undefined||typeof v.jewelLit==='boolean','invalid Jewel light state.');
  });
  for (const entries of [c.items,c.features,c.attacks]) entries.forEach(v=>requireThat(v.actionType===undefined||v.actionType===''||Object.hasOwn(ACTION_TYPES,v.actionType),'invalid action type.'));
  c.spells.forEach(v=>requireThat(string(v.name,200)&&v.name.trim()&&integerIn(v.level,0,9)&&['school','castingTime','range','duration','notes','wiki'].every(k=>string(v[k],k==='notes'?20000:2000))&&typeof v.concentration==='boolean'&&typeof v.prepared==='boolean','invalid spell.'));
  c.spells.forEach(v=>requireThat((v.origin===undefined||string(v.origin,500))&&(v.origins===undefined||Array.isArray(v.origins)&&v.origins.length<=30&&v.origins.every(origin=>string(origin,500))),'invalid spell origin.'));
  c.spells.forEach(v=>requireThat(
    (v.classPrepared===undefined||typeof v.classPrepared==='boolean') &&
    (v.manualPrepared===undefined||typeof v.manualPrepared==='boolean') &&
    (v.classSpells===undefined||v.classSpells&&typeof v.classSpells==='object'&&!Array.isArray(v.classSpells)&&Object.entries(v.classSpells).every(([name,state])=>
      Object.hasOwn(CLASSES,name)&&state&&typeof state==='object'&&
      (typeof state.prepared==='boolean'||state.granted===true)&&Object.keys(state).every(key=>key==='prepared'&&typeof state.prepared==='boolean'||key==='granted'&&state.granted===true)
    )) &&
    (v.castingGrants===undefined||Array.isArray(v.castingGrants)&&v.castingGrants.length<=30&&v.castingGrants.every(g=>
      g&&string(g.origin,500)&&Object.hasOwn(ABILITIES,g.ability)&&['free','free-only','at-will','slot'].includes(g.mode)
      &&(g.featureId===undefined||string(g.featureId,100)&&/^[a-zA-Z0-9_-]+$/.test(g.featureId))
    )),'invalid spell casting grants.'));
  // Optional stable key: older saves need no migration, future keys fall back safely.
  c.spells.forEach(v=>requireThat(v.spellIconKey===undefined||(string(v.spellIconKey,100)&&/^[a-z0-9-]*$/.test(v.spellIconKey)),'invalid spell icon.'));
  c.notes.forEach(v=>requireThat(string(v.title,200)&&v.title.trim()&&string(v.body,100000)&&string(v.tag,100)&&typeof v.pinned==='boolean'&&string(v.updated,100)&&!Number.isNaN(Date.parse(v.updated))&&(v.sharedPartyId===undefined||typeof v.sharedPartyId==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v.sharedPartyId)),'invalid note.'));
  c.features.forEach(v=>requireThat(string(v.name,200)&&v.name.trim()&&string(v.description)&&string(v.wiki,2000)&&integerIn(v.maxUses,0,999)&&integerIn(v.used,0,v.maxUses)&&['short','long','manual'].includes(v.reset)&&string(v.rollFormula,30)&&(v.rollFormula===''||validDiceFormula(v.rollFormula)),'invalid feature.'));
  c.features.forEach(v=>requireThat(integerIn(v.shortRestRecovery,0,v.maxUses),'invalid short-rest recovery.'));
  c.features.forEach(v=>requireThat(v.catalogId===undefined||string(v.catalogId,200),'invalid feature catalog reference.'));
  c.features.forEach(v=>requireThat(v.origin===undefined||string(v.origin,500),'invalid feature origin.'));
  const linkedItems=new Set();
  c.attacks.forEach(v=>{
    requireThat(string(v.name,200)&&v.name.trim()&&Object.hasOwn(ABILITIES,v.ability)&&integerIn(v.bonus,-99,99)&&typeof v.proficient==='boolean'&&string(v.damage,30)&&string(v.type,100)&&string(v.range,100),'invalid attack.');
    requireThat(string(v.notes),'invalid attack notes.');
    requireThat(['normal','advantage','disadvantage'].includes(v.rollMode),'invalid attack roll mode.');
    requireThat(v.proficiencyMode===undefined||['auto','proficient','untrained'].includes(v.proficiencyMode),'invalid attack proficiency mode.');
    requireThat(validDiceFormula(v.damage),'invalid attack damage.');
    requireThat(validExtraDamage(v.extraDamage),'invalid additional attack damage.');
    requireThat(v.weaponId===undefined||(string(v.weaponId,100)&&/^[a-z0-9-]*$/.test(v.weaponId)),'invalid attack weapon reference.');
    requireThat(v.mastery===undefined||['','Cleave','Graze','Nick','Push','Sap','Slow','Topple','Vex'].includes(v.mastery),'invalid attack mastery.');
    if(v.itemId!==undefined){
      requireThat(string(v.itemId,100)&&/^[a-zA-Z0-9_-]+$/.test(v.itemId)&&!linkedItems.has(v.itemId),'invalid or duplicate attack item link.');
      requireThat(c.items.some(item=>item.id===v.itemId&&item.category==='Weapon'),'attack item link is missing its weapon.');
      linkedItems.add(v.itemId);
    }
  });
  return c;
}
export function parseBackup(text) {
  requireThat(typeof text==='string'&&text.length<=2000000,'file is too large (2 MB maximum).');
  let data;
  try {data=JSON.parse(text);} catch {throw new Error('This file isn’t valid JSON. Choose a Questlog backup.');}
  requireThat(data?.version===SAVE_VERSION,`only version ${SAVE_VERSION} Questlog saves are supported. Older saves cannot be loaded or imported.`);
  requireThat(Array.isArray(data.characters)&&data.characters.length<=100,'expected 0–100 characters.');
  data.characters.forEach(character=>{validateCharacter(character);syncSpellSlots(character);});
  data.characters.forEach(removeEmptyItems);
  requireThat(new Set(data.characters.map(c=>c.id)).size===data.characters.length,'duplicate character IDs.');
  requireThat(data.characters.length?data.characters.some(c=>c.id===data.activeId):data.activeId===null,'active character is missing.');
  requireThat(data.settings&&typeof data.settings.sound==='boolean','invalid settings.');
  for(const key of ['partyNotifications','sessionMode'])if(data.settings[key]!==undefined)requireThat(typeof data.settings[key]==='boolean','invalid party settings.');
  if(data.settings.inspirationLimit!==undefined)requireThat(integerIn(data.settings.inspirationLimit,1,999),'invalid inspiration limit.');
  if(data.settings.hiddenSources!==undefined)requireThat(Array.isArray(data.settings.hiddenSources)&&data.settings.hiddenSources.length<=500&&data.settings.hiddenSources.every(source=>typeof source==='string'&&/^[a-z0-9]{1,200}$/.test(source)),'invalid content sources.');
  return data;
}
