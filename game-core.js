/* HUNAN game state, simulation and rules. */
const HunanCore=(function createHunanCore(){
  const Z=[{key:"apartment",door:123,exit:1138},{key:"townhall",door:961,exit:107},{key:"store",door:1764,exit:94},{key:"diner",door:2396,exit:94},{key:null,door:null},{key:"station",door:3522,exit:98}];
  const ITEMS=[{id:"lamp",name:"通常ライト",price:0,desc:"夜の視界を確保する（装備枠不要）"},{id:"glasses",name:"眼鏡",price:5000,desc:"少し離れた住民を観察する"},{id:"mirror",name:"鏡",price:8000,desc:"背後についてくる住民を確認する"},{id:"binoculars",name:"双眼鏡",price:12000,desc:"遠くの住民の行動を観察する"},{id:"recorder",name:"録音機",price:15000,desc:"直前の会話を記録候補に残す"},{id:"camera",name:"カメラ",price:20000,desc:"観察した姿や紙片を記録候補に残す"},{id:"special",name:"特殊ライト",price:30000,desc:"近くの紙の重なりを照らして観察する"}];
  const NAMES=["アオ","ユズ","リク","ナギ","スイ","ハル","トワ","ミオ","レン","セナ","カイ","ノノ","ヒナ","イツキ","ソラ"];
  const HABITS=["朝は駅の時計を見る","商店で品物を眺める","食堂で休憩する","役所の掲示を読む","裏通りを散歩する","アパートに寄る"];
  const SUBJECTS=["朝の空気が好き","静かな場所が落ち着く","紙の手触りが好き","古い時計が好き","散歩が日課","食堂の席がお気に入り"];
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function rand(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296}
  function pick(s,arr){return arr[Math.floor(rand(s)*arr.length)]}
  function newWorld(seed=Date.now(),profile={kind:0,palette:0}){
    const s={version:1,rng:seed>>>0,day:1,sec:0,money:40000,points:0,profile:{...profile},owned:["lamp"],equipped:[],residents:[],memo:[],candidates:[],history:[],lastConversation:null,pending:null,nextSpread:320,elapsed:0,phase:"playing",result:null,nextOriginal:false,deadReason:"",player:{x:123,room:null,roomX:1138},cutDay:0};
    const names=[...NAMES];for(let i=0;i<9;i++){const name=names.splice(Math.floor(rand(s)*names.length),1)[0];const base=i%6;const route=[base,(base+2+(i%2))%6,(base+4)%6,(base+1)%6];s.residents.push({id:i,name,kind:i%3,palette:1+Math.floor(rand(s)*7),habit:HABITS[base],memory:SUBJECTS[(base+i)%6],route,offset:Math.floor(rand(s)*22),x:clamp(250+i*390+(rand(s)-.5)*90,40,3800),room:null,roomX:640,dir:"R",moving:false,status:"human",stock:0,suspicion:0,questions:0,observations:0,contact:0,patchUntil:0,lastChange:0});}
    chooseOriginal(s);return s;
  }
  function chooseOriginal(s){const available=s.residents.filter(n=>n.status==="human"&&n.id!==s.previousOriginal);if(!available.length)return;const n=pick(s,available);n.status="original";s.previousOriginal=n.id;n.stock=99;n.lastChange=s.elapsed;s.nextSpread=s.elapsed+320;s.pending=null;s.nextOriginal=false;}
  function loc(n){return n.room?n.roomX:n.x}
  function playerDist(s,n){return s.player.room===n.room?Math.abs(loc(s.player)-loc(n)):Infinity}
  function nearby(s,range=160){return s.residents.filter(n=>playerDist(s,n)<=range).sort((a,b)=>playerDist(s,a)-playerDist(s,b));}
  function zone(key){return Z.find(z=>z.key===key)}
  function travel(n,target,dt,speed=115){
    let goal;
    if(n.room&&n.room!==target.room){const z=zone(n.room);goal=z.exit;if(Math.abs(n.roomX-goal)<12){n.x=z.door;n.room=null;return;}}
    else if(n.room){goal=clamp(target.pos,45,1235);}
    else if(target.room){const z=zone(target.room);goal=z.door;if(Math.abs(n.x-goal)<12){n.room=target.room;n.roomX=z.exit;return;}}
    else goal=clamp(target.pos,35,3805);
    const k=n.room?"roomX":"x",diff=goal-n[k];n.moving=Math.abs(diff)>3;if(n.moving){n.dir=diff<0?"L":"R";n[k]+=Math.sign(diff)*Math.min(Math.abs(diff),speed*dt);}
  }
  function routine(s,n){const index=Math.floor((s.sec+n.offset)/48)%n.route.length,z=Z[n.route[index]],slot=(s.sec+n.offset)%48;
    return z.key&&slot>22?{room:z.key,pos:clamp(z.exit+(z.exit<640?1:-1)*(230+(n.id%4)*115),65,1215)}:{room:null,pos:z.door===null?2830+n.id*9:clamp(z.door+((n.id%3)-1)*95+75,40,3800)};
  }
  function addCandidate(s,n,type,detail){const key=n.id+"|"+type+"|"+detail;let c=s.candidates.find(q=>q.key===key&&q.day===s.day);if(!c){c={key,id:n.id,name:n.name,type,detail,day:s.day,sec:Math.floor(s.sec)};s.candidates.unshift(c);if(s.candidates.length>80)s.candidates.pop();}return c;}
  function note(s,key,day){const c=s.candidates.find(q=>q.key===key&&q.day===day);if(c&&!s.memo.some(q=>q.key===key&&q.day===day)){s.memo.unshift({...c});return true}return false}
  function observe(s,id,item=""){const n=s.residents[id],range=item==="binoculars"?850:item==="glasses"?420:item==="special"?230:item==="camera"?300:170;if(!n||playerDist(s,n)>range)return {ok:false,text:"対象に近づいてください。"};
    n.observations++;n.suspicion+=n.observations>2?8:3;
    const parts=[n.moving?"一定の方向へ歩いている。":"立ち止まっている。"];
    if(n.status!=="human"){
      if(s.elapsed<n.patchUntil)parts.push("動いた瞬間、紙片の端が一瞬見えた。");
      else if(item==="special")parts.push("紙の奥に、別の紙が重なっているように見える。");
      else if((n.observations+id+s.day)%3===0)parts.push("体の一部の紙が、動きとわずかにずれて見えた。");
      else if(n.status==="original"&&(n.observations+id)%2===0)parts.push("手元の紙を何度も確かめる仕草をした。");
    }else if(item==="special")parts.push("紙の重なりに目立つ変化は見えない。");
    if(n.suspicion>=35)parts.push("こちらに視線を向けた。");
    const msg=parts.join(" ");addCandidate(s,n,item==="camera"?"写真":"観察",msg);return {ok:true,text:msg};
  }
  function talk(s,id,q){const n=s.residents[id];if(!n||playerDist(s,n)>180)return {ok:false,text:"会話できる距離まで近づいてください。"};n.known=true;n.questions++;n.suspicion+=(q==="direct"?19:n.questions>3?9:3);
    let reply=q==="habit"?n.habit+"のが日課だよ。":q==="memory"?n.memory+"なんだ。":q==="direct"?"急にどうしたの？ 変なことを聞くね。":"こんにちは。今日はどう？";
    if(n.status!=="human"&&q==="direct")reply=n.status==="original"?"紙なんて、みんな同じでしょう。":"よく分からない。そういうことは聞かないで。";
    else if(n.status!=="human"&&n.questions%3===0)reply=q==="habit"?"いつも通り。特に何も変わっていないよ。":q==="memory"?"……前と同じだよ。":"こんにちは。今日はどう？";
    if(n.suspicion>=45)reply+=" ……もういいかな。";s.lastConversation={id:n.id,detail:reply};addCandidate(s,n,"会話",reply);return {ok:true,text:reply};
  }
  function useItem(s,id,target){if(!s.owned.includes(id)||(id!=="lamp"&&!s.equipped.includes(id)))return{ok:false,text:"装備していません。"};
    if(id==="lamp")return {ok:true,text:"通常ライトを点灯しました。"};
    if(id==="mirror"){const n=s.residents.filter(n=>n.status!=="human"&&n.suspicion>=35&&playerDist(s,n)<550).sort((a,b)=>playerDist(s,a)-playerDist(s,b))[0];if(n){addCandidate(s,n,"鏡","背後から同じ方向に移動してくる姿を確認した。");return {ok:true,text:n.name+"が背後にいる。"};}return {ok:true,text:"背後に目立った動きはない。"};}
    if(id==="recorder"){const c=s.lastConversation;if(!c)return {ok:false,text:"まだ会話の記録がありません。"};addCandidate(s,s.residents[c.id],"録音",c.detail);return {ok:true,text:"直前の会話を記録候補に追加した。"};}
    return observe(s,target,id);
  }
  function buy(s,id){const item=ITEMS.find(i=>i.id===id);if(!item||s.owned.includes(id)||s.money<item.price||s.phase!=="playing"||s.player.room!=="store")return false;s.money-=item.price;s.owned.push(id);if(s.money<=0)lose(s,"所持金がなくなった。");return true}
  function equip(s,id){if(s.player.room!=="apartment"||!s.owned.includes(id)||id==="lamp")return false;if(s.equipped.includes(id)){s.equipped=s.equipped.filter(x=>x!==id);return true}if(s.equipped.length>=2)return false;s.equipped.push(id);return true}
  function lose(s,reason){s.phase="over";s.deadReason=reason;s.result=null;}
  function finish(s,description,delta=0){if(s.phase!=="playing")return;s.money+=delta;let rent=0;if(s.day%10===0){rent=30000;s.money-=rent;}s.result={description,delta,rent,day:s.day,money:s.money};s.history.unshift({...s.result});s.player={x:123,room:"apartment",roomX:1138};if(s.money<=0){s.phase="over";s.deadReason="所持金がなくなった。";}else s.phase="result";}
  function cut(s,id){const n=s.residents[id];if(s.phase!=="playing"||s.cutDay===s.day||!n||playerDist(s,n)>175)return false;s.cutDay=s.day;
    if(n.status==="original"){for(const p of s.residents){p.status="human";p.stock=0;p.contact=0;p.suspicion=0;p.patchUntil=0;}s.pending=null;s.nextOriginal=true;s.points+=1;finish(s,"役所からの通知：対象は元AI。住民の支配が解除された。",15000);}
    else if(n.status==="controlled"){n.status="human";n.stock=0;n.suspicion=0;n.patchUntil=0;n.contact=0;if(s.pending?.donor===id)s.pending=null;finish(s,"役所からの通知：対象は支配されていた住民。後日、感謝の言葉が届いた。",0);}
    else finish(s,"役所からの通知：対象は一般住民。誤判定の罰金。",-15000);
    return true;
  }
  function nextDay(s){if(s.phase!=="result")return false;s.day++;s.sec=0;s.phase="playing";s.result=null;s.lastConversation=null;s.residents.forEach(n=>{n.suspicion=Math.max(0,n.suspicion-14);n.questions=0;n.observations=0;n.contact=0});if(s.nextOriginal)chooseOriginal(s);return true}
  function startSpread(s){const victims=s.residents.filter(n=>n.status==="human");const donors=s.residents.filter(n=>n.status==="original"||(n.status==="controlled"&&n.stock>0));if(!victims.length||!donors.length)return;const donor=pick(s,donors),ranked=[...victims].sort((a,b)=>(a.room===donor.room?0:500)+Math.abs(a.x-donor.x)-((b.room===donor.room?0:500)+Math.abs(b.x-donor.x))),target=pick(s,ranked.slice(0,3));s.pending={donor:donor.id,target:target.id,contact:0};}
  function advance(s,dt){if(s.phase!=="playing")return;dt=Math.max(0,Math.min(dt,1));s.sec+=dt;s.elapsed+=dt;if(s.sec>=240){s.sec=240;finish(s,"一日が終わった。切断は行われなかった。");return;}
    if(!s.pending&&s.elapsed>=s.nextSpread)startSpread(s);
    for(const n of s.residents){let t=routine(s,n);if(n.status!=="human"&&n.suspicion>=45&&playerDist(s,n)<800)t={room:s.player.room,pos:loc(s.player)};
      if(s.pending?.donor===n.id){const victim=s.residents[s.pending.target];t={room:victim.room,pos:loc(victim)};}
      travel(n,t,dt,s.pending?.donor===n.id?205:n.suspicion>=45&&n.status!=="human"?155:105+n.id*4);
      if(n.status!=="human"&&n.suspicion>=45&&playerDist(s,n)<44){n.contact+=dt;if(n.contact>2.2){lose(s,"紙片を貼り付けられ、支配された。");return;}}else n.contact=Math.max(0,n.contact-dt*1.8);
      n.suspicion=Math.max(0,n.suspicion-dt*.018);
    }
    if(s.pending){const p=s.pending,d=s.residents[p.donor],v=s.residents[p.target];if(v.status!=="human"||d.status==="human"){s.pending=null;s.nextSpread=s.elapsed+50;}else if(d.room===v.room&&Math.abs(loc(d)-loc(v))<48){p.contact+=dt;if(p.contact>=1.1){v.status="controlled";v.stock=d.status==="original"?1:0;if(d.status==="controlled")d.stock--;d.patchUntil=v.patchUntil=s.elapsed+12;v.lastChange=s.elapsed;if(playerDist(s,d)<260)addCandidate(s,d,"目撃",v.name+"のそばで紙片を扱う姿を見た。");s.pending=null;s.nextSpread=s.elapsed+Math.max(75,340-s.residents.filter(n=>n.status==="controlled").length*65);}}else p.contact=0;}
  }
  return {Z,ITEMS,newWorld,nearby,playerDist,observe,talk,useItem,buy,equip,cut,nextDay,advance,note,finish,lose,loc};
})();
