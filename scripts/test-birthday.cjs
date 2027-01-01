
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('birthday event opens only on January 9 and grants and keeps exclusive cosmetics',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'test-new-year.cjs'),'utf8');
 const loaderSource=source.slice(source.indexOf('function loader('),source.indexOf("test('New Year events"));
 const ts=require('typescript');
 const loader=new Function('fs','path','root','require','ts',loaderSource+'\nreturn loader;')(fs,path,root,require,ts);
 const {PGlite}=require('@electric-sql/pglite');
 const db=new PGlite();
 const RealDate=Date;
 let now=RealDate.parse('2027-01-08T00:00:00-04:00');
 global.Date=class extends RealDate{constructor(...a){if(a.length)super(...a);else super(now);}static now(){return now;}};
 try{
  await db.exec("create table users(id uuid primary key,username text,is_owner boolean default false,is_banned boolean default false);");
  for(const f of ['012_new_year.sql','013_new_year_banners_icons.sql'])await db.exec(fs.readFileSync(path.join(root,'migrations',f),'utf8'));
  await db.exec(fs.readFileSync(path.join(root,'migrations/009_personalization.sql'),'utf8').split(';')[0]);
  const owner={id:'00000000-0000-4000-8000-000000000001',username:'spof'};
  const a={id:'00000000-0000-4000-8000-000000000002',username:'alice'};
  await db.query("insert into users(id,username,is_owner) values($1,'spof',true),($2,'alice',false)",[owner.id,a.id]);
  let user=a;
  const sql=async(q,p=[])=>{
   if(q.includes('clock_timestamp()'))q=q.replaceAll('clock_timestamp()',"'"+new RealDate(now).toISOString()+"'::timestamptz");
   return(await db.query(q,p)).rows;
  };
  const load=loader({
   '@/lib/db':{sql},'@/lib/auth':{currentUser:async()=>user},
   '@/lib/http':{
    json:(d,status=200)=>{const r=Response.json(d,{status});r.cookies={set(){}};return r;},
    bad:(error,status=400)=>Response.json({error},{status}),
    assertSameOrigin:()=>null
   }
  });
  const c=load('src/lib/new-year');
  const route=load('src/app/api/new-year/route');
  const e=c.createBirthdayEvent(2027);
  const post=async body=>{const r=await route.POST(new Request('http://localhost/api/new-year',{method:'POST',body:JSON.stringify(body)}));return{status:r.status,data:await r.json()};};
  const get=async()=>await(await route.GET()).json();
  assert.equal(c.activeNewYearEvent(),undefined);
  now=RealDate.parse('2027-01-08T23:59:59-04:00');
  assert.equal((await post({action:'claim-all',year:e.key})).status,403);
  user=owner;assert.equal((await get()).owned.filter(x=>x.startsWith('birthday-')).length,0);
  const before=(await db.query('select * from new_year_equipped where user_id=$1 order by slot',[owner.id])).rows;

  now=RealDate.parse('2027-01-09T00:00:00-04:00');
  assert.equal(c.activeNewYearEvent().kind,'birthday');
  assert.equal((await get()).owned.filter(x=>x.startsWith('birthday-')).length,4);
  assert.deepEqual((await db.query('select * from new_year_equipped where user_id=$1 order by slot',[owner.id])).rows,before);
  user=a;
  const claimed=await post({action:'claim-all',year:e.key});
  assert.equal(claimed.status,200);
  assert.equal(claimed.data.owned.length,4);
  assert.equal((await post({action:'claim',itemId:'ny-2027-crown'})).status,403);

  now=RealDate.parse('2027-01-10T00:00:00-04:00');
  assert.equal(c.activeNewYearEvent(),undefined);
  assert.equal((await post({action:'claim',itemId:e.items[0].id})).status,403);
  const equipped=await post({action:'equip',itemId:e.items[0].id});
  assert.equal(equipped.status,200);
  assert.equal(equipped.data.owned.length,4);
 }finally{global.Date=RealDate;await db.close();}
});
