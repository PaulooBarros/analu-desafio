-- Anti marcação dupla: garantida pelo banco, mesmo com requisições simultâneas.
--
-- Uma constraint de exclusão recusa uma linha nova (ou alterada) quando ela "conflita" com
-- alguma existente. Aqui, conflitar = MESMO profissional (=) E intervalos que se sobrepõem (&&).
--
-- tstzrange(starts_at, ends_at, '[)') é o intervalo semiaberto [início, fim), o mesmo do motor
-- de disponibilidade: a consulta que termina 10:00 não conflita com a que começa 10:00.
--
-- WHERE (status <> 'cancelled'): consultas canceladas ficam de fora, então liberam o horário.
--
-- O índice GiST sabe comparar intervalos (&&), mas não texto com "="; a extensão btree_gist
-- ensina o GiST a comparar tipos comuns (text, int...) e permite misturar os dois numa constraint.
-- Violação = erro 23P01 (exclusion_violation), que a API traduz para HTTP 409.

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "professional_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" <> 'cancelled');
