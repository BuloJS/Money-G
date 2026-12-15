// État du village dans Supabase : une ligne de user_data, app = 'village'.
// C'est la seule écriture du village ; mes autres données ne sont jamais modifiées.

import { requete, utilisateur } from "../acces/session.js";
import { APP_NAME } from "../acces/config.js";

export async function enregistrerEtat(etat) {
  const u = utilisateur();
  if (!u?.id) throw new Error("Aucune session : impossible d'enregistrer.");
  await requete("/rest/v1/user_data", {
    methode: "POST",
    entetes: { Prefer: "resolution=merge-duplicates,return=minimal" },
    corps: [{ user_id: u.id, app: APP_NAME, data: etat, updated_at: new Date().toISOString() }],
  });
}
