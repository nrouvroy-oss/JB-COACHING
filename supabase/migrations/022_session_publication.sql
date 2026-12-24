-- Publication des séances : le coach prépare en brouillon, puis choisit quand le client voit la séance
-- is_published = false → brouillon (invisible pour le client)
-- is_published = true  → publiée (visible pour le client)
-- Valeur par défaut = publiée : les séances existantes restent visibles, et la version
-- du site déjà en ligne continue de fonctionner comme avant tant que le nouveau code n'est pas déployé.
-- C'est le nouveau code qui crée explicitement les séances en brouillon.
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

-- Le client ne voit plus que les séances publiées.
-- Les exercices de séance héritent de ce blocage (leur règle passe par la table sessions).
DROP POLICY IF EXISTS "Le client voit ses séances" ON sessions;

CREATE POLICY "Le client voit ses séances"
  ON sessions FOR SELECT
  USING (
    is_published
    AND week_id IN (
      SELECT w.id FROM weeks w
      JOIN programs p ON w.program_id = p.id
      WHERE p.client_id = auth.uid()
    )
  );
