const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const DROP=+process.env.DROP_MS||17000,GRACE=30000,MATCH=300000,MAX=16,rooms=new Map(),sessions=new Map();
// [dano, intervalo, alcance, projéteis], na ordem das armas do jogo
let W;const html=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
W=eval(html.match(/const W=(\[\[[\s\S]*?\]\]);/)[1]).map(w=>({dmg:w[1],cd:w[2],range:w[6],n:w[7]}));
const HEAL={med:[75,0],apple:[15,0],pizza:[35,0],drink:[0,50],band:[15,0],burger:[45,0],banana:[20,0],super:[100,0],shield:[0,100],elixir:[5,0],speed:[0,0]};
const ITEMS={med:1,apple:2,pizza:1,drink:1,boom:2,smoke:1,ice:1,party:1,band:3,burger:1,banana:2,super:1,elixir:1,shield:1,speed:1};
const server=http.createServer((q,r)=>{const f={'/':'index.html','/index.html':'index.html','/mp.js':'mp.js'}[q.url.split('?')[0]];
 if(!f){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':(f.endsWith('js')?'text/javascript':'text/html')+';charset=utf-8'});fs.createReadStream(path.join(__dirname,'public',f)).pipe(r)});
const send=(p,m)=>p.ws&&p.ws.readyState===1&&p.ws.send(JSON.stringify(m));
const all=(r,m)=>r.players.forEach(p=>send(p,m));
const lobby=r=>all(r,{t:'room',code:r.code,pub:r.pub,map:r.map,host:r.host,state:r.state,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,on:!!p.ws,score:p.score}))});
const match=(r,p)=>({t:'match',n:r.n,seed:r.seed,map:r.map,dropLeft:Math.max(0,r.fightAt-Date.now()),taken:[...r.taken],me:{x:p.x,z:p.z,placed:p.placed,alive:p.alive,items:p.items}});
function remove(p){const r=p.room;if(!r)return;sessions.delete(p.token);r.players.delete(p.id);p.room=null;
 if(!r.players.size)return rooms.delete(r.code);if(r.host===p.id)r.host=r.players.keys().next().value;lobby(r);check(r)}
function start(r){r.state='match';r.n++;r.seed=crypto.randomInt(1,2**31);r.taken=new Set();r.fightAt=Date.now()+DROP;
 for(const p of r.players.values())Object.assign(p,{playing:true,alive:true,placed:false,x:0,y:40,z:0,r:0,w:-1,hp:100,sh:50,kills:0,items:{...ITEMS},next:0,reg:0,at:Date.now()});
 lobby(r);r.players.forEach(p=>send(p,match(r,p)))}
function check(r){if(r.state!=='match')return;const ps=[...r.players.values()].filter(p=>p.playing),alive=ps.filter(p=>p.alive);
 if(alive.length>1&&Date.now()<r.fightAt+MATCH)return;r.state='lobby';
 const rank=ps.sort((a,b)=>b.alive-a.alive||b.kills-a.kills||b.hp-a.hp);if(rank[0]&&rank[0].alive)rank[0].score++;
 all(r,{t:'end',rank:rank.map(p=>({id:p.id,name:p.name,kills:p.kills,score:p.score}))});lobby(r)}
