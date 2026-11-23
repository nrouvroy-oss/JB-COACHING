-- Ajout de la réponse coach sur les feedbacks d'exercices
ALTER TABLE exercise_logs
  ADD COLUMN IF NOT EXISTS coach_reply TEXT,
  ADD COLUMN IF NOT EXISTS coach_reply_at TIMESTAMPTZ;
