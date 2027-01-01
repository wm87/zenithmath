import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MAX_TASKS = 100;
const MAX_EXAMS = 500;
const MAX_SUBMISSIONS = 10_000;
const MAX_AUDIT_EVENTS = 20_000;

export class ClassroomError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireTeacher(user) {
  if (user?.role !== 'teacher') throw new ClassroomError(403, 'Lehrkraftberechtigung erforderlich.');
}

function requireStudent(user) {
  if (user?.role !== 'student') throw new ClassroomError(403, 'Nur Lernende können Antworten einreichen.');
}

function validateTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length > MAX_TASKS) {
    throw new ClassroomError(400, 'Ein Kursraum darf höchstens 100 Aufgaben enthalten.');
  }
  const ids = new Set();
  return tasks.map((task) => {
    if (!task || typeof task.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(task.id) ||
      ids.has(task.id) || typeof task.title !== 'string' || !task.title.trim() ||
      task.title.length > 70 || typeof task.prompt !== 'string' || !task.prompt.trim() ||
      task.prompt.length > 1000 || typeof task.answer !== 'string' || !task.answer.trim() ||
      task.answer.length > 200 || !Number.isInteger(task.points) || task.points < 1 || task.points > 100) {
      throw new ClassroomError(400, 'Der Kursraum enthält eine ungültige Aufgabe.');
    }
    ids.add(task.id);
    return {
      id: task.id,
      title: task.title.trim(),
      prompt: task.prompt.trim(),
      answer: task.answer.trim(),
      points: task.points,
    };
  });
}

function assertOwner(record, user) {
  requireTeacher(user);
  if (record.owner.sub !== user.id) throw new ClassroomError(403, 'Nur die erstellende Lehrkraft darf diesen Kursraum verwalten.');
}

function examInProgress(exam, timestamp = Date.now()) {
  return exam && !exam.endedAt && timestamp < exam.endsAt;
}

function appendAudit(record, event) {
  if (record.audit.length >= MAX_AUDIT_EVENTS) {
    throw new ClassroomError(409, 'Der Ereignisverlauf hat seine Kapazität erreicht.');
  }
  record.audit.push({ sequence: record.audit.length + 1, ...event });
}

function studentView(record, user, timestamp) {
  const activeExam = examInProgress(record.activeExam, timestamp) ? record.activeExam : null;
  return {
    id: record.id,
    title: record.title,
    revision: record.revision,
    createdAt: record.createdAt,
    tasks: (activeExam ? record.tasks.filter((task) => activeExam.taskIds.includes(task.id)) : [])
      .map(({ answer, ...task }) => task),
    activeExam: record.activeExam ? {
      id: record.activeExam.id,
      startedAt: record.activeExam.startedAt,
      endsAt: record.activeExam.endsAt,
      taskIds: record.activeExam.taskIds,
      endedAt: record.activeExam.endedAt,
    } : null,
    submissions: record.submissions.filter((submission) => submission.userId === user.id),
  };
}

