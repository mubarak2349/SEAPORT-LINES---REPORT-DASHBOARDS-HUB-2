/* Runs the real BAT scripts in a temp folder and prints PASS/FAIL. Windows only. */
const {spawnSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
if(process.platform!=='win32'){console.log('Run this on Windows.');process.exit(0)}
const t=fs.mkdtempSync(path.join(os.tmpdir(),'mcself-')),R=path.join(t,'Clients'),B=path.join(t,'bk'),X=path.join(t,'rs');let bad=0;
function run(n,env){const r=spawnSync(process.env.ComSpec,['/d','/c',path.join(__dirname,'scripts',n)],{env:{...process.env,...env},encoding:'utf8'});return r.status===0}
function chk(name,ok){console.log((ok?'PASS ':'FAIL ')+name);if(!ok)bad++}
fs.mkdirSync(R,{recursive:true});
chk('create_structure.bat',run('create_structure.bat',{MC_ROOT:R,MC_CLIENT:'Test Client',MC_FY:'2026-27',MC_SUBS:'"Invoices" "USD Invoices" "BL"'})&&fs.existsSync(path.join(R,'Test Client','FY 2026-27','USD Invoices')));
fs.writeFileSync(path.join(R,'Test Client','FY 2026-27','Invoices','a.txt'),'x');
chk('backup.bat',run('backup.bat',{MC_SRC:R,MC_DEST:B})&&fs.existsSync(path.join(B,'Test Client','FY 2026-27','Invoices','a.txt')));
chk('restore.bat',run('restore.bat',{MC_SRC:B,MC_DEST:X})&&fs.existsSync(path.join(X,'Test Client','FY 2026-27','Invoices','a.txt')));
chk('backup.bat rejects missing source',!run('backup.bat',{MC_SRC:path.join(t,'nope'),MC_DEST:B}));
fs.rmSync(t,{recursive:true,force:true});console.log(bad?'\nSome checks FAILED.':'\nAll checks passed.');
