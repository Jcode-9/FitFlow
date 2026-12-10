import type { SQLiteDatabase } from 'expo-sqlite';
import type { MuscleKey } from './exercise-catalog';

export type EntryMode = 'weight' | 'note';
export type WorkoutSummary = { id: number; name: string; performed_at: string; note: string | null; exercise_count: number; set_count: number; total_volume: number };
export type MuscleTag = { key: MuscleKey; name: string };
export type Exercise = { id: number; name: string; is_custom: number; guide_slug: string | null; primary_muscle: MuscleTag | null; secondary_muscles: MuscleTag[] };
export type WorkoutSet = { id: number; set_number: number; weight: number | null; reps: number };
export type WorkoutDetail = { id: number; name: string; performed_at: string; note: string | null; exercises: { id: number; name: string; guide_slug: string | null; entry_mode: EntryMode; note: string | null; sets: WorkoutSet[] }[] };
export type LastExerciseEntry = { entry_mode: EntryMode; note: string | null; sets: { weight: number | null; reps: number }[] };
export type TemplateExercise = { id?: number; name: string; guide_slug?: string | null; position: number; entry_mode: EntryMode; set_count: number };
export type WorkoutTemplate = { id: number; name: string; exercises: TemplateExercise[] };
export type MuscleWorkload = { key: MuscleKey; name: string; set_equivalents: number };
export type MonthProgress = { workout_count: number; set_count: number; total_volume: number; workout_days: Record<string, number>; muscles: MuscleWorkload[] };
export type MeasurementArea = 'chest' | 'biceps' | 'forearm' | 'waist' | 'glutes' | 'thigh' | 'calf';
export type BodyMeasurement = { area: MeasurementArea; value_cm: number; measured_at: string };

