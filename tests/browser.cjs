const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');

const appRoot=path.join(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const robots=['PR1','PR2','TC1','TC2'].flatMap((booth,b)=>[1,2,3,4].map((n,i)=>({id:'R'+n+booth,pistol:String(b*4+i+1),revision:0})));

async function scenario(browser, viewport){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[], names=[], sent=[];
  const demo=robots.map(r=>({...r}));
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    if(location.hostname!=='pistolbyte.test')return;
    localStorage.setItem('pb-auth-v1',JSON.stringify({access_token:'dummy',refresh_token:'dummy'}));
    window.recordedClicks=0;
    document.addEventListener('click',()=>window.recordedClicks++);
    window.WebSocket=class{close(){}send(){}};
  });
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const finish=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':'*'}});
    if(url.hostname==='pistolbyte.test'){
      const file=url.pathname==='/'?'index.html':path.basename(url.pathname);
      const body=file==='manifest.json'?'{}':await fs.readFile(path.join(appRoot,file));
      return route.fulfill({body,contentType:mime[path.extname(file)]});
    }
    if(!url.pathname.startsWith('/auth/v1/')&&!url.pathname.startsWith('/rest/v1/'))return route.abort();
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{
      'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS',
      'access-control-allow-headers':'authorization, apikey, content-type, prefer'}});
    if(url.pathname.startsWith('/auth/v1/'))return finish({access_token:'dummy',refresh_token:'dummy',expires_at:Math.floor(Date.now()/1000)+3600});
    if(url.pathname.endsWith('/pb_robots'))return finish(demo);
    if(url.pathname.endsWith('/pb_history_clock_version'))return finish(1);
    if(url.pathname.endsWith('/pb_untransferred_count'))return finish(sent.length);
    if(url.pathname.endsWith('/pb_events')&&route.request().method()==='POST'){
      const row=route.request().postDataJSON();
      sent.push({...row,status:'confirmed',transferred_at:null});
      demo.find(robot=>robot.id===row.robot_id).pistol=row.after_pistol;
      return finish([{id:row.id}],201);
    }
    if(url.pathname.endsWith('/pb_events')){
      const id=url.searchParams.get('id'), status=url.searchParams.get('status');
      return finish(sent.filter(row=>(!id||id==='eq.'+row.id)&&(!status||status==='eq.'+row.status)));
    }
    return finish({message:'unexpected fixture endpoint'},404);
  });
  await page.goto('https://pistolbyte.test/',{waitUntil:'domcontentloaded'});
  await page.locator('#status').filter({hasText:'Synkroniserad'}).waitFor();
  await page.locator('#operator').fill('Dummy');
  await page.locator('#saveOperator').click();
  await page.locator('#operatorDisplay').filter({hasText:'Dummy'}).waitFor();
  await page.evaluate(()=>{window.recordedClicks=0;});
  for(const [name,click] of [
    ['robot',()=>page.getByRole('button',{name:'R1PR1',exact:true}).click()],
    ['pistol',()=>page.locator('#numbers').getByRole('button',{name:'20',exact:true}).click()],
    ['reason',()=>page.getByRole('button',{name:'Stopp',exact:true}).click()],
    ['save',()=>page.locator('#save').click()],
  ]){await click();names.push(name);}
  await page.locator('#sendStatus').filter({hasText:'Sparat i gemensam databas'}).waitFor();
  const count=await page.evaluate(()=>window.recordedClicks);
  assert.equal(count,4);
  assert.equal(sent.length,1);
  assert.equal(sent[0].robot_id,'R1PR1');
  assert.equal(sent[0].after_pistol,'20');
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await context.close();
  return {viewport,actions:names,clicks:count};
}
async function run(){
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,
    executablePath:process.env.PISTOLBYTE_BROWSER_EXECUTABLE||undefined});
  try{
    return [await scenario(browser,{width:390,height:844}),
      await scenario(browser,{width:1280,height:800})];
  }finally{await browser.close();}
}
if(require.main===module)run().then(results=>console.log(JSON.stringify(results))).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={run};
