-- Suivi de la performance de l'athlète (charge soulevée) et notes personnelles
-- Migration purement additive : aucune donnée existante n'est modifiée.

-- 1) Charge conseillée par le coach pour un exercice d'une séance (facultatif)
ALTER TABLE session_exercises
  ADD COLUMN IF NOT EXISTS target_weight_kg NUMERIC(6,2);

-- 2) Ce que l'athlète a réellement fait : une ligne par exercice et par séance.
--    Rattachée à l'exercice (et non à la ligne de séance) pour suivre la progression
--    d'un même exercice d'une séance à l'autre et d'un plan à l'autre.
CREATE TABLE IF NOT EXISTS exercise_performances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  -- SET NULL : si le coach supprime un plan, l'historique de l'athlète est conservé
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  weight_kg NUMERIC(6,2) NOT NULL CHECK (weight_kg > 0),
  reps INTEGER CHECK (reps IS NULL OR reps > 0),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(client_id, session_id, exercise_id)
);

CREATE INDEX IF NOT EXISTS exercise_performances_history_idx
  ON exercise_performances (client_id, exercise_id, performed_at DESC);

ALTER TABLE exercise_performances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Le client gère ses performances"
  ON exercise_performances FOR ALL
  USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());

CREATE POLICY "Le coach voit les performances de ses clients"
  ON exercise_performances FOR SELECT
  USING (
    client_id IN (
      SELECT p.client_id FROM programs p WHERE p.coach_id = auth.uid()
    )
  );

-- 3) Note personnelle de l'athlète sur un exercice (réglages, sensations...).
--    Une seule note par exercice, retrouvée à chaque séance. Privée : le coach ne la voit pas.
CREATE TABLE IF NOT EXISTS exercise_notes (
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, exercise_id)
);

ALTER TABLE exercise_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Le client gère ses notes d'exercice"
  ON exercise_notes FOR ALL
  USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());
