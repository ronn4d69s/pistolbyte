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
  await run('state.logs=[eventLog(fixture)];changeTransfer(state.logs[0])');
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