export async function listWorkouts(db: SQLiteDatabase) {
  return db.getAllAsync<WorkoutSummary>(`SELECT w.id, w.name, w.performed_at, w.note, COUNT(DISTINCT we.id) AS exercise_count, COUNT(s.id) AS set_count, COALESCE(SUM(s.weight * s.reps), 0) AS total_volume FROM workouts w LEFT JOIN workout_exercises we ON we.workout_id = w.id LEFT JOIN sets s ON s.workout_exercise_id = we.id GROUP BY w.id ORDER BY w.created_at DESC, w.id DESC`);
}
export async function getMonthProgress(db: SQLiteDatabase, year: number, month: number): Promise<MonthProgress> {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const [summary, days, muscles] = await Promise.all([
    db.getFirstAsync<{ workout_count: number; set_count: number; total_volume: number }>(`SELECT COUNT(DISTINCT w.id) AS workout_count, COUNT(s.id) AS set_count, COALESCE(SUM(s.weight*s.reps),0) AS total_volume FROM workouts w LEFT JOIN workout_exercises we ON we.workout_id=w.id LEFT JOIN sets s ON s.workout_exercise_id=we.id WHERE w.performed_at>=? AND w.performed_at<?`, start, nextMonth),
    db.getAllAsync<{ date: string; count: number }>(`SELECT substr(performed_at,1,10) AS date, COUNT(*) AS count FROM workouts WHERE performed_at>=? AND performed_at<? GROUP BY substr(performed_at,1,10)`, start, nextMonth),
    db.getAllAsync<MuscleWorkload>(`WITH monthly_sets AS (SELECT we.exercise_id,COUNT(s.id) AS set_count FROM workouts w JOIN workout_exercises we ON we.workout_id=w.id JOIN sets s ON s.workout_exercise_id=we.id WHERE w.performed_at>=? AND w.performed_at<? GROUP BY we.exercise_id) SELECT m.key,m.name,COALESCE(SUM(CASE WHEN ms.set_count IS NULL THEN 0 WHEN em.role='primary' THEN ms.set_count ELSE ms.set_count*0.5 END),0) AS set_equivalents FROM muscle_groups m LEFT JOIN exercise_muscles em ON em.muscle_id=m.id LEFT JOIN monthly_sets ms ON ms.exercise_id=em.exercise_id GROUP BY m.id,m.key,m.name ORDER BY m.id`, start, nextMonth),
  ]);
  return { workout_count: summary?.workout_count ?? 0, set_count: summary?.set_count ?? 0, total_volume: summary?.total_volume ?? 0, workout_days: Object.fromEntries(days.map(({ date, count }) => [date, count])), muscles };
}
export async function getLatestBodyMeasurements(db: SQLiteDatabase): Promise<BodyMeasurement[]> {
  return db.getAllAsync<BodyMeasurement>(`SELECT area, value_cm, measured_at FROM body_measurements m WHERE id=(SELECT latest.id FROM body_measurements latest WHERE latest.area=m.area ORDER BY measured_at DESC,id DESC LIMIT 1)`);
}
export async function saveBodyMeasurements(db: SQLiteDatabase, measurements: { area: MeasurementArea; value_cm: number }[]) {
  if (!measurements.length) return;
  const measuredAt = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const measurement of measurements) {
      await db.runAsync('INSERT INTO body_measurements (area,value_cm,measured_at) VALUES (?,?,?)', measurement.area, measurement.value_cm, measuredAt);
    }
  });
}
export async function getEarliestWorkoutMonth(db: SQLiteDatabase): Promise<string | null> {
  const result = await db.getFirstAsync<{ month: string | null }>(`SELECT MIN(substr(performed_at,1,7)) AS month FROM workouts`);
  return result?.month ?? null;
}
export async function getWorkoutsForDate(db: SQLiteDatabase, date: string): Promise<WorkoutSummary[]> {
  return db.getAllAsync<WorkoutSummary>(`SELECT w.id,w.name,w.performed_at,w.note,COUNT(DISTINCT we.id) AS exercise_count,COUNT(s.id) AS set_count,COALESCE(SUM(s.weight*s.reps),0) AS total_volume FROM workouts w LEFT JOIN workout_exercises we ON we.workout_id=w.id LEFT JOIN sets s ON s.workout_exercise_id=we.id WHERE substr(w.performed_at,1,10)=? GROUP BY w.id ORDER BY w.created_at,w.id`, date);
}
export async function getWorkout(db: SQLiteDatabase, id: number): Promise<WorkoutDetail | null> {
  const workout = await db.getFirstAsync<Omit<WorkoutDetail, 'exercises'>>('SELECT id, name, performed_at, note FROM workouts WHERE id = ?', id);
  if (!workout) return null;
  const rows = await db.getAllAsync<{ id: number; exercise_id: number; name: string; guide_slug: string | null; entry_mode: EntryMode; exercise_note: string | null; set_id: number | null; set_number: number | null; weight: number | null; reps: number | null }>(`SELECT we.id, we.exercise_id, e.name, e.guide_slug, we.entry_mode, we.note AS exercise_note, s.id AS set_id, s.set_number, s.weight, s.reps FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id LEFT JOIN sets s ON s.workout_exercise_id = we.id WHERE we.workout_id = ? ORDER BY we.position, s.set_number`, id);
  const grouped = new Map<number, WorkoutDetail['exercises'][number]>();
  for (const row of rows) {
    if (!grouped.has(row.id)) grouped.set(row.id, { id: row.exercise_id, name: row.name, guide_slug: row.guide_slug, entry_mode: row.entry_mode, note: row.exercise_note, sets: [] });
    if (row.set_id !== null && row.set_number !== null && row.reps !== null) grouped.get(row.id)?.sets.push({ id: row.set_id, set_number: row.set_number, weight: row.weight, reps: row.reps });
  }
  return { ...workout, exercises: [...grouped.values()] };
}
export async function getExercises(db: SQLiteDatabase): Promise<Exercise[]> {
  const rows = await db.getAllAsync<Exercise & { muscle_key: MuscleKey | null; muscle_name: string | null; muscle_role: 'primary' | 'secondary' | null }>(`SELECT e.*, m.key AS muscle_key, m.name AS muscle_name, em.role AS muscle_role FROM exercises e LEFT JOIN exercise_muscles em ON em.exercise_id=e.id LEFT JOIN muscle_groups m ON m.id=em.muscle_id WHERE e.is_active=1 OR e.is_custom=1 ORDER BY e.is_custom, e.name`);
  const grouped = new Map<number, Exercise>();
  for (const row of rows) {
    if (!grouped.has(row.id)) grouped.set(row.id, { id: row.id, name: row.name, is_custom: row.is_custom, guide_slug: row.guide_slug, primary_muscle: null, secondary_muscles: [] });
    if (row.muscle_key && row.muscle_name && row.muscle_role) {
      const tag = { key: row.muscle_key, name: row.muscle_name };
      const exercise = grouped.get(row.id)!;
      if (row.muscle_role === 'primary') exercise.primary_muscle = tag; else exercise.secondary_muscles.push(tag);
    }
  }
  return [...grouped.values()];
}
export async function getLastExerciseEntry(db: SQLiteDatabase, exerciseId: number, excludeWorkoutId?: number): Promise<LastExerciseEntry | null> {
  const link = await db.getFirstAsync<{ id: number; entry_mode: EntryMode; note: string | null }>(`SELECT we.id, we.entry_mode, we.note FROM workout_exercises we JOIN workouts w ON w.id=we.workout_id WHERE we.exercise_id=? AND (? IS NULL OR w.id != ?) ORDER BY w.performed_at DESC, w.created_at DESC, w.id DESC LIMIT 1`, exerciseId, excludeWorkoutId ?? null, excludeWorkoutId ?? null);
  if (!link) return null;
  const sets = await db.getAllAsync<{ weight: number | null; reps: number }>('SELECT weight,reps FROM sets WHERE workout_exercise_id=? ORDER BY set_number', link.id);
  return { entry_mode: link.entry_mode, note: link.note, sets };
}

