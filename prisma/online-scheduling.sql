CREATE TABLE IF NOT EXISTS "OnlineSchedulingSetting" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "enabled" BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO "OnlineSchedulingSetting" ("id", "enabled")
VALUES (1, true)
ON CONFLICT ("id") DO NOTHING;
