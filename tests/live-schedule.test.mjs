import test from 'node:test';
import assert from 'node:assert/strict';
import { liveSchedule } from '../api/liveSchedule.ts';
import { canInstall } from '../api/clientVersion.ts';

function clock(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  return async (ms) => {
    t.mock.timers.tick(ms);
    await Promise.resolve();
  };
}

test('5 s active, 30 s idle, sleep after 5 min, single immediate restart', async (t) => {
  const tick = clock(t);
  let n = 0;
  const task = liveSchedule(
    async () => {
      n++;
    },
    () => true,
  );
  await tick(0);
  for (let i = 0; i < 12; i++) await tick(5000);
  assert.equal(n, 13);
  await tick(29999);
  assert.equal(n, 13);
  await tick(1);
  for (let i = 0; i < 6; i++) await tick(30000);
  assert.equal(n, 20);
  await tick(30000);
  await tick(180000);
  assert.equal(n, 20);
  task.input();
  task.resume();
  task.resume();
  await tick(0);
  assert.equal(n, 21);
  await tick(5000);
  assert.equal(n, 22);
  task.stop();
  task.resume();
  await tick(60000);
  assert.equal(n, 22);
});

test('hidden, disconnected, slow response, strict remount and reactivation', async (t) => {
  const tick = clock(t);
  const calls = [];
  let finish;
  let visible = true;
  const start = () =>
    liveSchedule(
      (signal) =>
        new Promise((resolve) => {
          calls.push(signal);
          finish = resolve;
        }),
      () => visible,
    );
  start().stop();
  const task = start();
  await tick(0);
  task.resume();
  await tick(10000);
  assert.equal(calls.length, 1);
  visible = false;
  task.pause();
  assert.ok(calls[0].aborted);
  await tick(30000);
  visible = true;
  task.resume();
  task.resume();
  finish();
  await Promise.resolve();
  await tick(0);
  assert.equal(calls.length, 2);
  task.stop();
  finish();
  await tick(30000);
  assert.equal(calls.length, 2);
});
test('optional and mandatory versions use numeric comparison', () => {
  assert.ok(canInstall('0.2.4', ''));
  assert.ok(canInstall('0.10.0', '0.9.0'));
  assert.ok(!canInstall('0.2.3', '0.3.0'));
  assert.ok(!canInstall('0.3.1-beta', '0.3.0'));
});
