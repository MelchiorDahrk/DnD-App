import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
const exec=promisify(execFile);
const bash=process.platform==='win32'?'C:/Program Files/Git/bin/bash.exe':'bash';
const script=fileURLToPath(new URL('../scripts/render-snapshot.sh',import.meta.url)).replaceAll('\\','/');
const files=[
  'vendor/bricktrait/static/ldraw/.questlog-parts-inputs',
  'vendor/bricktrait/static/ldraw/catalog.json',
  'vendor/bricktrait/static/thumbs/one.webp',
  'vendor/bricktrait/static/portrait-match-index.json',
  '.cache/portrait-references/one.json',
  'assets/equipment/.version',
  'assets/equipment/one.webp'
];
test('durable art snapshot restores exact inputs and refuses mismatches or corruption', {skip:process.platform==='win32'&&!existsSync(bash)},async()=>{
  const root=await mkdtemp(resolve(tmpdir(),'questlog-art-test-')),source=resolve(root,'source'),target=resolve(root,'target');
  let server;
  const run=(cwd,...args)=>exec(bash,[script,...args],{cwd,timeout:20000});
  try{
    await mkdir(source);await mkdir(target);
    for(const file of files){const path=resolve(source,file);await mkdir(dirname(path),{recursive:true});await writeFile(path,file)}
    const first=(await run(source,'key','portrait-a','equipment-a')).stdout.trim();
    const changed=(await run(source,'key','portrait-a','equipment-b')).stdout.trim();
    assert.match(first,/^[a-f0-9]{64}$/);assert.notEqual(first,changed);
    assert.notEqual(first,(await run(source,'key','portrait-b','equipment-a')).stdout.trim());
    await run(source,'pack','snapshot',first);
    const manifest=await readFile(resolve(source,'snapshot/manifest.txt'));
    const archive=await readFile(resolve(source,'snapshot/generated-art.tar.gz'));
    let corrupt=false,downloads=0;
    server=createServer((req,res)=>{
      if(req.url==='/manifest.txt')res.end(manifest);
      else if(req.url==='/generated-art.tar.gz'){downloads++;res.end(corrupt?Buffer.from('truncated'):archive)}
      else {res.statusCode=404;res.end()}
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const url='http://127.0.0.1:'+server.address().port;
    await run(target,'restore',url,changed);
    assert.equal(downloads,0);assert.equal(existsSync(resolve(target,files[0])),false);
    corrupt=true;assert.match((await run(target,'restore',url,first)).stdout,/checksum mismatch/);
    assert.equal(existsSync(resolve(target,files[0])),false);
    corrupt=false;assert.match((await run(target,'restore',url,first)).stdout,/Restored durable art snapshot/);
    for(const file of files)assert.equal(await readFile(resolve(target,file),'utf8'),file);
    assert.equal(existsSync(resolve(target,'.cache/ldraw/.questlog-complete')),false,'must not fake the raw library cache');
  }finally{await new Promise(r=>server?server.close(r):r());await rm(root,{recursive:true,force:true})}
});
test('snapshot is only emitted in Pages artifact, not the offline app or browser-test artifact',async()=>{
  const workflow=await readFile(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
  assert.ok(workflow.indexOf('Recover generated art from last successful Pages deployment')<workflow.indexOf('Build static app'));
  assert.ok(workflow.indexOf('Share the production build and generated browser fixtures')<workflow.indexOf('Preserve generated art for the next cold-cache build'));
  assert.ok(workflow.indexOf('Preserve generated art for the next cold-cache build')<workflow.indexOf('Upload the GitHub Pages artifact'));
  assert.doesNotMatch(workflow,/contents:\s*write/);
  const sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
  assert.doesNotMatch(sw,/_build-cache/);
});
