-- Додаткове завдання 3: термін виконання (РРРР-ММ-ДД) або NULL.
ALTER TABLE tasks ADD COLUMN dueDate TEXT
  CHECK(dueDate IS NULL OR dueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
