CREATE TABLE vacancies (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT NOT NULL,
  location TEXT NOT NULL,
  markets TEXT NOT NULL,
  listing_url TEXT NOT NULL,
  apply_url TEXT NOT NULL,
  posted_at TEXT NOT NULL,
  in_latest_feed INTEGER NOT NULL CHECK (in_latest_feed IN (0, 1))
);

CREATE INDEX vacancies_latest_posted_idx ON vacancies (posted_at DESC, id)
WHERE in_latest_feed = 1;
