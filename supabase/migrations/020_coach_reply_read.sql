-- Suivi lu/non-lu des réponses coach (pour la bannière de notification client)
ALTER TABLE exercise_logs
  ADD COLUMN IF NOT EXISTS coach_reply_read BOOLEAN NOT NULL DEFAULT TRUE;
