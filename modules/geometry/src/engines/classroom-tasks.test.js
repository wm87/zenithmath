import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeImportedTasks } from './classroom-tasks.js';

const task = {
  id: 'task-1',
  title: 'Lineare Funktion',
  prompt: 'Berechne f(2).',
  answer: '4',
  points: 5,
};

test('merges imported tasks while making repeat imports idempotent', () => {
  const current = [{ ...task }];
  const imported = [task, { ...task, id: 'task-2', title: 'Neue Aufgabe' }];
  const merged = mergeImportedTasks(current, imported);

  assert.equal(merged.length, 2);
  assert.equal(merged[0], current[0]);
  assert.equal(mergeImportedTasks(merged, imported).length, 2);
});

test('rejects malformed, conflicting, and over-capacity imports without mutating current tasks', () => {
  const current = [{ ...task }];
  assert.throws(() => mergeImportedTasks(current, [{ ...task, points: 0 }]), /gültiger Aufgaben/);
  assert.throws(() => mergeImportedTasks(current, [{ ...task, answer: 'different' }]), /bereits mit anderem Inhalt/);
  assert.throws(() => mergeImportedTasks(current, Array(101).fill(task)), /gültiger Aufgaben/);
  assert.equal(current.length, 1);
});

test('rejects imports that would exceed the local pool capacity', () => {
  const current = Array.from({ length: 100 }, (_, index) => ({ ...task, id: `existing-${index}` }));
  assert.throws(
    () => mergeImportedTasks(current, [{ ...task, id: 'one-too-many' }]),
    /höchstens 100 Aufgaben/,
  );
  assert.equal(current.length, 100);
});