function damage(r,v,d,by){if(!v.alive)return;const a=Math.min(v.sh,d);v.sh-=a;v.hp=Math.max(0,v.hp-(d-a));
 if(v.hp>0)return;v.alive=false;if(by&&by!==v)by.kills++;all(r,{t:'kill',v:v.id,by:by&&by.id});check(r)}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function handle(ws,m){let p=ws.p;
 if(m.t==='list')return ws.send(JSON.stringify({t:'list',rooms:[...rooms.values()].filter(r=>r.pub&&r.state==='lobby'&&r.players.size<MAX).map(r=>({code:r.code,n:r.players.size,map:r.map}))}));
 if(m.t==='resume'){const s=sessions.get(m.token);if(!s)return ws.send('{"t":"gone"}');clearTimeout(s.timer);if(s.ws&&s.ws!==ws){s.ws.p=null;s.ws.close()}s.ws=ws;ws.p=s;s.at=Date.now();
  send(s,{t:'joined',id:s.id,token:s.token});lobby(s.room);if(s.room.state==='match'&&s.playing)send(s,match(s.room,s));return}
 if(m.t==='create'||m.t==='join'){if(p)remove(p);let r;
  if(m.t==='create'){let code;do code=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');while(rooms.has(code));
   r={code,pub:!!m.pub,map:(m.map|0)&3,state:'lobby',players:new Map(),n:0};rooms.set(code,r)}
  else{r=rooms.get(String(m.code).toUpperCase());const e=!r?'Sala não encontrada':r.state!=='lobby'?'Partida em andamento':r.players.size>=MAX?'Sala cheia':0;if(e)return ws.send(JSON.stringify({t:'error',msg:e}))}
  p=ws.p={ws,id:crypto.randomUUID().slice(0,8),token:crypto.randomUUID(),name:String(m.name||'').replace(/[<>&"]/g,'').slice(0,14)||'Jogador',skin:(m.skin|0)%64,score:0,room:r};
  r.players.set(p.id,p);r.host=r.host||p.id;sessions.set(p.token,p);send(p,{t:'joined',id:p.id,token:p.token});return lobby(r)}
 const r=p&&p.room;if(!r)return;
 if(m.t==='leave'){p.ws=null;ws.p=null;return remove(p)}
 if(m.t==='start'&&r.host===p.id&&r.state==='lobby'){if([...r.players.values()].filter(x=>x.ws).length<2)return send(p,{t:'error',msg:'São necessários 2 jogadores'});return start(r)}
 if(r.state!=='match'||!p.playing||!p.alive)return;const now=Date.now();
 if(m.t==='pos'&&[m.x,m.y,m.z,m.r].every(Number.isFinite)){let x=Math.max(-55,Math.min(55,m.x)),z=Math.max(-55,Math.min(55,m.z));
  if(p.placed){const d=Math.hypot(x-p.x,z-p.z),max=16*Math.min(1,(now-p.at)/1000)+2;if(d>max){x=p.x+(x-p.x)*max/d;z=p.z+(z-p.z)*max/d}}
  return Object.assign(p,{x,z,y:Math.max(0,Math.min(40,m.y)),r:m.r,w:Number.isInteger(m.w)&&W[m.w]?m.w:-1,placed:true,at:now})}
 if(m.t==='loot'&&Number.isInteger(m.i)&&m.i>=0&&m.i<31&&!r.taken.has(m.i)){r.taken.add(m.i);if(m.k in ITEMS)p.items[m.k]++;return all(r,{t:'loot',i:m.i})}
 if(now<r.fightAt)return;
 if(m.t==='shot'){const v=r.players.get(m.to),w=W[p.w];if(!v||v===p||!w||now<p.next||dist(p,v)>w.range+2)return;p.next=now+w.cd*900;
  all(r,{t:'shot',from:p.id,to:v.id,w:p.w});for(let i=0;i<w.n;i++)if(Math.random()<.85)damage(r,v,w.dmg,p);return}
 if(m.t==='item'&&p.items[m.k]>0){p.items[m.k]--;if(HEAL[m.k]){p.hp=Math.min(100,p.hp+HEAL[m.k][0]);p.sh=Math.min(100,p.sh+HEAL[m.k][1]);if(m.k==='elixir')p.reg=now+10000;return}
  const at={x:p.x+Math.sin(p.r)*9,z:p.z+Math.cos(p.r)*9};all(r,{t:'fx',k:m.k,...at});
  for(const v of[...r.players.values()])if(v!==p&&v.playing&&v.alive&&dist(at,v)<7){if(m.k==='boom')damage(r,v,90,p);else send(v,{t:'ice',s:m.k==='ice'?4:2})}}}
const wss=new WebSocketServer({server,maxPayload:2048});
wss.on('connection',ws=>{ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});
 ws.on('message',d=>{try{handle(ws,JSON.parse(d))}catch(e){console.error(e.message)}});
 ws.on('close',()=>{const p=ws.p;if(!p||p.ws!==ws)return;p.ws=null;p.timer=setTimeout(()=>remove(p),GRACE);lobby(p.room)})});
setInterval(()=>wss.clients.forEach(ws=>{if(!ws.alive)return ws.terminate();ws.alive=false;ws.ping()}),10000);
setInterval(()=>{for(const r of rooms.values())if(r.state==='match'){const now=Date.now();
 for(const p of r.players.values())if(p.alive&&p.reg>now)p.hp=Math.min(100,p.hp+.5);
 all(r,{t:'state',p:[...r.players.values()].filter(p=>p.playing).map(p=>[p.id,p.x,p.y,p.z,p.r,p.hp,p.sh,p.kills,p.alive,p.w,p.placed,p.skin,p.name])});check(r)}},66);
server.listen(process.env.PORT||3000,()=>console.log('MemeWars em http://localhost:'+(process.env.PORT||3000)));
