/**
 * Fusion de classes Tailwind (résout les conflits). Les composants générés par la CLI shadcn
 * importent directement le paquet `cn` (shadcn-ui/cn, remplaçant de clsx + tailwind-merge) ;
 * le code des applications passe par ce chemin stable : `@droppex/ui/lib/utils`.
 */
export { cn } from 'cn';
