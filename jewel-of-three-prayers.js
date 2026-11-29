export const JEWEL_ID='magic-2014-jewel-of-three-prayers';

export const JEWEL_STATES=[
  {key:'dormant',label:'Dormant',acBonus:1,maxCharges:3,appearance:'Sehanine’s blessing rests in a golden disk whose chain resizes to fit its wearer.'},
  {key:'awakened',label:'Awakened',acBonus:2,maxCharges:5,appearance:'Avandra’s blessing unfurls three spires tipped with lapis lazuli.'},
  {key:'exalted',label:'Exalted',acBonus:3,maxCharges:7,appearance:'Corellon’s blessing adds an emerald encircled by gold.'}
];
export const JEWEL_MAX_CHARGES=JEWEL_STATES.at(-1).maxCharges;

export const JEWEL_LIGHT='Sheds bright light for 15 feet and dim light for another 15 feet.';
export const JEWEL_INVISIBILITY='Hold the jewel to cast Invisibility on a creature you touch. Concentration lasts up to 1 hour.';
export const JEWEL_INVISIBILITY_URL='https://dnd5e.wikidot.com/spell:invisibility';
export const JEWEL_ESCAPE_CONDITIONS=['Grappled','Paralyzed','Restrained'];
export const JEWEL_REROLL='When another creature you can see within 60 feet fails a saving throw, it can reroll and must use the new result.';
export const JEWEL_SWIM='You and allies within 30 feet can breathe underwater and gain a swim speed equal to your respective walking speeds.';
export const JEWEL_TELEPORT='Teleport yourself or a willing creature you can see within 15 feet, with its gear, to an unoccupied space within 15 feet of you. The target arrives in a flash of golden light. Each creature you choose within 5 feet of the destination makes a DC 18 Constitution save. On a failure, it takes 4d10 radiant damage and is blinded until the start of your next turn. On a success, it takes half damage and avoids being blinded.';

export function jewelState(item) {
  if(item.catalogId&&item.catalogId!==JEWEL_ID)return JEWEL_STATES.find(state=>item.catalogId===`${JEWEL_ID}-${state.key}`);
  const match=/^jewel of three prayers(?:\s*\((dormant|awakened|exalted)(?: state)?\))?$/i.exec(item.name?.trim());
  if(match?.[1])return JEWEL_STATES.find(state=>state.key===match[1].toLowerCase());
  if(match||item.catalogId===JEWEL_ID)return JEWEL_STATES[0];
}

export function jewelDescription(state) {
  return [
    'Alyxian the Apotheon wore this Vestige of Divergence to honor his covenant with Sehanine the Moon Weaver, Avandra the Change Bringer, and Corellon the Arch Heart.',
    `${state.appearance} While wearing the jewel, you gain +${state.acBonus} AC. It has ${state.maxCharges} charges and regains them all at dawn.`,
    `While wearing or holding the jewel, use an action to light it. ${JEWEL_LIGHT} You can extinguish it without an action.`,
    `Action · 1 charge. ${JEWEL_INVISIBILITY}`,
    ...(state.acBonus>=2?[
      'The following benefits apply while wearing or holding the jewel.',
      'No action · 1 charge. End Grappled, Paralyzed, or Restrained on yourself.',
      `Reaction · 1 charge. ${JEWEL_REROLL}`
    ]:[]),
    ...(state.key==='exalted'?[JEWEL_SWIM,`Bonus Action · 1 charge. ${JEWEL_TELEPORT}`]:[])
  ].join('\n\n');
}
