'use strict';
/* Seapol Automation Helper - zero dependencies, listens on 127.0.0.1 only.
   The browser can only request NAMED actions. Every input is validated and every path
   must stay inside the workspace. Scripts are fixed files in ./scripts. */
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),{spawn}=require('child_process');
const BASE=__dirname,WIN=process.platform==='win32',TEST=process.env.MC_TEST==='1';
const CFG_FILE=process.env.MC_CONFIG||path.join(BASE,'config.json');
const LOG_FILE=path.join(path.dirname(CFG_FILE),'logs','activity.jsonl');
function loadCfg(){let c={};try{c=JSON.parse(fs.readFileSync(CFG_FILE,'utf8'))}catch(e){}
  c.token=c.token||crypto.randomBytes(24).toString('hex');c.port=c.port||8765;
  c.workspace=c.workspace||(WIN?'D:\\Seapol\\Clients':path.join(os.homedir(),'Seapol','Clients'));
  c.backupRoot=c.backupRoot||path.join(path.dirname(c.workspace),'Backups');
  c.restoreRoot=c.restoreRoot||path.join(path.dirname(c.workspace),'Restored');
  c.subfolders=c.subfolders||['Invoices','USD Invoices','BL','Reports','Correspondence'];
  c.keepBackups=c.keepBackups||10;fs.mkdirSync(path.dirname(CFG_FILE),{recursive:true});fs.writeFileSync(CFG_FILE,JSON.stringify(c,null,2));return c}
const C=loadCfg();
const NAME=/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/;
const okName=s=>typeof s==='string'&&NAME.test(s)&&!/[. ]$/.test(s)&&!s.includes('..');
const okFY=s=>{const m=/^(\d{4})-(\d{2})$/.exec(s||'');return !!m&&(+m[1]+1)%100===+m[2]&&+m[1]>=2000&&+m[1]<=2100};
const okBackup=s=>/^\d{4}-\d{2}-\d{2}_\d{4}$/.test(s||'');
const inside=(root,p)=>{const r=path.resolve(root),t=path.resolve(p);return t===r||t.startsWith(r+path.sep)};
C.subfolders=C.subfolders.filter(okName);
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'_'+p(d.getHours())+p(d.getMinutes())};
const curFY=()=>{const d=new Date(),y=d.getFullYear(),s=d.getMonth()>=3?y:y-1;return s+'-'+String((s+1)%100).padStart(2,'0')};
const nextFY=fy=>{const s=+fy.slice(0,4)+1;return s+'-'+String((s+1)%100).padStart(2,'0')};
/* ---------- jobs + activity log ---------- */
const jobs=[];let jid=0;
function log(e){fs.mkdirSync(path.dirname(LOG_FILE),{recursive:true});fs.appendFileSync(LOG_FILE,JSON.stringify(e)+'\n')}
function job(action,detail,fn){const j={id:++jid,action,detail,status:'running',start:Date.now()};jobs.unshift(j);if(jobs.length>50)jobs.pop();
  return Promise.resolve().then(fn).then(r=>{j.status='success';j.result=r;return r},e=>{j.status='failed';j.error=e.message;throw e})
   .finally(()=>{j.ms=Date.now()-j.start;log({id:j.id,time:new Date().toISOString(),action,detail,status:j.status,ms:j.ms,error:j.error||''})})}
/* ---------- script runner (fixed scripts, parameters via environment only) ---------- */
function bat(name,env){return new Promise((res,rej)=>{
  if(!WIN){return rej(new Error('BAT scripts run on Windows only'))}
  const p=spawn(process.env.ComSpec||'cmd.exe',['/d','/c',path.join(BASE,'scripts',name)],{env:{...process.env,...env},windowsHide:true,shell:false});
  let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);p.on('error',rej);
  p.on('close',c=>c===0?res(out.trim().slice(-1500)):rej(new Error('Exit code '+c+' '+out.trim().slice(-400))))})}
const subsArg=()=>C.subfolders.map(s=>'"'+s+'"').join(' ');
async function makeStructure(client,fy){
  if(!okName(client))throw new Error('Invalid client name (letters, numbers, space . _ - only)');
  if(!okFY(fy))throw new Error('Invalid financial year, use format 2026-27');
  const base=path.join(C.workspace,client,'FY '+fy);if(!inside(C.workspace,base))throw new Error('Path outside workspace');
  if(WIN)return bat('create_structure.bat',{MC_ROOT:C.workspace,MC_CLIENT:client,MC_FY:fy,MC_SUBS:subsArg()});
  if(!TEST)throw new Error('BAT scripts run on Windows only');
  fs.mkdirSync(base,{recursive:true});C.subfolders.forEach(s=>fs.mkdirSync(path.join(base,s),{recursive:true}));return 'Created '+base}
