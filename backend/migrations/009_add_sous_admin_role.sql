-- Allow sous-admin accounts while preserving all previously supported roles.
BEGIN;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN (
    'admin',
    'sous_admin',
    'chef_projet',
    'ingenieur',
    'conducteur_travaux',
    'maitre_ouvrage',
    'bureau_etude',
    'membre_equipe',
    'user'
  ));

COMMIT;
