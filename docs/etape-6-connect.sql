-- ===========================================================================
-- OVYXORA — Étape 6/6 (Espace OVYXORA Connect) : migration incrémentale
-- ---------------------------------------------------------------------------
-- À exécuter sur la base PostgreSQL Neon de production (console SQL Neon ou
-- psql) avant ou juste après le déploiement du code Étape 6.
--
-- Garanties :
--   * 100 % incrémental : aucune colonne ni table existante n'est modifiée,
--     supprimée ou renommée (règle d'or de la mission) ;
--   * idempotent : peut être rejoué sans erreur ni effet de bord ;
--   * compatible avec l'état actuel de la base (28 tables existantes).
--
-- Le code applicatif reste tolérant si cette migration n'est pas encore
-- passée (les préférences retombent alors sur « tout activé »).
-- ===========================================================================

-- 1. Préférences de communication des utilisateurs Connect.
--    JSON sérialisé {"booking": true, "application": true} ; NULL = tout activé.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notificationPrefs" TEXT;
