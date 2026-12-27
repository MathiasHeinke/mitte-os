-- Aufgaben bleiben in ihrem bisherigen Format. Das Git-Bundle wird mit dem
-- fachlichen Verlauf gesichert, nie mit privaten Arbeitskopien oder Chats.
CREATE TABLE mitte.vorschlag (
  aufgabe uuid PRIMARY KEY,
  verlauf jsonb NOT NULL CHECK (jsonb_typeof(verlauf->'fassungen')='array'
    AND jsonb_typeof(verlauf->'mitglieder')='array'),
  paket text,
  version integer NOT NULL DEFAULT 1
);
ALTER TABLE mitte.vorschlag ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mitte.vorschlag FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='mitte_staging') THEN
    GRANT SELECT, INSERT, UPDATE ON mitte.vorschlag TO mitte_staging;
    CREATE POLICY anwendungsdienst ON mitte.vorschlag TO mitte_staging USING (true) WITH CHECK (true);
  END IF;
END $$;
