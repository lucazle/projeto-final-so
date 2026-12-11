CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false
);

INSERT INTO tasks (title, done) VALUES
  ('Estudar Docker Compose', true),
  ('Configurar o pipeline', false),
  ('Preparar a apresentação', false);