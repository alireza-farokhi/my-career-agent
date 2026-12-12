CREATE TABLE candidate_profiles (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  experience TEXT NOT NULL,
  skills TEXT NOT NULL,
  role TEXT NOT NULL,
  markets TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE candidate_saved_vacancies (
  user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  vacancy_id TEXT NOT NULL REFERENCES vacancies(id),
  status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'applied')),
  saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, vacancy_id)
);
