import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ClassroomError, createClassroomStore } from './classroom-store.mjs';

const teacher = { id: 'teacher-1', name: 'Lehrkraft', role: 'teacher' };
const student = { id: 'student-1', name: 'Lernende', role: 'student' };
const task = { id: 'linear-1', title: 'Lineare Funktion', prompt: 'Löse 2x = 8.', answer: '4', points: 5 };

async function setup(t, options) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'matrixpro-classroom-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return createClassroomStore(directory, options);
}

async function createReadyRoom(store) {
  const room = await store.create(teacher, 'Mathematik');
  await store.setTasks(room.id, teacher, [task]);
  return room;
}

test('student views never receive answer keys and teacher ownership is enforced', async (t) => {
  const store = await setup(t);
  const room = await createReadyRoom(store);

  const learnerView = await store.load(room.id, student);
  assert.deepEqual(learnerView.tasks, []);
  await assert.rejects(store.setTasks(room.id, student, [task]), (error) =>
    error instanceof ClassroomError && error.status === 403);
  await assert.rejects(store.load(room.id, { ...teacher, id: 'other-teacher' }), (error) =>
    error instanceof ClassroomError && error.status === 403);
});

test('exam deadlines, single submission, and append-only audit use server time', async (t) => {
  let timestamp = 1_800_000_000_000;
  const store = await setup(t, { now: () => timestamp });
  const room = await createReadyRoom(store);
  const { exam } = await store.startExam(room.id, teacher, {
    durationMinutes: 5,
    taskIds: [task.id],
  });

  const studentView = await store.load(room.id, student);
  assert.equal(studentView.tasks[0].answer, undefined);
  assert.equal(studentView.activeExam.endsAt, timestamp + 5 * 60_000);

  const submissions = await Promise.allSettled([
    store.submitAnswer(room.id, student, { examId: exam.id, taskId: task.id, answer: '4' }),
    store.submitAnswer(room.id, student, { examId: exam.id, taskId: task.id, answer: '4' }),
  ]);
  assert.equal(submissions.filter((entry) => entry.status === 'fulfilled').length, 1);
  assert.equal(submissions.filter((entry) => entry.status === 'rejected' && entry.reason.status === 409).length, 1);

  const results = await store.results(room.id, teacher);
  assert.equal(results.submissions.length, 1);
  assert.deepEqual(results.audit.map((entry) => entry.type), [
    'tasks-updated',
    'exam-started',
    'answer-submitted',
  ]);

  timestamp += 5 * 60_000;
  await assert.rejects(
    store.submitAnswer(room.id, { ...student, id: 'student-2' }, {
      examId: exam.id,
      taskId: task.id,
      answer: '4',
    }),
    (error) => error instanceof ClassroomError && error.status === 409,
  );
});

test('exam and task validation rejects unauthorized or invalid records', async (t) => {
  const store = await setup(t);
  const room = await createReadyRoom(store);

  await assert.rejects(store.create(student, 'Kein Lehrkraftkonto'), (error) =>
    error instanceof ClassroomError && error.status === 403);
  await assert.rejects(store.setTasks(room.id, teacher, [{ ...task, id: 'bad/id' }]), (error) =>
    error instanceof ClassroomError && error.status === 400);
  await assert.rejects(store.startExam(room.id, teacher, {
    durationMinutes: 4,
    taskIds: [task.id],
  }), (error) => error instanceof ClassroomError && error.status === 400);
  await assert.rejects(store.startExam(room.id, teacher, {
    durationMinutes: 30,
    taskIds: ['missing-task'],
  }), (error) => error instanceof ClassroomError && error.status === 400);
});
