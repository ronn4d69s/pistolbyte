const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8')
  .replace(/\ninit\(\)\.catch.*$/s, '');

function harness(api, editable = true) {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', hidden: false, textContent: '',
      replaceChildren() {}, querySelectorAll() { return []; }, scrollIntoView() {} });
    return nodes.get(id);
  };
  const window = { pbCanEdit: () => editable, pbApi: api, addEventListener() {} };
  const navigator = { onLine: true };
  const context = vm.createContext({
    window, navigator, document: { getElementById: node, addEventListener() {} },
    setInterval() {}, setTimeout, clearTimeout,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "history-queries.js"), "utf8"), context);
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  run('state=seed();state.ready=true;state.operator="Dummy";state.revisions.R1PR1=3;renderHistory=()=>{};render=()=>{};requestSync=()=>{};');
  return { context, run, node, navigator };
}

function row(id, { status = 'confirmed', transferred_at = null } = {}) {
  return { id, robot_id: 'R1PR1', kind: 'BYTE', occurred_at: '2026-01-01T08:00:00Z',
    before_pistol: '1', after_pistol: '2', status, transferred_at };
}

test('correction opens on the affected robot and leaves the pending record intact', () => {
  const { run, node } = harness(async () => { throw Error('unexpected network call'); });
  run('state.logs=[{id:"pending-id",robot:"R1PR1",type:"byte",status:"pending"}];startCorrectionFromPending(state.logs[0]);');
  assert.equal(run('robot'), 'R1PR1');
  assert.equal(run('mode'), 'correct');
  assert.equal(run('state.logs[0].status'), 'pending');
  assert.match(node('historyStatus').textContent, /separat/);
});

test('transfer action reads back the selected record and uses an optimistic guard', async () => {
  let args;
  const result = row('id1', { transferred_at: '2026-01-02T08:00:00Z' });
  const { run, node, context } = harness(async (query, options) => {
    if (query === 'rpc/pb_set_transferred') { args = JSON.parse(options.body); return 'transferred'; }
    assert.match(query, /id=eq.id1/);
    return [result];
  });
  context.fixture = row('id1');
  await run('transferAvailable=true;state.logs=[eventLog(fixture)];changeTransfer(state.logs[0])');
  assert.deepEqual(args, { event_id: 'id1', transfer: true, expected_transferred_at: null, operator_name: 'Dummy' });
  assert.equal(run('state.logs[0].status'), 'transferred');
  assert.equal(run('state.logs[0].transferredAt'), result.transferred_at);
  assert.match(node('historyStatus').textContent, /Markerat/);
});

test('filtered history uses server predicates and a stable timestamp/ID cursor', async () => {
  const queries = [];
  const { run, node } = harness(async query => {
    queries.push(query);
    return queries.length === 1 ? Array.from({ length: 10 }, (_, index) => row('page-' + index)) : [row('older')];
  });
  node('filter').value = 'untransferred';
  await run('searchHistory()');
  await run('searchHistory(true)');
  assert.match(queries[0], /kind=eq.BYTE&status=eq.confirmed&transferred_at=is.null&limit=10/);
  assert.match(queries[1], /occurred_at.lt.*id.lt.page-9/);
  assert.equal(run('filteredRows.length'), 11);
});

test('older filter requests cannot overwrite the active search', async () => {
  const pending = [];
  const { run, node } = harness(query => new Promise(resolve => pending.push({ query, resolve })));
  node('filter').value = 'pending';
  const first = run('searchHistory()');
  node('filter').value = 'transferred';
  const second = run('searchHistory()');
  pending[1].resolve([row('transferred', { transferred_at: '2026-01-02T08:00:00Z' })]);
  await second;
  pending[0].resolve([row('stale', { status: 'pending' })]);
  await first;
  assert.equal(run('filteredRows[0].id'), 'transferred');
});

test('untransferred count is obtained from the server and stays hidden for guests', async () => {
  const calls = [];
  const api = async query => { calls.push(query); return 105; };
  const member = harness(api);
  const guest = harness(api, false);
  await member.run('refreshUntransferredCount()');
  await guest.run('refreshUntransferredCount()');
  assert.deepEqual(calls, ['rpc/pb_untransferred_count']);
  assert.equal(member.node('untransferredCount').textContent, 'Ej överförda: 105');
  assert.equal(guest.node('untransferredCount').textContent, '');
});

