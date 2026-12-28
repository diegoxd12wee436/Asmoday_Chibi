/* Verify and optionally unpack published PNG textures without executing any JS data chunk. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.argv[2]||path.join(__dirname,'..','publish');
const target=process.argv[3];const expected=JSON.parse(fs.readFileSync(path.join(root,'integrity.json'),'utf8'));
const all={};for(const name of fs.readdirSync(root).filter(x=>/^assets-data-\d+\.js$/.test(x)).sort()){
 const body=fs.readFileSync(path.join(root,name),'utf8').trim();
 const prefix='window.ASMODAY_IMAGE_DATA=Object.assign(window.ASMODAY_IMAGE_DATA||{},';
 if(!body.startsWith(prefix)||!body.endsWith(');'))throw Error('Corrupt chunk '+name);
 Object.assign(all,JSON.parse(body.slice(prefix.length,-2)));
}
const mismatch=[];for(const [name,sha] of Object.entries(expected.sha256)){
 const uri=all[name]||'';if(!uri.startsWith('data:image/png;base64,')){mismatch.push(name);continue;}
 const png=Buffer.from(uri.slice(22),'base64');
 const actual=crypto.createHash('sha256').update(png).digest('hex');
 if(actual!==sha){mismatch.push(name);continue;}
 if(target){fs.mkdirSync(target,{recursive:true});fs.writeFileSync(path.join(target,path.basename(name)),png);}
}
const report={expected:expected.png_count,decoded:Object.keys(all).length,mismatch,valid:mismatch.length===0&&Object.keys(all).length===expected.png_count};
console.log(JSON.stringify(report));if(!report.valid)process.exit(1);
