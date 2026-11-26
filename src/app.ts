// ============================================
// POINT D'ENTRÉE APP — CRÉATION EXPRESS
// ============================================
// 1. Crée l'app Express
// 2. installSecurity() EN PREMIER (Helmet, CORS, body limit)
// 3. Monte /auth (module fourni)
// 4. Monte le router principal (routes.ts)
// 5. authErrorHandler() juste AVANT ton errorHandler perso
// 6. Démarre le serveur sur le port configuré
// 7. Export default app pour les tests
// ============================================

import "dotenv/config";
import { container } from "./container.js";
import { installSecurity, authErrorHandler } from "./fourni/auth/index.js";
import express from "express";
import { router } from "./routes.js";

const app = express();

/** 1. Sécurité : Helmet, CORS, limite body, rate-limit */
installSecurity(app, { corsOrigin: container.config.corsOrigin });

/** 2. Routes d'authentification fournies : /auth/register, /auth/login, /auth/me */
app.use("/auth", container.auth.router);

/** 3. Routes métier : /categories, /allergens, /dishes, /orders */
app.use(router);

/** 4. Handler d'erreurs du module auth (convertit ses erreurs en JSON) */
app.use(authErrorHandler);

/**
 * 5. Error handler global — dernier middleware
 * Formate toute erreur en { error: { code, message } }
 * Status par défaut: 500, Code par défaut: INTERNAL_ERROR
 */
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

/** Démarrage du serveur HTTP */
let PORT = container.config.PORT;
if (PORT === undefined) {
    PORT = 3000;
}
app.listen(PORT, () => {
    console.log(`API démarrée sur http://localhost:${PORT}`);
});

export default app;