const dirs=p=>{try{return fs.readdirSync(p,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name)}catch(e){return[]}};
const clients=()=>dirs(C.workspace).filter(okName).map(c=>({client:c,fys:dirs(path.join(C.workspace,c)).filter(n=>/^FY \d{4}-\d{2}$/.test(n)).map(n=>n.slice(3)).sort()}));
const listBackups=()=>dirs(C.backupRoot).filter(okBackup).sort().reverse();
const TOOLS={explorer:{label:'Workspace folder',run:()=>['explorer.exe',[C.workspace]]},downloads:{label:'Downloads',run:()=>['explorer.exe',['shell:Downloads']]},
 calc:{label:'Calculator',run:()=>['calc.exe',[]]},notepad:{label:'Notepad',run:()=>['notepad.exe',[]]},taskmgr:{label:'Task Manager',run:()=>['taskmgr.exe',[]]},
 snip:{label:'Snipping Tool',run:()=>['snippingtool.exe',[]]},excel:{label:'Excel',run:()=>['cmd.exe',['/d','/c','start','','excel']]},
 snipping:null};delete TOOLS.snipping;
function launch(id){const t=TOOLS[id];if(!t)throw new Error('Unknown tool');if(!WIN)throw new Error('Windows only');
  const [exe,args]=t.run();const p=spawn(exe,args,{detached:true,stdio:'ignore',windowsHide:false});p.unref();return 'Started '+t.label}
