// Point d'entrée Express : configure la sécurité, monte /auth et routes.ts, gère les erreurs globales et lance le serveur.

import "dotenv/config";
import { container } from "./container.js";
import { installSecurity, authErrorHandler } from "./fourni/auth/index.js";
import express from "express";
import { router } from "./routes.js";

const app = express();

installSecurity(app, { corsOrigin: container.config.corsOrigin });
app.use("/auth", container.auth.router);
app.use(router);

// authErrorHandler doit être placé avant notre handler global
app.use(authErrorHandler);

app.use((err: Error & { status?: number; code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Erreur non gérée:", err);
    let status: number;
    if (err.status === undefined) {
        status = 500;
    } else {
        status = err.status;
    }
    let code: string;
    if (err.code === undefined) {
        code = "INTERNAL_ERROR";
    } else {
        code = err.code;
    }
    let message: string;
    if (status === 500) {
        message = "Erreur interne du serveur";
    } else {
        message = err.message;
    }
    res.status(status).json({
        error: { code, message }
    });
});

// Le démarrage du serveur HTTP est géré par server.ts (pas ici).
// let PORT = container.config.PORT;
// if (PORT === undefined) {
//     PORT = 3000;
// }
// app.listen(PORT, () => {
//     console.log(`API démarrée sur http://localhost:${PORT}`);
// });

export default app;