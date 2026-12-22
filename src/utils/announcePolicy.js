/** Au-delà de cette fenêtre, un match déjà terminé importé pour la première fois ne déclenche pas d'annonces. */
export const ANNOUNCE_WINDOW_MS = 12 * 60 * 60 * 1000;

/**
 * Décide si l'import d'un match terminé doit marquer les annonces comme déjà envoyées.
 *
 * Un match déjà suivi (statut autre que finished) ne doit JAMAIS être réduit au silence :
 * c'est le bug qui posait fullTimeSent / predictionResultsSent / mvpClosed sans message.
 * Seul un match inconnu et trop ancien est silencieux, pour ne pas vider l'historique
 * dans le salon au premier branchement.
 *
 * @returns {object|null} champs à écrire, ou null pour laisser le cycle d'annonces faire
 */
export function silenceFlagsForFinishedImport({ existingStatus = null, matchDate, now = Date.now(), finished = true }) {
  if (!finished) return null;
  if (existingStatus && existingStatus !== 'finished') return null;
  if (existingStatus === 'finished') return null;
  const kickoff = new Date(matchDate).getTime();
  if (Number.isNaN(kickoff)) return null;
  if (now - kickoff <= ANNOUNCE_WINDOW_MS) return null;
  return {
    fullTimeSent: true,
    predictionResultsSent: true,
    mvpClosed: true,
    mvpResultSent: true,
  };
}
