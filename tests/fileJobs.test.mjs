import test from 'node:test';
import assert from 'node:assert/strict';
import { mainBundle, settle } from './helpers/mainBundle.mjs';

const { createFileJobs, createJobGuard } = (await mainBundle(`export * from './src/main/fileJobs';`))();
const deferred = () => { let done, fail; const promise = new Promise((a, b) => { done = a; fail = b; }); return { promise, done, fail }; };

function app(options) {
  const jobs = createFileJobs(options);
  const world = { jobs, answers: [], asked: [], quits: 0, waits: 0, stayed: 0, failures: 0 };
  const guard = createJobGuard({
    jobs,
    ask: question => { world.asked.push(question); return question.buttons.indexOf(world.answers.shift()); },
    quit: () => { assert.equal(guard.mayQuit(), true); world.quits++; },
    onWait: () => { world.waits++; }, onStay: () => { world.stayed++; }, onFailed: () => { world.failures++; }
  });
  world.tryQuit = (...answers) => { world.answers.push(...answers); return guard.mayQuit(); };
  return world;
}

test('without work there is no question', () => {
  const world = app();
  assert.equal(world.tryQuit(), true);
  assert.equal(world.asked.length, 0);
});

test('finish, then quit waits for the work and quits once', async () => {
  const world = app(), work = deferred();
  const job = world.jobs.run('import', () => work.promise);
  assert.equal(world.tryQuit('Finish, then quit'), false);
  assert.match(world.asked[0].message, /importing a video/);
  await settle();
  assert.equal(world.quits, 0);
  work.done(); await job; await settle();
  assert.deepEqual([world.quits, world.stayed, world.failures], [1, 0, 0]);
});

test('an export counts as running until the library has it', async () => {
  const world = app();
  await world.jobs.run('export', async () => world.jobs.handOff('a.mp4'));
  assert.equal(world.jobs.any(), true);
  assert.equal(world.tryQuit('Finish, then quit'), false);
  const taken = world.jobs.claim('a.mp4');
  await settle();
  assert.equal(world.quits, 0);
  taken(true); await settle();
  assert.equal(world.quits, 1);
});

test('an export nobody takes does not block quitting for ever', async () => {
  const world = app({ handOffMs: 20 });
  await world.jobs.run('export', async () => world.jobs.handOff('a.mp4'));
  await settle(60);
  assert.equal(world.jobs.any(), false);
  // But once the library has started, no timer cuts it short.
  await world.jobs.run('export', async () => world.jobs.handOff('b.mp4'));
  const taken = world.jobs.claim('b.mp4');
  await settle(60);
  assert.equal(world.jobs.any(), true);
  taken(true);
  assert.equal(world.jobs.any(), false);
});

test('a crashed window releases finished exports, but not work that is still running', async () => {
  const world = app(), work = deferred();
  const job = world.jobs.run('publish', () => work.promise);
  await world.jobs.run('export', async () => world.jobs.handOff('a.mp4'));
  world.jobs.windowGone();
  assert.deepEqual(world.jobs.kinds(), ['publish']);
  work.done(); await job;
});

test('work that fails while waiting keeps the app open and says so', async () => {
  const world = app(), work = deferred();
  const job = world.jobs.run('publish', () => work.promise).catch(() => {});
  world.tryQuit('Finish, then quit');
  work.fail(new Error('offline')); await job; await settle();
  assert.deepEqual([world.quits, world.stayed, world.failures], [0, 1, 1]);
});

test('a second quit while waiting can keep waiting, give up quitting, or quit now', async () => {
  for (const [answer, now, later] of [['Keep waiting', false, 1], ['Do not quit', false, 0], ['Quit now', true, 0]]) {
    const world = app(), work = deferred();
    const job = world.jobs.run('export', () => work.promise);
    world.tryQuit('Finish, then quit');
    assert.equal(world.tryQuit(answer), now, answer);
    work.done(); await job; await settle();
    // After "Quit now" another question can still keep the app open. The old wait must not close it then.
    assert.equal(world.quits, later, answer);
  }
});

test('cancel leaves the work alone', async () => {
  const world = app(), work = deferred();
  const job = world.jobs.run('export', () => work.promise);
  assert.equal(world.tryQuit('Cancel'), false);
  work.done(); await job; await settle();
  assert.deepEqual([world.quits, world.stayed], [0, 1]);
});

test('cancelling stops the current step, also one that registers late', async () => {
  const { jobs } = app(), work = deferred(), stopped = [];
  let job;
  const run = jobs.run('export', async item => { job = item; item.onCancel(() => stopped.push('first')); item.onCancel(() => stopped.push('second')); await work.promise; });
  jobs.cancelAll();
  assert.equal(job.cancelled(), true);
  job.onCancel(() => stopped.push('late'));
  assert.deepEqual(stopped, ['second', 'late']);
  work.done(); await run;
});
