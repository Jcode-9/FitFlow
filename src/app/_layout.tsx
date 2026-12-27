import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppThemeProvider, useAppTheme } from '@/theme/app-theme-provider';
import { EXERCISE_CATALOG, MUSCLES } from '@/data/exercise-catalog';
import { GUIDE_EXERCISES } from '@/data/exercise-guide-catalog';

async function migrateDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((version?.user_version ?? 0) < 1) {
    await db.execAsync(`
      CREATE TABLE exercises (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, is_custom INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE workouts (id INTEGER PRIMARY KEY AUTOINCREMENT, performed_at TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE workout_exercises (id INTEGER PRIMARY KEY AUTOINCREMENT, workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE, exercise_id INTEGER NOT NULL REFERENCES exercises(id), position INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE sets (id INTEGER PRIMARY KEY AUTOINCREMENT, workout_exercise_id INTEGER NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE, set_number INTEGER NOT NULL, weight REAL NOT NULL CHECK(weight >= 0), reps INTEGER NOT NULL CHECK(reps > 0));
      CREATE INDEX workouts_date_idx ON workouts(performed_at DESC);
      INSERT INTO exercises (name) VALUES ('Wyciskanie sztangi leżąc'), ('Przysiad ze sztangą'), ('Martwy ciąg'), ('Wiosłowanie sztangą'), ('Wyciskanie hantli'), ('Podciąganie'), ('Wyciskanie nad głowę'), ('Wykroki');
      PRAGMA user_version = 1;
    `);
  }
  const current = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((current?.user_version ?? 0) < 2) {
    await db.execAsync(`ALTER TABLE workouts ADD COLUMN name TEXT NOT NULL DEFAULT 'Trening siłowy';`);
    await db.runAsync("UPDATE workouts SET name = 'Trening siłowy - ' || substr(performed_at, 9, 2) || '.' || substr(performed_at, 6, 2) || '.' || substr(performed_at, 1, 4)");
    await db.execAsync('PRAGMA user_version = 2;');
  }
  const latest = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((latest?.user_version ?? 0) < 3) {
    await db.execAsync('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    try {
      await db.execAsync(`
        ALTER TABLE workout_exercises ADD COLUMN entry_mode TEXT NOT NULL DEFAULT 'weight' CHECK(entry_mode IN ('weight','note'));
        ALTER TABLE workout_exercises ADD COLUMN note TEXT;
        CREATE TABLE sets_v3 (id INTEGER PRIMARY KEY AUTOINCREMENT, workout_exercise_id INTEGER NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE, set_number INTEGER NOT NULL, weight REAL CHECK(weight IS NULL OR weight >= 0), reps INTEGER NOT NULL CHECK(reps > 0));
        INSERT INTO sets_v3 (id,workout_exercise_id,set_number,weight,reps) SELECT id,workout_exercise_id,set_number,weight,reps FROM sets;
        DROP TABLE sets;
        ALTER TABLE sets_v3 RENAME TO sets;
        CREATE INDEX sets_workout_exercise_idx ON sets(workout_exercise_id,set_number);
        CREATE TABLE muscle_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE);
        CREATE TABLE exercise_muscles (exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE, muscle_id INTEGER NOT NULL REFERENCES muscle_groups(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('primary','secondary')), PRIMARY KEY(exercise_id,muscle_id));
        CREATE UNIQUE INDEX exercise_one_primary_muscle_idx ON exercise_muscles(exercise_id) WHERE role='primary';
        CREATE TABLE workout_templates (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE workout_template_exercises (id INTEGER PRIMARY KEY AUTOINCREMENT, template_id INTEGER NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE, exercise_id INTEGER NOT NULL REFERENCES exercises(id), position INTEGER NOT NULL, entry_mode TEXT NOT NULL CHECK(entry_mode IN ('weight','note')), set_count INTEGER NOT NULL CHECK(set_count > 0), UNIQUE(template_id,exercise_id));
      `);
      const muscleIds = new Map<string, number>();
      for (const muscle of MUSCLES) {
        await db.runAsync('INSERT OR IGNORE INTO muscle_groups (key,name) VALUES (?,?)', muscle.key, muscle.name);
        const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM muscle_groups WHERE key=?', muscle.key);
        if (row) muscleIds.set(muscle.key, row.id);
      }
      for (const item of EXERCISE_CATALOG) {
        await db.runAsync('INSERT OR IGNORE INTO exercises (name,is_custom) VALUES (?,0)', item.name);
        const exercise = await db.getFirstAsync<{ id: number }>('SELECT id FROM exercises WHERE name=?', item.name);
        const primaryId = muscleIds.get(item.primary);
        if (!exercise || !primaryId) throw new Error(`Nie udało się dodać ćwiczenia ${item.name}.`);
        await db.runAsync("INSERT OR IGNORE INTO exercise_muscles (exercise_id,muscle_id,role) VALUES (?,?, 'primary')", exercise.id, primaryId);
        for (const key of item.secondary) {
          const secondaryId = muscleIds.get(key);
          if (secondaryId) await db.runAsync("INSERT OR IGNORE INTO exercise_muscles (exercise_id,muscle_id,role) VALUES (?,?, 'secondary')", exercise.id, secondaryId);
        }
      }
      await db.execAsync('PRAGMA user_version = 3; COMMIT;');
    } catch (error) {
      await db.execAsync('ROLLBACK;');
      throw error;
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON;');
    }
  }
  const afterMuscleCatalog = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterMuscleCatalog?.user_version ?? 0) < 4) {
    await db.execAsync(`
      CREATE TABLE body_measurements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        area TEXT NOT NULL CHECK(area IN ('chest','biceps','forearm','waist','glutes','thigh','calf')),
        value_cm REAL NOT NULL CHECK(value_cm > 0),
        measured_at TEXT NOT NULL
      );
      CREATE INDEX body_measurements_latest_idx ON body_measurements(area, measured_at DESC, id DESC);
      PRAGMA user_version = 4;
    `);
  }
  const afterMeasurements = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterMeasurements?.user_version ?? 0) < 5) {
    await db.execAsync('BEGIN IMMEDIATE;');
    try {
      await db.execAsync(`
        ALTER TABLE exercises ADD COLUMN guide_slug TEXT;
        ALTER TABLE exercises ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;
        CREATE UNIQUE INDEX exercises_guide_slug_idx ON exercises(guide_slug) WHERE guide_slug IS NOT NULL;
        UPDATE exercises SET is_active=0 WHERE is_custom=0;
      `);
      // Reuse the original squat row so existing sessions keep their exercise ID.
      await db.runAsync(`UPDATE exercises SET name=? WHERE name=? AND is_custom=0
        AND NOT EXISTS (SELECT 1 FROM exercises WHERE name=?)`,
        'Przysiad ze sztangą na plecach', 'Przysiad ze sztangą', 'Przysiad ze sztangą na plecach');
      const muscleRows = await db.getAllAsync<{ id: number; key: string }>('SELECT id,key FROM muscle_groups');
      const muscleIds = new Map(muscleRows.map((row) => [row.key, row.id]));
      for (const item of GUIDE_EXERCISES) {
        const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM exercises WHERE name=?', item.name);
        const exerciseId = existing?.id ?? (await db.runAsync('INSERT INTO exercises(name,is_custom,is_active,guide_slug) VALUES (?,0,1,?)', item.name, item.slug)).lastInsertRowId;
        await db.runAsync('UPDATE exercises SET guide_slug=?, is_active=1 WHERE id=?', item.slug, exerciseId);
        // Keep the more specific muscle tags already assigned in FitFlow.
        if (existing) continue;
        if (item.primary) {
          const primaryId = muscleIds.get(item.primary);
          if (!primaryId) throw new Error(`Brak mięśnia ${item.primary}`);
          await db.runAsync("INSERT INTO exercise_muscles(exercise_id,muscle_id,role) VALUES (?,?,'primary')", exerciseId, primaryId);
        }
        for (const key of item.primary ? item.secondary : []) {
          if (key === item.primary) continue;
          const muscleId = muscleIds.get(key);
          if (muscleId) await db.runAsync("INSERT OR IGNORE INTO exercise_muscles(exercise_id,muscle_id,role) VALUES (?,?,'secondary')", exerciseId, muscleId);
        }
      }
      await db.execAsync('PRAGMA user_version = 5; COMMIT;');
    } catch (error) {
      await db.execAsync('ROLLBACK;');
      throw error;
    }
  }
  const afterGuide = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterGuide?.user_version ?? 0) < 6) {
    await db.execAsync(`
      CREATE TABLE ai_suggestion_cache (
        id INTEGER PRIMARY KEY CHECK(id=1),
        snapshot TEXT NOT NULL,
        suggestions TEXT NOT NULL,
        generated_at TEXT NOT NULL
      );
      PRAGMA user_version = 6;
    `);
  }
  const afterSuggestions = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterSuggestions?.user_version ?? 0) < 7) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      PRAGMA user_version = 7;
    `);
  }
  const afterSettings = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterSettings?.user_version ?? 0) < 8) {
    await db.execAsync('ALTER TABLE ai_suggestion_cache ADD COLUMN template_id INTEGER; PRAGMA user_version = 8;');
  }
  const afterTemplateCache = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((afterTemplateCache?.user_version ?? 0) < 9) {
    await db.execAsync(`CREATE TABLE ai_summary_cache (
      id INTEGER PRIMARY KEY CHECK(id=1), snapshot TEXT NOT NULL,
      summary TEXT NOT NULL, generated_at TEXT NOT NULL
    ); PRAGMA user_version = 9;`);
  }
}

function AppNavigation() {
  const { mode, palette } = useAppTheme();
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = { ...base, colors: { ...base.colors, background: palette.background, card: palette.surface, border: palette.border, text: palette.text, primary: palette.accent, notification: palette.danger } };
  return <ThemeProvider value={navigationTheme}>
    <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background }, headerStyle: { backgroundColor: palette.surface }, headerTintColor: palette.text }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="progress-history" options={{ headerShown: true, title: 'Historia treningów' }} />
      <Stack.Screen name="workout/new" options={{ presentation: 'modal', headerShown: true, title: 'Nowy trening' }} />
      <Stack.Screen name="workout/[id]" options={{ headerShown: true, title: 'Szczegóły treningu' }} />
      <Stack.Screen name="templates" options={{ headerShown: true, title: 'Szablony treningów' }} />
      <Stack.Screen name="template-edit" options={{ headerShown: true, title: 'Edytuj szablon' }} />
      <Stack.Screen name="exercise-picker" options={{ presentation: 'modal', headerShown: true, title: 'Wybierz ćwiczenie' }} />
      <Stack.Screen name="template-picker" options={{ presentation: 'modal', headerShown: true, title: 'Wybierz szablon' }} />
      <Stack.Screen name="measurements" options={{ headerShown: true, title: 'Pomiary' }} />
    </Stack>
  </ThemeProvider>;
}

export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}>
    <KeyboardProvider>
      <SQLiteProvider databaseName="fitflow.db" onInit={migrateDatabase}>
        <AppThemeProvider><AppNavigation /></AppThemeProvider>
      </SQLiteProvider>
    </KeyboardProvider>
  </GestureHandlerRootView>;
}
