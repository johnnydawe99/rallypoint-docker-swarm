# RallyPoint – Docker Swarm projekt

Rövid műszaki dokumentáció és bemutatási jegyzőkönyv. Készült: 2026. december 7.

## 1. Cél és felépítés

A RallyPoint röplabdamérkőzések rögzítésére és visszakeresésére szolgáló webalkalmazás. A felhasználó tervezett mérkőzést hozhat létre, később eredményt vihet fel, szerkesztheti vagy törölheti a mérkőzést. Az API ellenőrzi a három nyert játszmát és a kétpontos különbséget.

Architektúra: böngésző → web (Nginx, 8080) → api (Node.js, 2 replika) → db (PostgreSQL, volume). A web és az API `public` overlay hálózaton, az API és a DB `private` belső overlay hálózaton kommunikál. A web az `api`, az API a `db` szolgáltatásnevet használja. Az adatbázis jelszava Docker secret. Csak a web portja publikus.

## 2. Image-ek és telepítés

Saját Dockerfile készült az API-hoz és a webhez. Az alap image-ek rögzített verziójúak: node:22.16.0-alpine, nginx:1.27.5-alpine, postgres:16.9-alpine. Az API image verziója 1.0.0, a webé 1.0.1. A stack image-hivatkozásokat használ, nem végez buildet. A telepítés és a teljes parancssor a README-ben található. A Docker Desktop 29.10.1 és a WSL 3.0.5 rendszeren fut.

Mért Swarm-állapot 2026. december 7-én: `projekt_web 1/1`, `projekt_api 2/2`, `projekt_db 1/1`; az egyetlen node státusza Ready / Leader. Az adatbázis `db_data` volume-on tárol, manager node-on. A web és az API állapotellenőrzéssel és automatikus újraindítással rendelkezik. A web proxy dinamikus Swarm DNS-feloldást használ, ezért az API indulási sorrendjétől függetlenül elindul.

## 3. Tesztek és bizonyítékok

- Helyi validációs tesztek: 5/5 sikeres (node --test, 2026. december 7.).
- Funkció: a web és a lista HTTP 200-at adott. Az API-n létrehozott 1-es mérkőzés tervezettből lejátszott lett (Vasas SC–Békéscsaba, 3:0; 25:20, 25:22, 25:18), majd visszaolvasható volt. A hibás 25:24-es játszmát HTTP 400-zal elutasította. Egy külön tesztmérkőzés törlése sikeres volt.
- Böngésző: a nyilvános HTTPS oldalon a felületen létrehozott Újpest TE–Kaposvár tervezett mérkőzés mentés és oldalfrissítés után is látható, az összesítőben két mérkőzés szerepel.
- Skálázás: `docker service scale projekt_api=3` után 3/3 replika futott, majd 2/2-re állítottam vissza.
- Helyreállás: a 36d22f570b3e API-konténer leállítása után a régi task 137-es hibakóddal lezárult, és új task indult; a szolgáltatás ismét 2/2 lett.
- Perzisztencia: `docker service update --force projekt_db` után az adatbázis-konténer ab8d5444481a → 97b8f9f78a22 változott; az 1-es mérkőzés továbbra is lejátszott állapotban maradt.
- Külső elérés: a Cloudflare Quick Tunnel HTTPS címén a weboldal betöltött, és a böngészős adatfelvitel működött. A próba ugyanerről a gépről történt a nyilvános címen át; külön mobilhálózatos próba még szükséges a teljes külső hálózatos igazoláshoz.

A mérkőzéslistáról készült képernyőkép a nyilvános HTTPS oldalon, az oldal frissítése után:

![Mérkőzéslista a nyilvános oldalon](matches.png)

## 4. Beadási adatok

Repository URL: https://github.com/johnnydawe99/rallypoint-docker-swarm

Nyilvános URL: https://flag-nerve-cemetery-believes.trycloudflare.com

Az URL ideiglenes; a futó Swarmot és a tunnelt a bemutató alatt fenn kell tartani. A fenti eredmények egyetlen helyi Docker Desktop node-on végzett mérések.

## 5. Korlátok és biztonság

Az adatbázis helyi volume-ja ugyanazon a node-on túléli a konténer újralétrehozását, de nem jelent node-szintű hibatűrést. A nyilvános bemutatóhoz csak fiktív adatok használhatók, mert a webes módosító műveletekhez nincs bejelentkezés. Jelszó és token nem kerülhet a repositoryba. A bemutató után a tunnelt le kell állítani.
