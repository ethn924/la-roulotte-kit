// Point d'entrée HTTP : démarre le serveur sur le port configuré.
// (app.ts ne fait que configurer l'application, il n'écoute pas.)
import "dotenv/config";
import { container } from "./container.js";
import app from "./app.js";

let PORT = container.config.PORT;
if (PORT === undefined) {
    PORT = 3000;
}

app.listen(PORT, () => {
    console.log(`API démarrée sur http://localhost:${PORT}`);
});