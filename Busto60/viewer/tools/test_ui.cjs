const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const published=process.env.PUBLISH==='1';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||chromium.executablePath(),args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',...(published?[]:['--allow-file-access-from-files'])]});
 const page=await browser.newPage({viewport:{width:900,height:850},offline:true});const nonLocal=[];page.on('request',r=>{if(/^https?:/.test(r.url()))nonLocal.push(r.url());});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('file://'+path.resolve(__dirname,published?'../publish/index.html':'../index.html'));await page.waitForFunction(()=>window.Asmoday&&window.Asmoday.ready,null,{timeout:45000});await page.evaluate(()=>Asmoday.stop());
 const times={idle:[0,1,2.11,2.205,2.26,2.32],waving:[0,.18,.36,.61,1.00,1.40],jumping:[0,.18,.38,.61,.95,1.16],failed:[0,.2,.49,.85,1.42,2.15],waiting:[0,.23,.70,1.1,1.58,2.35],running:[0,.19,.56,.96,1.4,2.1],review:[0,.21,.51,.95,1.48,1.9],'running-right':[0,.04,.16,.28,.39,.68],'running-left':[0,.04,.16,.28,.39,.68],look:[0,.15,.62,1.3,2.4,3.6,4.65]};
 const rows={};for(let state of Object.keys(times)){
  let has=await page.evaluate(s=>s==='look'?(!!ASMODAY_MANIFEST.rows['look-row-9']&&!!ASMODAY_MANIFEST.rows['look-row-10']):!!ASMODAY_MANIFEST.rows[s],state);if(!has)continue;
  rows[state]=[];
  for(let t of times[state]){
   const png=await page.evaluate(({state,t})=>{Asmoday.render(state,t,true);return document.getElementById('pet').toDataURL().split(',')[1]},{state,t});
   let dest=path.resolve(__dirname,'../../qa/standalone-stills',state+'-'+String(t).replace('.','_')+'.png');fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,Buffer.from(png,'base64'));rows[state].push(path.relative(path.resolve(__dirname,'../../qa'),dest));
  }
 }
 // Actual requestAnimationFrame cadence over wall-clock in cloud; render loop can vary by display/CPU.
 const frames=await page.evaluate(()=>new Promise(resolve=>{let times=[],start=performance.now();function loop(t){Asmoday.render('idle',(t-start)/1000,false);times.push(t);if(t-start<2500)requestAnimationFrame(loop);else resolve(times);};requestAnimationFrame(loop);}));
 let d=frames.slice(1).map((x,i)=>x-frames[i]).sort((a,b)=>a-b);
 await page.click('button[data-state=idle]');await page.screenshot({path:path.resolve(__dirname,'../../qa/standalone-ui.png')});await browser.close();
 const report={errors,offline:true,published,nonLocalRequests:nonLocal,requested_modes:Object.keys(rows),raf_callbacks:frames.length,raf_window_ms:frames.at(-1)-frames[0],raf_p95_ms:d[Math.floor(.95*d.length)],stills:rows};
 fs.writeFileSync(path.resolve(__dirname,'../../qa/standalone-ui-test.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,stills:undefined}));
})().catch(e=>{console.error(e);process.exit(1)});