test('outbox accepts different robots and detects the same robot within the persisted queue', () => {
  const { run }=harness(async()=>[]);
  run('state.queue=[{id:"alpha",robot_id:"R1PR1",after_pistol:"20"},{id:"beta",robot_id:"R2PR1",after_pistol:"21"}]');
  assert.equal(run('queuedForRobot(state,"R1PR1").id'),'alpha');
  assert.equal(run('queuedForRobot(state,"R2PR1").id'),'beta');
  assert.equal(run('queuedForRobot(state,"R3PR1")'),undefined);
  assert.equal(run('state.mounted.R1PR1'),'1');
});
test('new clients use old-compatible history columns until the optional clock RPC succeeds', () => {
  const { run }=harness(async()=>[]);
  assert.doesNotMatch(run('eventQuery(true)'),/confirmation_order/);
  run('historyClockAvailable=true');
  assert.match(run('eventQuery(true)'),/received_at,confirmed_at,confirmation_order/);
  assert.doesNotMatch(run('eventQuery(false)'),/confirmation_order|operator_name/);
});
test('an expanded history can rebuild across a burst using keyset boundaries', async () => {
  let calls=0;
  const makePage=first=>Array.from({length:10},(_,n)=>row(String(first-n).padStart(2,'0')));
  const { run, context }=harness(async query=>{
    assert.match(query,/limit=10&or=/);
    return makePage(++calls===1?30:20);
  });
  context.latest=makePage(40);
  context.anchor=row('16');
  const result=await run('rebuildExpandedHistory(latest,eventLog(anchor),true,20)');
  assert.equal(calls,2);
  assert.equal(Array.from(result.older,r=>r.id).join(','),
    Array.from({length:20},(_,i)=>String(30-i)).join(','));
});
test('offline eligibility requires a previously verified, unexpired session', async () => {
  const authSource=fs.readFileSync(path.join(__dirname,'..','auth.js'),'utf8').replace(/key="[^"]+"/,'key="dummy"');
  const nodes=new Map(),events=new Map(),navigator={onLine:false};
  const window={dispatchEvent(){},addEventListener:(event,callback)=>events.set(event,callback)};
  const callback=()=>{};
  let expiry=Math.floor(Date.now()/1000)+100, clock=Date.now();
  const context=vm.createContext({
    window,navigator, Event, encodeURIComponent, clearTimeout:callback,setTimeout:callback,setInterval:callback,
    Date:{now:()=>clock},
    document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}},
    localStorage:{getItem:()=>JSON.stringify({access_token:'dummy',refresh_token:'dummy',expires_at:expiry}),setItem:callback},
    fetch:async()=>({ok:true,json:async()=>({access_token:'dummy',refresh_token:'dummy',expires_at:expiry})}),
  });
  vm.runInContext(authSource,context);
  assert.equal(window.pbCanEdit(),false);
  navigator.onLine=true;
  assert.equal(await window.pbRefreshSession(),true);
  navigator.onLine=false;
  assert.equal(window.pbCanEdit(),true);
  clock+=150000;
  assert.equal(window.pbCanEdit(),false);
});

