/** N'accepte qu'une adresse interne (pas de redirection vers un autre site). */
export function safeRedirect(redirect: string | null): string {
  return redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/';
}
