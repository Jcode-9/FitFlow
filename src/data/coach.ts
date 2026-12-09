import type { SQLiteDatabase } from 'expo-sqlite';

export type TrainingSignal = {
  date: string;
  exercise: string;
  sets: number;
  bestKg: number | null;
  bestReps: number;
};
export type Suggestion = { title: string; reason: string; action: string };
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

export async function getCachedSuggestions(db: SQLiteDatabase): Promise<{ snapshot: string; suggestions: Suggestion[]; generatedAt: string } | null> {
  const row = await db.getFirstAsync<{ snapshot: string; suggestions: string; generated_at: string }>('SELECT snapshot,suggestions,generated_at FROM ai_suggestion_cache WHERE id=1');
  if (!row) return null;
  try {
    const suggestions: unknown = JSON.parse(row.suggestions);
    if (!Array.isArray(suggestions)) return null;
    return { snapshot: row.snapshot, suggestions: suggestions as Suggestion[], generatedAt: row.generated_at };
  } catch { return null; }
}

export async function saveCachedSuggestions(db: SQLiteDatabase, snapshot: string, suggestions: Suggestion[]) {
  await db.runAsync(`INSERT INTO ai_suggestion_cache(id,snapshot,suggestions,generated_at) VALUES (1,?,?,?)
    ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot,suggestions=excluded.suggestions,generated_at=excluded.generated_at`,
    snapshot, JSON.stringify(suggestions), new Date().toISOString());
}