/* ---------- http ---------- */
const send=(res,code,obj,origin)=>{res.writeHead(code,{'Content-Type':'application/json','Access-Control-Allow-Origin':origin||'*','Access-Control-Allow-Headers':'X-Token, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Private-Network':'true','Vary':'Origin','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
const body=req=>new Promise((ok,no)=>{let n=0,b=[];req.on('data',d=>{n+=d.length;if(n>25e6){no(new Error('Body too large'));req.destroy()}else b.push(d)});req.on('end',()=>{try{ok(b.length?JSON.parse(Buffer.concat(b).toString()):{})}catch(e){no(new Error('Bad JSON'))}});req.on('error',no)});
const tokOK=t=>{const a=Buffer.from(String(t||'')),b=Buffer.from(C.token);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;const host=(req.headers.host||'').toLowerCase();
  if(host!=='127.0.0.1:'+C.port&&host!=='localhost:'+C.port)return send(res,403,{error:'Bad host'});
  if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':origin||'*','Access-Control-Allow-Headers':'X-Token, Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Private-Network':'true'});return res.end()}
  const u=new URL(req.url,'http://x'),p=u.pathname;
  if(p==='/'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('Seapol Automation Helper is running. Open the hub and use the Automation tab.')}
  if(!p.startsWith('/api/'))return send(res,404,{error:'Not found'},origin);
  if(!tokOK(req.headers['x-token']))return send(res,401,{error:'Invalid token'},origin);
  try{let b={};if(req.method==='POST')b=await body(req);let r;
    if(p==='/api/status')r={ok:true,platform:process.platform,node:process.version,workspace:C.workspace,backupRoot:C.backupRoot,restoreRoot:C.restoreRoot,subfolders:C.subfolders,currentFY:curFY(),nextFY:nextFY(curFY()),running:jobs.filter(j=>j.status==='running').length,tools:Object.keys(TOOLS).map(k=>({id:k,label:TOOLS[k].label}))};
    else if(p==='/api/clients')r={clients:clients()};
    else if(p==='/api/jobs')r={jobs:jobs.slice(0,20).map(j=>({id:j.id,action:j.action,detail:j.detail,status:j.status,ms:j.ms,error:j.error}))};
    else if(p==='/api/log'){let l=[];try{l=fs.readFileSync(LOG_FILE,'utf8').trim().split('\n').filter(Boolean).slice(-200).map(x=>JSON.parse(x)).reverse()}catch(e){}r={log:l}}
    else if(p==='/api/client'&&req.method==='POST')r={message:await job('create_client',b.client+' / FY '+b.fy,()=>makeStructure(b.client,b.fy))};
    else if(p==='/api/clients/bulk'&&req.method==='POST'){const list=(Array.isArray(b.clients)?b.clients:[]).map(s=>String(s).trim()).filter(Boolean).slice(0,200);
      r={message:await job('bulk_create',list.length+' clients / FY '+b.fy,async()=>{let ok=0,bad=[];for(const c of list){try{await makeStructure(c,b.fy);ok++}catch(e){bad.push(c+': '+e.message)}}if(bad.length&&!ok)throw new Error(bad[0]);return 'Created '+ok+' client(s)'+(bad.length?'. Skipped: '+bad.join('; '):'')})}}
    else if(p==='/api/fy/next'&&req.method==='POST'){const fy=b.fy||nextFY(curFY());r={message:await job('create_fy_all','FY '+fy,async()=>{const cs=clients();for(const c of cs)await makeStructure(c.client,fy);return 'FY '+fy+' created for '+cs.length+' client(s)'})}}
    else if(p==='/api/open'&&req.method==='POST'){let t=C.workspace;if(b.client){if(!okName(b.client))throw new Error('Invalid client');t=path.join(t,b.client);if(b.fy){if(!okFY(b.fy))throw new Error('Invalid FY');t=path.join(t,'FY '+b.fy)}}
      if(!inside(C.workspace,t)||!fs.existsSync(t))throw new Error('Folder not found');r={message:await job('open_folder',t,async()=>{if(!WIN)throw new Error('Windows only');const p2=spawn('explorer.exe',[t],{detached:true,stdio:'ignore'});p2.unref();return 'Opened '+t})}}
    else if(p==='/api/backup'&&req.method==='POST'){const dest=path.join(C.backupRoot,stamp());
      r={message:await job('backup',dest,async()=>{fs.mkdirSync(C.backupRoot,{recursive:true});if(!fs.existsSync(C.workspace))throw new Error('Workspace folder does not exist yet');
        if(WIN)await bat('backup.bat',{MC_SRC:C.workspace,MC_DEST:dest});else if(TEST)fs.cpSync(C.workspace,dest,{recursive:true});else throw new Error('BAT scripts run on Windows only');
        const old=listBackups().slice(C.keepBackups);old.forEach(n=>{const d=path.join(C.backupRoot,n);if(inside(C.backupRoot,d)&&okBackup(n))fs.rmSync(d,{recursive:true,force:true})});
        return 'Backup saved to '+dest+(old.length?' (removed '+old.length+' old backup(s))':'')})}}
    else if(p==='/api/backups')r={backups:listBackups(),hub:(()=>{try{return fs.readdirSync(path.join(C.backupRoot,'HubData')).filter(n=>/^hub-[\d_-]+\.json$/.test(n)).sort().reverse()}catch(e){return[]}})()};
    else if(p==='/api/restore'&&req.method==='POST'){if(!okBackup(b.backup)||!listBackups().includes(b.backup))throw new Error('Backup not found');
      const src=path.join(C.backupRoot,b.backup),dest=path.join(C.restoreRoot,b.backup+'_'+Date.now().toString(36));
      r={message:await job('restore',b.backup,async()=>{fs.mkdirSync(C.restoreRoot,{recursive:true});if(WIN)await bat('restore.bat',{MC_SRC:src,MC_DEST:dest});else if(TEST)fs.cpSync(src,dest,{recursive:true});else throw new Error('BAT scripts run on Windows only');return 'Restored to '+dest+' (existing files were not touched)'})}}
    else if(p==='/api/hubdata'&&req.method==='POST'){const d=b.data;if(!d||typeof d!=='object')throw new Error('No data');
      r={message:await job('hub_backup',Object.keys(d).length+' items',async()=>{const dir=path.join(C.backupRoot,'HubData');fs.mkdirSync(dir,{recursive:true});const f=path.join(dir,'hub-'+stamp()+'.json');fs.writeFileSync(f,JSON.stringify(d));return 'Saved '+f})}}
    else if(p.startsWith('/api/hubdata/')){const n=decodeURIComponent(p.slice(13));if(!/^hub-[\d_-]+\.json$/.test(n))throw new Error('Invalid name');r={data:JSON.parse(fs.readFileSync(path.join(C.backupRoot,'HubData',n),'utf8'))}}
    else if(p==='/api/tool'&&req.method==='POST')r={message:await job('tool',String(b.id),async()=>launch(b.id))};
    else return send(res,404,{error:'Unknown action'},origin);
    send(res,200,r,origin)}catch(e){send(res,400,{error:e.message},origin)}});
server.listen(C.port,'127.0.0.1',()=>{console.log('\n Seapol Automation Helper\n --------------------------\n Listening : http://127.0.0.1:'+C.port+'\n Workspace : '+C.workspace+'\n Backups   : '+C.backupRoot+'\n Token     : '+C.token+'\n\n Paste the token into the hub: Automation tab > Connect.\n Keep this window open. Press Ctrl+C to stop.\n')});
