import {access,mkdir,cp,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkFantasyCatalog} from './check-fantasy-catalog.mjs';
import {LDRAW_ICONS,equipmentIconParts} from '../equipment-icons.js';
import {buildPortraitMatchIndex} from './build-portrait-match-index.mjs';
import {buildPresets} from './build-minifigure-presets.mjs';
import {buildPresetThumbnails} from './build-preset-thumbnails.mjs';

const root=resolve(import.meta.dirname,'..');
const vendor=resolve(root,'vendor/bricktrait');
const exists=async path=>access(path).then(()=>true,()=>false);
const env={...process.env,LDRAW_DIR:resolve(root,'.cache/ldraw'),LDRAW_UNOFFICIAL_DIR:resolve(root,'.cache/ldraw-unofficial')};
function run(script, ...args) {
  const result=spawnSync(process.execPath,[resolve(vendor,'scripts',script),...args],{cwd:vendor,env,stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error(`Bricktrait ${script} failed (${result.status}).`);
}

export async function buildPortraitMaker({refresh=false}={}) {
  // Generated LDraw data is cached between builds; all runtime assets are self-hosted.
  const iconParts=[...new Set(Object.values(LDRAW_ICONS).flatMap(entry=>equipmentIconParts(entry).map(part=>part.id)))];
  const inputFiles=[resolve(vendor,'scripts/build-parts.mjs'),resolve(root,'equipment-icons.js'),resolve(root,'scripts/lib/portrait-themes.mjs'),resolve(vendor,'presets/legacy-parts.json'),resolve(vendor,'presets/legacy-ldraw/parts/3815bp01.dat'),resolve(vendor,'presets/legacy-ldraw/parts/s/3815bp01s01.dat')];
  const stamp=createHash('sha256'),inputStamp=createHash('sha256');
  for(const file of inputFiles) {
    const data=await readFile(file);
    stamp.update(data);inputStamp.update(data);
  }
  const inputsKey=inputStamp.digest('hex');
  const libraryMarkers=await Promise.all([resolve(env.LDRAW_DIR,'.questlog-complete'),resolve(env.LDRAW_UNOFFICIAL_DIR,'.questlog-complete')].map(file=>readFile(file).catch(()=>null)));
  for(const data of libraryMarkers)if(data)stamp.update(data);
  const partsKey=stamp.digest('hex');
  const staticLdraw=resolve(vendor,'static/ldraw'),inputMarker=resolve(staticLdraw,'.questlog-parts-inputs');
  const generatedKey=await readFile(resolve(staticLdraw,'.questlog-parts-complete'),'utf8').catch(()=>'');
  const complete=generatedKey.length===64 && await exists(resolve(staticLdraw,'catalog.json')) &&
    (await Promise.all(iconParts.map(id=>exists(resolve(staticLdraw,'p',`${id}.ldr`))))).every(Boolean);
  // A validated generated library is self-contained. On a CI cache miss the
  // durable snapshot restores that library without pretending that the raw
  // upstream LDraw archives exist. Rebuild on source changes or explicit refresh.
  const restored=!libraryMarkers.some(Boolean) && complete &&
    await readFile(inputMarker,'utf8').catch(()=>'')===inputsKey;
  if(refresh)run('fetch-ldraw.mjs','--refresh');
  if(refresh || !complete || (!restored && generatedKey!==partsKey)) {
    await mkdir(resolve(root,'.cache'),{recursive:true});
    run('fetch-ldraw.mjs');
    run('build-parts.mjs');
  } else if(restored) {
    console.log('Using verified generated LDraw snapshot (raw libraries not required)');
  }
  await writeFile(inputMarker,inputsKey);
  checkFantasyCatalog();
  const {catalog:presets}=await buildPresets();
  await mkdir(resolve(vendor,'static/preset-thumbs'),{recursive:true});
  if(refresh || !(await Promise.all(presets.presets.map(p=>exists(resolve(vendor,'presets/thumbnails',`${p.id}.webp`))))).every(Boolean))await buildPresetThumbnails();
  for(const preset of presets.presets) {
    const source=resolve(vendor,'presets/thumbnails',`${preset.id}.webp`);
    if(!await exists(source))throw new Error(`Missing preset preview ${preset.id}. Run npm run build:preset-thumbnails after updating the catalog.`);
    await cp(source,resolve(vendor,'static',preset.thumbnail));
  }
  run('build-thumbs.mjs','--equipment');
  await buildPortraitMatchIndex();
  const {build}=await import('vite');
  await build({configFile:resolve(vendor,'vite.config.js')});
  await cp(resolve(vendor,'LICENSE'),resolve(root,'portrait-maker/LICENSE'));
  await cp(resolve(vendor,'fantasy-catalog.json'),resolve(root,'portrait-maker/fantasy-catalog.json'));
  await cp(resolve(vendor,'cmf-catalog.json'),resolve(root,'portrait-maker/cmf-catalog.json'));
  await cp(resolve(vendor,'theme-catalog.json'),resolve(root,'portrait-maker/theme-catalog.json'));
  for(const [name,file] of [['three','three/LICENSE'],['svelte','svelte/LICENSE.md'],['fflate','fflate/LICENSE'],['archivo','@fontsource-variable/archivo/LICENSE'],['ibm-plex-mono','@fontsource/ibm-plex-mono/LICENSE']]) {
    await mkdir(resolve(root,'portrait-maker/licenses'),{recursive:true});
    await cp(resolve(root,'node_modules',file),resolve(root,'portrait-maker/licenses',`${name}.txt`));
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildPortraitMaker({refresh:process.argv.includes('--refresh')});
