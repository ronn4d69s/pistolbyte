const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');

const appRoot=path.join(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const robots=['PR1','PR2','TC1','TC2'].flatMap((booth,b)=>[1,2,3,4].map((n,i)=>({id:'R'+n+booth,pistol:String(b*4+i+1),revision:0})));

async function scenario(browser, viewport, {assetRoot=appRoot, legacyDb=false, name="candidate", checkPeer=false}={}){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[], names=[], sent=[];
  const demo=robots.map(r=>({...r}));
  page.on('pageerror',error=>errors.push(error.message));
  const initFixture=()=>{
    if(location.hostname!=='pistolbyte.test')return;
    localStorage.setItem('pb-auth-v1',JSON.stringify({access_token:'dummy',refresh_token:'dummy'}));
    window.recordedClicks=0;
    document.addEventListener('click',()=>window.recordedClicks++);
    window.WebSocket=class{close(){}send(){}};
  };
  await page.addInitScript(initFixture);
  const fixtureRoute=async route=>{
    const url=new URL(route.request().url());
    const finish=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}});
    if(url.hostname==='pistolbyte.test'){
      const file=url.pathname==='/'?'index.html':path.basename(url.pathname);
      const body=file==='manifest.json'?'{}':await fs.readFile(path.join(assetRoot,file));
      return route.fulfill({body,contentType:mime[path.extname(file)]});
    }
    if(!url.pathname.startsWith('/auth/v1/')&&!url.pathname.startsWith('/rest/v1/'))return route.abort();
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{
      'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS',
      'access-control-allow-headers':'authorization, apikey, content-type, prefer'}});
    if(url.pathname.startsWith('/auth/v1/'))return finish({access_token:'dummy',refresh_token:'dummy',expires_at:Math.floor(Date.now()/1000)+3600});
    if(url.pathname.endsWith('/pb_robots'))return finish(demo);
    if(url.pathname.endsWith('/pb_history_clock_version')||url.pathname.endsWith('/pb_void_version')){
      return legacyDb?finish({code:'PGRST202'},404):finish(1);
    }
    if(url.pathname.endsWith('/pb_untransferred_count'))return legacyDb?finish({code:'PGRST202'},404):finish(sent.filter(x=>!x.is_voided&&!x.transferred_at).length);
    if(url.pathname.endsWith('/pb_void_event')){
      const event=sent.find(x=>x.id===route.request().postDataJSON().event_id);
      if(!event)return finish('not_exchange');
      event.is_voided=true;
      return finish('voided');
    }
    if(url.pathname.endsWith('/pb_events')&&route.request().method()==='POST'){
      const row=route.request().postDataJSON();
      sent.push({...row,status:'confirmed',transferred_at:null});
      demo.find(robot=>robot.id===row.robot_id).pistol=row.after_pistol;
      return finish([{id:row.id}],201);
    }
    if(url.pathname.endsWith('/pb_events')){
      const id=url.searchParams.get('id'), status=url.searchParams.get('status');
      if(legacyDb&&/is_voided|confirmation_order/.test(url.searchParams.get('select')||''))return finish({code:'42703'},400);
      const valid=url.searchParams.get('is_voided');
      return finish(sent.filter(row=>(!id||id==='eq.'+row.id)&&(!status||status==='eq.'+row.status)&&(!valid||valid==='eq.'+!!row.is_voided)));
    }
    return finish({message:'unexpected fixture endpoint'},404);
  };
  await context.route('**/*',fixtureRoute);
  await page.goto('https://pistolbyte.test/',{waitUntil:'domcontentloaded'});
  await page.locator('#status').filter({hasText:'Synkroniserad'}).waitFor();
  await page.locator('#operator').fill('Dummy');
  await page.locator('#saveOperator').click();
  await page.locator('#operatorDisplay').filter({hasText:'Dummy'}).waitFor();
  let peerContext,peer;
  if(checkPeer){
    peerContext=await browser.newContext({viewport:viewport.width===390?{width:1280,height:800}:{width:390,height:844},serviceWorkers:'block'});
    peer=await peerContext.newPage();
    await peer.addInitScript(initFixture);
    await peerContext.route('**/*',fixtureRoute);
    await peer.goto('https://pistolbyte.test/',{waitUntil:'domcontentloaded'});
    await peer.locator('#status').filter({hasText:'Synkroniserad'}).waitFor();
    await peer.getByRole('button',{name:'R1PR1',exact:true}).getByText('P: 1',{exact:true}).waitFor();
  }
  await page.evaluate(()=>{window.recordedClicks=0;});
  const started=Date.now();
  for(const [name,click] of [
    ['robot',()=>page.getByRole('button',{name:'R1PR1',exact:true}).click()],
    ['pistol',()=>page.locator('#numbers').getByRole('button',{name:'20',exact:true}).click()],
    ['reason',()=>page.getByRole('button',{name:'Stopp',exact:true}).click()],
    ['save',()=>page.locator('#save').click()],
  ]){await click();names.push(name);}
  const inputMs=Date.now()-started;
  await page.locator('#sendStatus').filter({hasText:'Sparat i gemensam databas'}).waitFor();
  if(peer){
    await peer.locator('#refresh').click();
    await peer.getByRole('button',{name:'R1PR1',exact:true}).getByText('P: 20',{exact:true}).waitFor();
    await peerContext.close();
  }
  const count=await page.evaluate(()=>window.recordedClicks);
  assert.equal(count,4);
  assert.equal(sent.length,1);
  assert.equal(sent[0].robot_id,'R1PR1');
  assert.equal(sent[0].after_pistol,'20');
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const accessible=await page.getByRole('button',{name:'R1PR1',exact:true}).ariaSnapshot();
  assert.match(accessible,/button "R1PR1"/);
  if(name==='candidate'&&!legacyDb){
    const robotButton=page.getByRole('button',{name:'R1PR1',exact:true});
    assert.match(await robotButton.getAttribute('aria-describedby'),/^mounted-R1PR1$/);
    const oldButton=page.locator('#history').getByText('Annullera felregistrerat byte',{exact:true});
    await oldButton.click();
    await page.locator('#history').getByLabel('Orsak').fill('Synthetic correction');
    await page.getByRole('button',{name:'Bekräfta annullering'}).click();
    await page.locator('#historyStatus').filter({hasText:'har annullerats'}).waitFor();
    await page.locator('#filter').selectOption('voided');
    await page.locator('#history').getByText('Annullerat',{exact:true}).waitFor();
    await page.locator('#untransferredCount').filter({hasText:'Ej överförda: 0'}).waitFor();
    await page.getByRole('button',{name:'R2PR1',exact:true}).press('Enter');
    const reason=page.getByRole('button',{name:'Stopp',exact:true});
    await reason.press('Enter');
    assert.equal(await reason.getAttribute('aria-pressed'),'true');
    assert.equal(await reason.evaluate(el=>document.activeElement===el),true);
    assert.notEqual(await reason.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  }else if(legacyDb){
    assert.equal(await page.locator('#voidedFilter').getAttribute('hidden'),'');
  }
  await context.close();
  return {name,legacyDb,checkPeer,viewport,actions:names,clicks:count,inputMs};
}
async function run(){
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,
    executablePath:process.env.PISTOLBYTE_BROWSER_EXECUTABLE||undefined});
  try{
    const result=[];
    const baseline=process.env.PISTOLBYTE_BASELINE_DIR;
    for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
      for(let i=0;i<3;i++)result.push(await scenario(browser,viewport,{checkPeer:i===0}));
      if(baseline)for(let i=0;i<3;i++)result.push(await scenario(browser,viewport,{assetRoot:baseline,name:'baseline'}));
      result.push(await scenario(browser,viewport,{legacyDb:true}));
    }
    return result;
  }finally{await browser.close();}
}
if(require.main===module)run().then(results=>console.log(JSON.stringify(results))).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={run};
