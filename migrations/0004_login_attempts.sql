-- Додаткове завдання 2: лічильник невдалих входів для пари email + IP.
CREATE TABLE login_attempts (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
