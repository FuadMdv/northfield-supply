// Lets plain Node run the app's TypeScript files: maps "@/x" to src/x and adds the missing
// ".ts" or ".js" to imports, the way the Next.js bundler does.
import { register } from "node:module";

register(new URL("./resolve.mjs", import.meta.url));
