// Configuration Supabase — copiée depuis Finance, Bourse et Menu.
//
// Ces valeurs sont PUBLIQUES par conception : la clé « anon » ne donne aucun
// droit par elle-même, c'est la Row Level Security du projet qui décide de ce
// que chaque utilisateur peut lire. Ne mets JAMAIS ici la clé « service_role »
// ni un jeton GitHub : ce fichier est servi tel quel à tous les visiteurs.

export const PROJECT_REF = "pyduueytagmzsdwtzltu";

export const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;

export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB5ZHV1ZXl0YWdtenNkd3R6bHR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY0NTU0ODcsImV4cCI6MjEwMjAzMTQ4N30.6Fl5gkIDF8Vie2o8IRKWSYCFVpTIRw5LSXVHW5TalQk";

// Nom sous lequel l'état du village est rangé dans la table user_data.
export const APP_NAME = "village";

// Page d'accueil, vers laquelle renvoyer si aucune session valide n'est trouvée.
export const HOME_PATH = "/Home/";

// Exiger que la double authentification ait été franchie (niveau « aal2 »).
// À passer à false uniquement si la 2FA est retirée du compte.
export const REQUIRE_AAL2 = true;
