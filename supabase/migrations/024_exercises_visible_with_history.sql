-- L'athlète garde accès au nom d'un exercice tant qu'il a un historique dessus,
-- même si le coach a supprimé le plan ou la séance qui le contenait.
-- Nécessaire pour la page « Ma progression ». Aucune donnée n'est modifiée.
DROP POLICY IF EXISTS "Les clients voient les exercices de leur historique" ON exercises;

CREATE POLICY "Les clients voient les exercices de leur historique"
  ON exercises FOR SELECT
  USING (
    id IN (
      SELECT ep.exercise_id FROM exercise_performances ep
      WHERE ep.client_id = auth.uid()
    )
  );
