-- Décision n° 92 (révise la n° 83) : le réseau d'un lien est choisi dans une liste.
-- Les noms saisis librement deviennent le code du réseau, « OTHER » s'il n'est pas reconnu.
UPDATE "accounts"."accounts" AS a
SET "social_links" = (
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'network',
      CASE regexp_replace(lower(trim(link->>'network')), '[^a-z]', '', 'g')
        WHEN 'facebook' THEN 'FACEBOOK'
        WHEN 'fb' THEN 'FACEBOOK'
        WHEN 'instagram' THEN 'INSTAGRAM'
        WHEN 'insta' THEN 'INSTAGRAM'
        WHEN 'tiktok' THEN 'TIKTOK'
        WHEN 'whatsapp' THEN 'WHATSAPP'
        WHEN 'youtube' THEN 'YOUTUBE'
        WHEN 'snapchat' THEN 'SNAPCHAT'
        WHEN 'x' THEN 'X'
        WHEN 'twitter' THEN 'X'
        WHEN 'telegram' THEN 'TELEGRAM'
        WHEN 'siteweb' THEN 'WEBSITE'
        WHEN 'site' THEN 'WEBSITE'
        WHEN 'website' THEN 'WEBSITE'
        WHEN 'web' THEN 'WEBSITE'
        ELSE 'OTHER'
      END,
      'url', link->'url'
    ) ORDER BY ordinality
  ), '[]'::jsonb)
  FROM jsonb_array_elements(a."social_links") WITH ORDINALITY AS t(link, ordinality)
)
WHERE jsonb_array_length(a."social_links") > 0;
