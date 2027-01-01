function isValidTask(task) {
  return task && typeof task.id === 'string' && task.id.length > 0 && task.id.length <= 80 &&
    typeof task.title === 'string' && task.title.trim().length > 0 && task.title.length <= 70 &&
    typeof task.prompt === 'string' && task.prompt.trim().length > 0 && task.prompt.length <= 1000 &&
    typeof task.answer === 'string' && task.answer.trim().length > 0 && task.answer.length <= 200 &&
    Number.isInteger(task.points) && task.points >= 1 && task.points <= 100;
}

function sameTask(left, right) {
  return left.title === right.title && left.prompt === right.prompt &&
    left.answer === right.answer && left.points === right.points;
}

export function mergeImportedTasks(currentTasks, importedTasks) {
  if (!Array.isArray(importedTasks) || importedTasks.length > 100 ||
    importedTasks.some((task) => !isValidTask(task))) {
    throw new Error('Die Datei muss eine Liste gültiger Aufgaben enthalten.');
  }

  const merged = [...currentTasks];
  const byId = new Map(merged.map((task) => [task.id, task]));
  importedTasks.forEach((task) => {
    const existing = byId.get(task.id);
    if (existing) {
      if (!sameTask(existing, task)) {
        throw new Error(`Die Aufgaben-ID „${task.id}“ ist bereits mit anderem Inhalt vorhanden.`);
      }
      return;
    }
    if (merged.length >= 100) {
      throw new Error('Der Aufgabenpool kann höchstens 100 Aufgaben enthalten.');
    }
    const normalized = {
      id: task.id,
      title: task.title.trim(),
      prompt: task.prompt.trim(),
      answer: task.answer.trim(),
      points: task.points,
    };
    merged.push(normalized);
    byId.set(normalized.id, normalized);
  });
  return merged;
}