test('normal exchange follows four actual app handlers before it enters the queue', async () => {
  function element(tagName){
    return {tagName, children:[], textContent:'', value:'', append(child){this.children.push(child);},
      replaceChildren(){this.children=[];}, setAttribute(){}, scrollIntoView(){},
      querySelectorAll(){return[];}, getBoundingClientRect(){return {top:0,bottom:1};}};
  }
  const nodes=new Map(), document={
    getElementById(id){if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id);},
    createElement:element,addEventListener(){},hidden:false,
  };
  const window={pbCanEdit:()=>true,addEventListener(){}};
  const environment=vm.createContext({window,document,navigator:{onLine:true},Event,Date,
    setTimeout,clearTimeout,setInterval(){},requestAnimationFrame(){},crypto:{randomUUID:()=> 'new-event'}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','history-queries.js'),'utf8'),environment);
  vm.runInContext(source,environment);
  const run=code=>vm.runInContext(code,environment);
  run('open=async()=>({});trimCache=async()=>{};load=async()=>({...seed(),ready:true,operator:"Dummy",revisions:{R1PR1:0}});positionOnStartup=()=>{};sync=async()=>{};startRealtime=()=>{};mutate=async update=>{update(state);return true;};');
  await run('init()');
  const walk=node=>[node,...node.children.flatMap(walk)];
  const find=(id,text)=>walk(document.getElementById(id)).find(node=>node.tagName==='button'&&node.textContent===text);
  const robot=find('layout','R1');
  assert.ok(robot);
  robot.onclick();
  find('numbers','20').onclick();
  find('reasons','Stopp').onclick();
  await document.getElementById('save').onclick();
  assert.equal(run('state.queue.length'),1);
  assert.equal(run('state.queue[0].after_pistol'),'20');
  assert.equal(run('state.queue[0].robot_id'),'R1PR1');
});

test('voided exchanges are read back and replaced without changing the mounted state', async () => {
  let args;
  const { run, node, context }=harness(async(query,opts)=>{
    if(query==="rpc/pb_void_event"){args=JSON.parse(opts.body);return "voided";}
    assert.match(query,/id=eq.wrong/);
    return [{...row("wrong"),is_voided:true}];
  });
  context.fixture=row("wrong");
  await run('voidAvailable=true;state.logs=[eventLog(fixture)];voidExchange(state.logs[0],"  Wrong entry  ")');
  assert.deepEqual(args,{event_id:"wrong",operator_name:"Dummy",reason:"Wrong entry"});
  assert.equal(run('state.logs[0].status'),"voided");
  assert.equal(run('state.mounted.R1PR1'),"1");
  assert.match(node("historyStatus").textContent,/annullerats/);
});
test('pending and voided searches keep separate server predicates', async () => {
 const urls=[];
 const { run, node }=harness(async query=>{urls.push(query);return [];});
 run('voidAvailable=true');
 node('filter').value='pending';await run('searchHistory()');
 node('filter').value='voided';await run('searchHistory()');
 assert.match(urls[0],/status=eq.pending&is_voided=eq.false/);
 assert.match(urls[1],/is_voided=eq.true/);
});

test('event delivery retries a lost response with the existing receipt and no second POST', async () => {
  const context=vm.createContext({window:{},encodeURIComponent});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','event-delivery.js'),'utf8'),context);
  const {ensureEventSaved}=context.window.pbEventDelivery;
  const event={id:'E'};
  let saved=false, posts=0;
  const api=async (path,options)=>{
    if(options?.method==='POST'){posts++;saved=true;throw Error('response lost');}
    assert.match(path,/id=eq.E/);
    return saved?[event]:[];
  };
  await assert.rejects(ensureEventSaved(api,event),/response lost/);
  await ensureEventSaved(api,event);
  assert.equal(posts,1);
  await assert.rejects(ensureEventSaved(async (_path,options)=>options?[{id:'wrong'}]:[],event),/bekräfta/);
});

test('a capability response overtaken by login does not leave the void filter hidden', async () => {
  const requests=[];
  const { run, node, context }=harness(async path=>{
    if(path==="rpc/pb_void_version")return new Promise(resolve=>requests.push(resolve));
    if(path==="rpc/pb_history_clock_version")return 1;
    if(path.startsWith("pb_robots"))return Array.from({length:16},(_,i)=>({id:"D"+i,revision:0}));
    if(path==="rpc/pb_untransferred_count")return 0;
    return [];
  });
  node('voidedFilter').hidden=true;
  context.noDelay=()=>{};
  run('setTimeout=noDelay;mutate=async apply=>{apply(state);return true;};');
  const first=run('sync()');
  run('historyEpoch++;');
  requests.shift()(1);
  await first;
  assert.equal(run('voidAvailable'),null);
  const next=run('sync()');
  requests.shift()(1);
  await next;
  assert.equal(node('voidedFilter').hidden,false);
});
test('a transient feature-check error can recover on the next sync', async () => {
  let tries=0;
  const {run,node}=harness(async path=>{
    if(path==="rpc/pb_void_version"){if(++tries===1)throw Error("Temporary network error");return 1;}
    if(path==="rpc/pb_history_clock_version")return 1;
    if(path.startsWith("pb_robots"))return Array.from({length:16},(_,i)=>({id:"D"+i,revision:0}));
    if(path==="rpc/pb_untransferred_count")return 0;
    return [];
  });
  run('mutate=async apply=>{apply(state);return true;};');
  await run('sync()');assert.equal(node('voidedFilter').hidden,true);
  await run('sync()');assert.equal(node('voidedFilter').hidden,false);
});
