DROP INDEX "gateway_attempts_session_token_idx";

CREATE UNIQUE INDEX "gateway_attempts_session_token_key" ON "gateway_attempts"("session_token");