export async function saveWorkout(db: SQLiteDatabase, input: { id?: number; name: string; date: string; note: string; exercises: { id?: number; name: string; entry_mode: EntryMode; note: string; sets: { weight: number | null; reps: number }[] }[] }) {
  await db.withExclusiveTransactionAsync(async (tx) => {
    let workoutId = input.id;
    if (workoutId) {
      await tx.runAsync('UPDATE workouts SET name=?, performed_at=?, note=?, created_at=CURRENT_TIMESTAMP WHERE id=?', input.name, input.date, input.note || null, workoutId);
      await tx.runAsync('DELETE FROM sets WHERE workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id=?)', workoutId);
      await tx.runAsync('DELETE FROM workout_exercises WHERE workout_id=?', workoutId);
    } else {
      const result = await tx.runAsync('INSERT INTO workouts (name,performed_at,note) VALUES (?,?,?)', input.name, input.date, input.note || null);
      workoutId = result.lastInsertRowId;
    }
    for (const [position, exercise] of input.exercises.entries()) {
      let exerciseId = exercise.id;
      if (!exerciseId) {
        await tx.runAsync('INSERT OR IGNORE INTO exercises (name,is_custom) VALUES (?,1)', exercise.name);
        exerciseId = (await tx.getFirstAsync<{ id: number }>('SELECT id FROM exercises WHERE name=?', exercise.name))?.id;
      }
      if (!exerciseId) throw new Error('Nie udało się zapisać ćwiczenia.');
      const link = await tx.runAsync('INSERT INTO workout_exercises (workout_id,exercise_id,position,entry_mode,note) VALUES (?,?,?,?,?)', workoutId, exerciseId, position, exercise.entry_mode, exercise.entry_mode === 'note' ? exercise.note.trim() || null : null);
      for (const [index, set] of exercise.sets.entries()) await tx.runAsync('INSERT INTO sets (workout_exercise_id,set_number,weight,reps) VALUES (?,?,?,?)', link.lastInsertRowId, index + 1, exercise.entry_mode === 'weight' ? set.weight : null, set.reps);
    }
  });
}
export async function deleteWorkout(db: SQLiteDatabase, id: number) {
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM sets WHERE workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id=?)', id);
    await tx.runAsync('DELETE FROM workout_exercises WHERE workout_id=?', id);
    await tx.runAsync('DELETE FROM workouts WHERE id=?', id);
  });
}

export async function listTemplates(db: SQLiteDatabase) {
  return db.getAllAsync<{ id: number; name: string; exercise_count: number }>('SELECT t.id,t.name,COUNT(te.id) AS exercise_count FROM workout_templates t LEFT JOIN workout_template_exercises te ON te.template_id=t.id GROUP BY t.id ORDER BY t.name COLLATE NOCASE');
}
export async function getWorkoutTemplate(db: SQLiteDatabase, id: number): Promise<WorkoutTemplate | null> {
  const template = await db.getFirstAsync<{ id: number; name: string }>('SELECT id,name FROM workout_templates WHERE id=?', id);
  if (!template) return null;
  const exercises = await db.getAllAsync<TemplateExercise>(`SELECT te.exercise_id AS id,e.name,e.guide_slug,te.position,te.entry_mode,te.set_count FROM workout_template_exercises te JOIN exercises e ON e.id=te.exercise_id WHERE te.template_id=? ORDER BY te.position`, id);
  return { ...template, exercises };
}
export async function saveWorkoutTemplate(db: SQLiteDatabase, input: { id?: number; name: string; exercises: TemplateExercise[] }) {
  let savedId: number | undefined;
  await db.withExclusiveTransactionAsync(async (tx) => {
    let templateId = input.id;
    if (templateId) { await tx.runAsync('UPDATE workout_templates SET name=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', input.name.trim(), templateId); await tx.runAsync('DELETE FROM workout_template_exercises WHERE template_id=?', templateId); }
    else { templateId = (await tx.runAsync('INSERT INTO workout_templates (name) VALUES (?)', input.name.trim())).lastInsertRowId; }
    for (const [position, exercise] of input.exercises.entries()) {
      let exerciseId = exercise.id;
      if (!exerciseId) { await tx.runAsync('INSERT OR IGNORE INTO exercises (name,is_custom) VALUES (?,1)', exercise.name); exerciseId = (await tx.getFirstAsync<{ id: number }>('SELECT id FROM exercises WHERE name=?', exercise.name))?.id; }
      if (!exerciseId) throw new Error('Nie udało się dodać ćwiczenia do szablonu.');
      await tx.runAsync('INSERT INTO workout_template_exercises (template_id,exercise_id,position,entry_mode,set_count) VALUES (?,?,?,?,?)', templateId, exerciseId, position, exercise.entry_mode, exercise.set_count);
    }
    savedId = templateId;
  });
  if (!savedId) throw new Error('Nie udało się zapisać szablonu.');
  return savedId;
}
export async function deleteWorkoutTemplate(db: SQLiteDatabase, id: number) {
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM workout_template_exercises WHERE template_id=?', id);
    await tx.runAsync('DELETE FROM workout_templates WHERE id=?', id);
  });
}
