/* Native timestamps, one genuine shader render for every video frame. */
const { chromium }=require('playwright');
const child=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'), out=process.argv[2]||path.join(root,'../final/Asmoday_Chibi_Busto_60fps.mp4');const prefix=process.env.QA_PREFIX||'standalone';const mode=process.env.MODE||'demo';const published=process.env.PUBLISH==='1';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||chromium.executablePath(),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',...(published?[]:['--allow-file-access-from-files'])]});
 const page=await browser.newPage({viewport:{width:576,height:624},offline:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 await page.goto('file://'+path.join(root,published?'publish/index.html':'index.html'));await page.waitForFunction(()=>window.Asmoday&&window.Asmoday.ready,null,{timeout:90000});
 await page.evaluate(()=>{window.Asmoday.stop();const c=document.getElementById("pet");c.width=576;c.height=624;});
 const duration=Number(process.env.DURATION)||await page.evaluate(()=>window.Asmoday.demoDuration), fps=60,n=Math.round(duration*fps);
 const w=576,h=624;const enc=child.spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','png','-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:['pipe','ignore','inherit']});
 const hashes=new Set();let repeated=0,last=null;let started=Date.now();
 for(let i=0;i<n;i+=10){
   const list=await page.evaluate(({start,end,fps,mode})=>{let data=[];const c=document.getElementById('pet');for(let j=start;j<end;j++){window.Asmoday.render(mode,j/fps,true);data.push(c.toDataURL('image/png').split(',')[1]);}return data;},{start:i,end:Math.min(i+10,n),fps,mode});
   for(let x of list){const buf=Buffer.from(x,'base64');let hash=crypto.createHash('sha256').update(buf).digest('hex');hashes.add(hash);if(hash===last)repeated++;last=hash;if(!enc.stdin.write(buf))await new Promise(r=>enc.stdin.once('drain',r));}
   if(i%120===0)console.log(i,'/',n,'frames',((Date.now()-started)/1000).toFixed(1),'s');
 }
 enc.stdin.end();const code=await new Promise(r=>enc.on('close',r));if(code!==0)throw Error('ffmpeg '+code);
 // Test offline controls and pointer. Capture representative UI and frames for QA.
 const still=await page.evaluate(()=>{window.Asmoday.render('waving',.65,true);return document.getElementById('pet').toDataURL('image/png').split(',')[1];});
 fs.writeFileSync(path.join(root,'../qa/'+prefix+'-wave.png'),Buffer.from(still,'base64'));
 let label=null;if(await page.locator('button[data-state=look]').count()){await page.click('button[data-state=look]');label=await page.locator('#cap').textContent();}await page.screenshot({path:path.join(root,'../qa/'+prefix+'-ui.png')});
 const rep={mode,published,offline:true,rendered:n,unique:hashes.size,consecutive_duplicates:repeated,fps,width:w,height:h,duration:n/fps,no_audio:true,page_errors:errors,offline_look_button_caption:label,elapsed_s:(Date.now()-started)/1000};
 fs.writeFileSync(path.join(root,'../qa/'+prefix+'-60fps-report.json'),JSON.stringify(rep,null,2));console.log(JSON.stringify(rep));await browser.close();if(errors.length||hashes.size<n*.95||repeated>n*.02)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
