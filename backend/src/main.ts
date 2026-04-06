import { createServer } from "node:http";

import { createApp } from "./api/server.js";
import { startSessionCleanupSchedulerFromEnv } from "./lib/storage/sessionCleanupScheduler.js";
import { createConversionSessionStore } from "./services/conversion/conversionPipelineService.js";

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const app = createApp();
const server = createServer(app);

const stopCleanup = startSessionCleanupSchedulerFromEnv(createConversionSessionStore());

server.listen(port, () => {
  console.log(`[md2docx] backend listening on http://localhost:${port}`);
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    stopCleanup();
    server.close(() => {
      process.exit(0);
    });
  });
}
