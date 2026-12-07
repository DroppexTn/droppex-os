/**
 * Salles Socket.IO (DAT §9). Seul le serveur place une connexion dans une salle.
 * Toujours passer par ces fonctions : jamais de nom de salle écrit à la main.
 */
export const rooms = {
  branch: (id: string) => `branch:${id}`,
  account: (id: string) => `account:${id}`,
  subaccount: (id: string) => `subaccount:${id}`,
  office: (id: string) => `office:${id}`,
  driver: (id: string) => `driver:${id}`,
  user: (id: string) => `user:${id}`,
  careQueue: 'care:queue',
  careConfidential: 'care:confidential',
  direction: 'direction',
} as const;
