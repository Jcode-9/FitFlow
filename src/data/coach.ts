import type { SQLiteDatabase } from 'expo-sqlite';

export type TrainingSignal = {
  date: string;
  exercise: string;
  sets: number;
  bestKg: number | null;
  bestReps: number;
};
export type SuggestedTemplate = { name: string; exercises: { name: string; sets: number }[] };
export type CoachPlan = { template: SuggestedTemplate; reason: string };
export type TrainingSummary = { overview: string; strengths: string[]; nextSteps: string[] };
type SignalRow = { performed_at: string; name: string; set_count: number; best_kg: number | null; best_reps: number };

export async function getTrainingSignals(db: SQLiteDatabase): Promise<TrainingSignal[]> {
  const rows = await db.getAllAsync<SignalRow>(`
    SELECT w.performed_at, e.name, COUNT(s.id) AS set_count,
      MAX(CASE WHEN we.entry_mode='weight' THEN s.weight END) AS best_kg,
      MAX(s.reps) AS best_reps
    FROM workouts w
    JOIN workout_exercises we ON we.workout_id=w.id
    JOIN exercises e ON e.id=we.exercise_id
    JOIN sets s ON s.workout_exercise_id=we.id
    WHERE w.id IN (SELECT id FROM workouts ORDER BY performed_at DESC,id DESC LIMIT 8)
    GROUP BY we.id
    ORDER BY w.performed_at DESC,w.id DESC,we.position
    LIMIT 48
  `);
  return rows.map((row) => ({
    date: row.performed_at,
    exercise: row.name.slice(0, 60),
    sets: row.set_count,
    bestKg: row.best_kg,
    bestReps: row.best_reps,
  }));
}

export async function getCachedSuggestions(db: SQLiteDatabase): Promise<{ snapshot: string; plan: CoachPlan; generatedAt: string; templateId: number | null } | null> {
  const row = await db.getFirstAsync<{ snapshot: string; suggestions: string; generated_at: string; template_id: number | null }>('SELECT snapshot,suggestions,generated_at,template_id FROM ai_suggestion_cache WHERE id=1');
  if (!row) return null;
  try {
    const plan: unknown = JSON.parse(row.suggestions);
    if (!plan || typeof plan !== 'object' || !('template' in plan)) return null;
    return { snapshot: row.snapshot, plan: plan as CoachPlan, generatedAt: row.generated_at, templateId: row.template_id };
  } catch { return null; }
}

export async function saveCachedSuggestions(db: SQLiteDatabase, snapshot: string, plan: CoachPlan) {
  await db.runAsync(`INSERT INTO ai_suggestion_cache(id,snapshot,suggestions,generated_at,template_id) VALUES (1,?,?,?,NULL)
    ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot,suggestions=excluded.suggestions,generated_at=excluded.generated_at,template_id=NULL`,
    snapshot, JSON.stringify(plan), new Date().toISOString());
}
export async function getCachedSummary(db: SQLiteDatabase): Promise<{ snapshot: string; summary: TrainingSummary; generatedAt: string } | null> {
  const row = await db.getFirstAsync<{ snapshot: string; summary: string; generated_at: string }>('SELECT snapshot,summary,generated_at FROM ai_summary_cache WHERE id=1');
  if (!row) return null;
  try { return { snapshot: row.snapshot, summary: JSON.parse(row.summary) as TrainingSummary, generatedAt: row.generated_at }; }
  catch { return null; }
}
export async function saveCachedSummary(db: SQLiteDatabase, snapshot: string, summary: TrainingSummary) {
  await db.runAsync(`INSERT INTO ai_summary_cache(id,snapshot,summary,generated_at) VALUES (1,?,?,?)
    ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot,summary=excluded.summary,generated_at=excluded.generated_at`,
    snapshot, JSON.stringify(summary), new Date().toISOString());
}
export async function setCachedTemplateId(db: SQLiteDatabase, id: number) {
  await db.runAsync('UPDATE ai_suggestion_cache SET template_id=? WHERE id=1', id);
}
