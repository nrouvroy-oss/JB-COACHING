-- Suivi des nouveautés déjà vues par le coach (bannières "Nouveauté")
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS seen_announcements TEXT[] NOT NULL DEFAULT '{}';
