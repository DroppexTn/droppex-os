import { useEffect, useRef, type ComponentProps } from 'react';

/**
 * Image affichée depuis un `Blob` ou un `File` en mémoire (aperçu avant envoi, pièce lue par le
 * client de l'API avec le jeton) : l'adresse temporaire est créée à l'affichage et libérée dès que
 * l'image change ou disparaît.
 */
export function BlobImage({ blob, ...props }: { blob: Blob } & Omit<ComponentProps<'img'>, 'src'>) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img ref={ref} {...props} />;
}
