import { config } from "dotenv";
import { container } from "./container.js"
import { installSecurity, authErrorHandler } from "./fourni/auth/index.js"
import  express from "express"
import { router } from "./routes.js"

const app = express()

installSecurity(app, { corsOrigin: container.config.corsOriginFinal });
app.use("/auth", container.auth.router);
app.use(router)