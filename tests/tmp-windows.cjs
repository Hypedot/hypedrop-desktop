const {app,dialog}=require('electron');const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
const ROOT=process.cwd(),F=require('ffmpeg-static');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hd-'));app.setPath('userData',path.join(dir,'u'));app.setAppPath(ROOT);
const mk=(name,...a)=>{const f=path.join(dir,name);execFileSync(F,['-v','error','-y','-f','lavfi','-i','testsrc2=s=1280x720:r=30:d=12','-f','lavfi','-i','sine=d=12',...a,f]);return f;};
const mp4=mk('a.mp4','-c:v','libx264','-c:a','aac'),webm=mk('a.webm','-c:v','libvpx','-deadline','realtime','-cpu-used','8','-b:v','3M','-c:a','libopus');
let bad=0,lost=[];const warn=console.warn;console.warn=(...a)=>{if(/caption failed/.test(String(a[0])))lost.push(String(a[1]).slice(-300));warn(...a);};
const ok=(n,v,x='')=>{console.log(v?'PASS':'FAIL',n,x);if(!v)bad++;};const size=f=>fs.statSync(f).size;
let asked=0;dialog.showMessageBoxSync=()=>{asked++;return 0;};
setTimeout(()=>{console.log('FAIL timeout');process.exit(1)},240000);let once=0;
const lib=()=>JSON.parse(fs.readFileSync(path.join(dir,'u/clips/library.json'))).length;
app.on('browser-window-created',(_e,w)=>w.webContents.on('did-finish-load',async()=>{if(!w.webContents.getURL().includes('/renderer/index.html')||once++)return;const run=c=>w.webContents.executeJavaScript(c);
 try{
  for(const caption of ['INSANE CLUTCH',"I'm dead",'100% legit','THIS IS A VERY LONG CAPTION THAT USED TO RUN FAR OFF THE PICTURE']){lost=[];const r=await run(`window.electronAPI.exportHypereel(${JSON.stringify({inputPath:mp4,startSec:0,endSec:1,mode:'center',caption})})`);
   fs.mkdirSync(path.join(ROOT,'shots'),{recursive:true});execFileSync(F,['-v','error','-y','-i',r.outputPath,'-frames:v','1','-vf','scale=360:-1',path.join(ROOT,'shots',caption.replace(/\W/g,'_').slice(0,20)+'.png')]);ok('caption '+caption,!lost.length,lost.join());}
  const t=await run(`window.electronAPI.trimClip({inputPath:${JSON.stringify(webm)},startSec:2.5,endSec:4.5})`);let out='';try{execFileSync(F,['-i',t.outputPath],{encoding:'utf8',stdio:'pipe'})}catch(e){out=e.stderr}
  ok('exact WebM trim',/Duration: 00:00:02\.0/.test(out),(out.match(/Duration: [\d:.]+/)||[])[0]);
  const b=fs.readFileSync(webm).toString('base64');
  void run(`(async()=>{const a=window.electronAPI;const id=await a.openCaptureFile();await a.writeCaptureFile(id,Uint8Array.from(atob('${b}'),c=>c.charCodeAt(0)));const r=await a.closeCaptureFile(id);const c=await a.compressVideo({inputPath:r.filePath,outputPath:r.filePath.replace('.webm','.mp4'),duration:12,quality:{height:720,fps:60,bitrateKbps:12000}});await a.saveClip({filePath:c.path,title:'t',durationSec:12,source:'capture',temporary:true})})()`).catch(()=>{});
  setTimeout(()=>{const before=lib();app.on('will-quit',()=>{ok('quit waits for the clip',asked===1&&before===0&&lib()===1,`asked ${asked}, clips ${before} then ${lib()}`);process.exit(bad?1:0)});app.quit();},900);
 }catch(e){console.log('FAIL',e.message);process.exit(1)}}));
require(path.join(ROOT,'out/main/index.js'));