export function createClassroomStore(directory, { now = () => Date.now() } = {}) {
  const storePath = path.resolve(directory);
  const mutationQueues = new Map();
  const ready = mkdir(storePath, { recursive: true });

  function classroomFile(id) {
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      throw new ClassroomError(400, 'Ungültige Kursraum-ID.');
    }
    return path.join(storePath, `${id}.json`);
  }

  async function readRecord(id) {
    await ready;
    try {
      return JSON.parse(await readFile(classroomFile(id), 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') throw new ClassroomError(404, 'Kursraum wurde nicht gefunden.');
      throw error;
    }
  }

  async function writeRecord(record) {
    const destination = classroomFile(record.id);
    const temporary = `${destination}.${randomBytes(8).toString('hex')}.tmp`;
    await writeFile(temporary, JSON.stringify(record), { encoding: 'utf8', flag: 'wx' });
    await rename(temporary, destination);
  }

  async function mutate(id, operation) {
    const previous = mutationQueues.get(id) ?? Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const queued = previous.then(() => gate);
    mutationQueues.set(id, queued);
    await previous;
    try {
      const record = await readRecord(id);
      const result = await operation(record);
      record.revision += 1;
      await writeRecord(record);
      return result;
    } finally {
      release();
      if (mutationQueues.get(id) === queued) mutationQueues.delete(id);
    }
  }

  async function create(user, title) {
    requireTeacher(user);
    if (typeof title !== 'string' || !title.trim() || title.length > 80) {
      throw new ClassroomError(400, 'Der Kursraumtitel muss zwischen 1 und 80 Zeichen lang sein.');
    }
    await ready;
    const id = randomBytes(18).toString('base64url');
    const record = {
      id,
      title: title.trim(),
      owner: { sub: user.id, name: user.name },
      createdAt: new Date(now()).toISOString(),
      revision: 1,
      tasks: [],
      activeExam: null,
      exams: [],
      submissions: [],
      audit: [],
    };
    await writeRecord(record);
    return { id, title: record.title, revision: record.revision, createdAt: record.createdAt };
  }

  async function load(id, user) {
    const record = await readRecord(id);
    if (user?.role === 'teacher') {
      assertOwner(record, user);
      return {
        id: record.id,
        title: record.title,
        revision: record.revision,
        createdAt: record.createdAt,
        tasks: record.tasks,
        activeExam: record.activeExam,
      };
    }
    requireStudent(user);
    return studentView(record, user, now());
  }

  async function setTasks(id, user, tasks) {
    requireTeacher(user);
    const normalized = validateTasks(tasks);
    return mutate(id, (record) => {
      assertOwner(record, user);
      if (examInProgress(record.activeExam, now())) {
        throw new ClassroomError(409, 'Während einer laufenden Prüfung können Aufgaben nicht geändert werden.');
      }
      record.tasks = normalized;
      appendAudit(record, {
        type: 'tasks-updated',
        actorId: user.id,
        at: new Date(now()).toISOString(),
        taskCount: normalized.length,
      });
      return { tasks: record.tasks, revision: record.revision + 1 };
    });
  }

  async function startExam(id, user, { durationMinutes, taskIds }) {
    requireTeacher(user);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 240 ||
      !Array.isArray(taskIds) || taskIds.length === 0 || taskIds.length > MAX_TASKS ||
      taskIds.some((taskId) => typeof taskId !== 'string') || new Set(taskIds).size !== taskIds.length) {
      throw new ClassroomError(400, 'Prüfungsdauer oder Aufgabenauswahl ist ungültig.');
    }
    return mutate(id, (record) => {
      assertOwner(record, user);
      if (examInProgress(record.activeExam, now())) {
        throw new ClassroomError(409, 'In diesem Kursraum läuft bereits eine Prüfung.');
      }
      if (taskIds.some((taskId) => !record.tasks.some((task) => task.id === taskId))) {
        throw new ClassroomError(400, 'Die Prüfung verweist auf eine nicht vorhandene Aufgabe.');
      }
      if (record.exams.length >= MAX_EXAMS) throw new ClassroomError(409, 'Prüfungsverlauf ist voll.');
      const timestamp = now();
      const exam = {
        id: randomBytes(16).toString('base64url'),
        startedAt: timestamp,
        endsAt: timestamp + durationMinutes * 60_000,
        endedAt: null,
        taskIds: [...taskIds],
      };
      record.activeExam = exam;
      record.exams.push(exam);
      appendAudit(record, {
        type: 'exam-started',
        actorId: user.id,
        at: new Date(timestamp).toISOString(),
        examId: exam.id,
        durationMinutes,
        taskIds: [...taskIds],
      });
      return { exam, revision: record.revision + 1 };
    });
  }

  async function submitAnswer(id, user, { examId, taskId, answer }) {
    requireStudent(user);
    if (typeof examId !== 'string' || typeof taskId !== 'string' ||
      typeof answer !== 'string' || answer.trim().length === 0 || answer.length > 200) {
      throw new ClassroomError(400, 'Prüfungs-ID, Aufgabe und eine Antwort mit höchstens 200 Zeichen sind erforderlich.');
    }
    return mutate(id, (record) => {
      const exam = record.exams.find((item) => item.id === examId);
      if (!exam || record.activeExam?.id !== examId || !examInProgress(exam, now())) {
        throw new ClassroomError(409, 'Die Prüfung ist nicht aktiv oder die serverseitige Frist ist abgelaufen.');
      }
      if (!exam.taskIds.includes(taskId)) throw new ClassroomError(403, 'Diese Aufgabe gehört nicht zu dieser Prüfung.');
      if (!record.tasks.some((task) => task.id === taskId)) {
        throw new ClassroomError(404, 'Aufgabe wurde nicht gefunden.');
      }
      if (record.submissions.some((entry) =>
        entry.examId === examId && entry.taskId === taskId && entry.userId === user.id)) {
        throw new ClassroomError(409, 'Für diese Aufgabe wurde bereits eine Antwort eingereicht.');
      }
      if (record.submissions.length >= MAX_SUBMISSIONS) {
        throw new ClassroomError(409, 'Der Kursraum hat die maximale Zahl an Einreichungen erreicht.');
      }
      const timestamp = now();
      const submission = {
        sequence: record.submissions.length + 1,
        examId,
        taskId,
        userId: user.id,
        userName: user.name,
        answer: answer.trim(),
        submittedAt: timestamp,
      };
      record.submissions.push(submission);
      appendAudit(record, {
        type: 'answer-submitted',
        actorId: user.id,
        at: new Date(timestamp).toISOString(),
        examId,
        taskId,
        submissionSequence: submission.sequence,
      });
      return { submission, revision: record.revision + 1 };
    });
  }

  async function endExam(id, user, examId) {
    requireTeacher(user);
    return mutate(id, (record) => {
      assertOwner(record, user);
      const exam = record.exams.find((item) => item.id === examId);
      if (!exam || record.activeExam?.id !== examId || exam.endedAt) {
        throw new ClassroomError(404, 'Aktive Prüfung wurde nicht gefunden.');
      }
      const timestamp = now();
      exam.endedAt = timestamp;
      appendAudit(record, {
        type: 'exam-ended',
        actorId: user.id,
        at: new Date(timestamp).toISOString(),
        examId,
      });
      return { exam, revision: record.revision + 1 };
    });
  }

  async function results(id, user) {
    requireTeacher(user);
    const record = await readRecord(id);
    assertOwner(record, user);
    return {
      id: record.id,
      title: record.title,
      revision: record.revision,
      tasks: record.tasks,
      exams: record.exams,
      submissions: record.submissions,
      audit: record.audit,
    };
  }

  return { create, load, setTasks, startExam, submitAnswer, endExam, results };
}
