# La_Roulotte-Projet_BackEnd-Sup_de_Vinci

## Après présentation

- **Palier 2 terminé** : modification et suppression d'un plat fonctionnelles (réservées à l'administrateur), et gestion du stock (un stock insuffisant est refusé, pas de survente, une commande refusée ne consomme rien).
- **Palier 3 (photos)** : de vraies photos (`imageUrl`) sur 12 plats, une par type (burger, poulet frit, falafels, frites, patate douce, salade verte, brownie, cookie, salade de fruits, citronnade, thé glacé).
- **Serveur** : le port HTTP est géré par `src/server.ts` (`npm run dev` ou `npm start`) ; `app.ts` ne fait que configurer l'application et n'écoute plus le port.

## Arborescence

donnees/
    menu.json
prisma/
    migrations/
    schema.prisma
    seed.ts
scripts/
src/
    fourni/
        auth/
            auth.ts
            crypto.ts
            errors.ts
            index.ts
            security.ts
    generated/
    menu/
        menu.routes.ts
        menu.controller.ts
        menu.service.ts
        menu.repository.ts
    orders/
        orders.routes.ts
        orders.controller.ts
        orders.service.ts
        order.repository.ts
    users/
        UserRepository.ts
    app.ts
    container.ts
    routes.ts
    server.ts
tests/
    helpers/
    integration/
    unit/
.env
.env.example
.gitignore
package-lock.json
pacage.json
prisma.config.ts
tsconfig.ts


## Installation

Dans le terminal de l'API.
```bash
npm install
```


## Démarrage

### Lancer le front
Dans un terminal séparer de celui de l'API.
```bash
npm run front
```

### Lancer l'API
Dans un terminal séparer du front.
```bash
npm run seed
npm run dev
```











