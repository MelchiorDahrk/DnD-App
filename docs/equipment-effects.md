# Magic item modifiers

The sheet evaluates catalog-backed, passive magic item effects at read/roll
time. It does not save adjusted ability scores into the character's base stats.
A renamed item still uses its catalog ID. Old name-only saves use an exact name
match. Custom description text is not executable. Items must be present, and
worn/held and attuned where their rules require it. Carry-only effects work
without the Equipped flag. Duplicate copies of a magic item do not stack.

The registry in equipment-effects.js covers skill and ability check bonuses,
saving throws, initiative, ability minimums/increases, selected proficiency,
attack/damage, spell attack and DC bonuses, speed, and some AC effects. The
existing armor and linked weapons systems continue to handle armor and weapon
enhancements. Choose the specific variant of a variable item (e.g. Ioun Stone
or a rare spellcasting focus); an ambiguous catalog entry does not invent a
bonus. Conditional skill/save bonuses can be selected when rolling. They do not
affect unrelated rolls. The party's shared skill and saving throw views use
computed totals rather than exposing its owner's inventory.

Not every magic item effect is a permanent sheet modifier: conditional
resistance, temporary charged powers, special targets, damage riders,
permanent tome improvements and some item-specific actions still require
table adjudication. Constitution bonuses affect checks, saves, and Hit Dice
healing; a change to maximum HP is still an explicit combat-stat edit. For
items not yet mapped, continue to use manual adjustments and check the item
description. Do not enter supported equipped ability modifiers into base scores
a second time. Add specific entries and regression tests to the registry rather
than guessing from unstructured item text.

Run node --test tests/equipment-effects.test.mjs for the rules regression
suite; npm run test:equipment-effects checks the phone-size browser workflow.
The browser test is included in the production deployment matrix.
