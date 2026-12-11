# RallyPoint – élő bemutatóvázlat

Az alábbi szöveg az értékelési szempontokhoz készült. A parancsokat **PowerShellben, a repository gyökeréből** futtasd. A bemutatóhoz a saját gépednek, a Docker Desktopnak és a Swarmnak végig működnie kell. A korábbi Cloudflare Quick Tunnel URL ideiglenes: mindig az aktuálisan kiírt címet használd.

## 0. Felkészülés a bemutató előtt

1. Indítsd el a Docker Desktopot **Linux konténer** módban. Jelen dokumentum írásakor a Docker daemon nem futott, tehát ezt a bemutató előtt külön ellenőrizd.
2. Nyiss PowerShellt a projekt mappájában, és ellenőrizd a Swarmot és a szolgáltatásokat:

   ```powershell
   docker info --format '{{.Swarm.LocalNodeState}}'
   docker node ls
   docker stack services projekt
   ```

   Az elvárt eredmény: a node `Ready`, a `projekt_web` `1/1`, a `projekt_api` `2/2`, a `projekt_db` `1/1` replika. Ha a stack nem fut, ellenőrizd a helyi registryt, majd telepítsd újra:

   ```powershell
   docker start volley-registry
   $env:IMAGE_REGISTRY = 'localhost:5000'
   docker stack deploy --with-registry-auth -c stack.yml projekt
   docker stack services projekt
   ```

   Ha a `volley-registry` már fut, a `docker start` erre figyelmeztethet; ettől a további lépések még működhetnek. Új, üres Swarm-környezetben a teljes első telepítési sorrend a `README.md` fájlban van.
3. Nyisd meg a **http://localhost:8080** oldalt. Ha korábban nyitva volt, frissítsd `Ctrl+F5`-tel. Készíts elő két fiktív csapatnevet és egy időpontot.
4. A külső elérés bemutatásához külön PowerShell-ablakban indítsd a tunnelt, és jegyezd fel az **új** `trycloudflare.com` címet:

   ```powershell
   cloudflared tunnel --url http://localhost:8080
   ```

   Ezt az ablakot hagyd nyitva a bemutató végéig. Ha van rá lehetőség, a címet mobilinternetről is próbáld ki. A tunnel csak továbbítja a kéréseket a helyi Swarmhoz; a Swarm nem a Cloudflare felhőjében fut.

## 1. Alkalmazás bemutatása – mit mondj és mit mutass

**Mondd:** „A RallyPoint röplabdamérkőzések eredményét tartja nyilván. Tervezett mérkőzést hozok létre, később eredményt adok hozzá, és tudok keresni, szűrni, szerkeszteni vagy törölni. A felületet Nginx szolgálja ki; a műveleteket a Node.js API végzi, az adatokat PostgreSQL tárolja.”

**Mutasd:** Hozz létre egy fiktív tervezett mérkőzést a weboldalon. Frissítsd az oldalt: a mérkőzés maradjon meg. Szerkeszd lejátszottá, és adj meg például `25:20`, `25:22`, `25:18` játszmákat. Mutasd a `3:0` összesítést és a szűrőket. Ha van idő, próbálj hibás `25:24` játszmát: az API elutasítja, mert nincs meg a kétpontos különbség.

**Magyarázd:** „A böngésző JavaScriptje a `/api/matches` végpontot hívja. Az API ellenőrzi a csapatokat, az időpontot és a röplabda pontozási szabályait: 3–5 játszma, három nyert játszma és legalább két pont különbség. Az adatbázis-műveletek paraméterezett SQL-lel futnak.”

## 2. Swarm-szolgáltatások és konfiguráció

```powershell
docker node ls
docker stack services projekt
docker service ps projekt_web
docker service ps projekt_api
docker service ps projekt_db
```

**Mondd:** „Egyetlen helyi Docker Desktop node-on futó Swarmot mutatok. A `stack.yml` három szolgáltatást definiál: a `web` egy, az `api` két, a `db` egy replikával fut. Csak a web 8080-as portja publikált. A web az API-t az `api` szolgáltatásnéven éri el; az API az adatbázist a `db` néven. A `public` overlay hálózaton a web és az API kommunikál, a `private` belső overlay hálózat az API és az adatbázis közötti forgalomé.”

**Mutasd a `stack.yml` fájlban:** az image-verziókat, a `replicas` értékeket, a `restart_policy` és `healthcheck` beállításokat, a két hálózatot, a `db_data` volume-ot és a `volley_db_password` secret hivatkozását.

**Magyarázd:** „A web és az API saját Dockerfile-ból épül, az adatbázis rögzített PostgreSQL image-et használ. A stack image-eket telepít, nem buildel. A `db_data` volume ugyanazon a node-on megőrzi az adatokat a DB-konténer újralétrehozása után. Ez az egynode-os felállás nem véd a teljes node kiesése ellen.”

## 3. Élő skálázás

```powershell
docker service scale projekt_api=3
docker stack services projekt
docker service ps projekt_api
```

**Mondd:** „A Swarm a kívánt API-replikaszámot kettőről háromra emelte. Megvárom, amíg `3/3` látszik; közben a weboldal továbbra is használható. Az API stateless, az állandó adat az adatbázisban van.”

**Állítsd vissza:**

```powershell
docker service scale projekt_api=2
docker stack services projekt
```

Várd meg a `2/2` állapotot, mielőtt a helyreállási próbát kezded.

## 4. Helyreállás egy API-konténer leállítása után

```powershell
docker ps --filter label=com.docker.swarm.service.name=projekt_api
$apiContainer = docker ps --filter label=com.docker.swarm.service.name=projekt_api --format '{{.ID}}' | Select-Object -First 1
if ($apiContainer) { docker kill $apiContainer }
docker service ps projekt_api --no-trunc
docker stack services projekt
```

**Mondd:** „Szándékosan leállítottam egy API-konténert. A Swarm észleli, hogy a tényleges állapot eltér a kívánt két replikától, ezért új taskot indít. Megvárom, amíg ismét `2/2` látszik, és frissítem a weboldalt.”

**Pontosítsd:** „Ez egy **konténer/task szintű** helyreállási próba. Mivel csak egy Swarm node van, a teljes gép vagy node kiesését ez a konfiguráció nem éli túl.”

Ha az új task nem indul, nézd meg a hiba okát a `docker service ps projekt_api --no-trunc` és a `docker service logs projekt_api --tail 30` parancsokkal; ilyenkor ne állítsd, hogy a helyreállás sikeres volt.

## 5. Titkok, tesztadatok és hálózati korlátok

```powershell
docker secret ls
docker service inspect projekt_db --format '{{json .Spec.TaskTemplate.ContainerSpec.Secrets}}'
git status --short
```

**Mondd:** „A repositoryban nincs adatbázis-jelszó vagy token. A `volley_db_password` egy külső Docker secret neve; a stack csak a nevét és a `/run/secrets/volley_db_password` útvonalat tartalmazza. Az API és a PostgreSQL a jelszót a konténeren belüli secret fájlból olvassa. A `docker secret ls` a secret nevét mutatja, az értékét nem.”

**Mondd:** „Csak fiktív mérkőzésadatokat használok. A DB-nek nincs publikált portja, a belső `private` hálózaton érhető el. Az API-nak sincs külön publikált portja; az Nginx a web portján továbbítja az `/api` kéréseket. A nyilvános tunnel ideiglenes.”

**Őszinte korlát:** „A webes módosító műveletekhez jelenleg nincs felhasználói bejelentkezés. A tunnel címének ismeretében a tesztadatok módosíthatók, ezért csak fiktív adatot használok, és a tunnelt a bemutató után leállítom. Tartós, éles nyilvános használathoz hitelesítés és további hozzáférés-szabályozás kell.”

**Ne mutasd meg:** a secret fájl tartalmát, jelszót, tokent vagy `docker exec ... cat /run/secrets/...` parancsot. A `git status --short` csak a helyi módosításokat mutatja; a repository tartalmát a GitHubon is ellenőrizd, mielőtt beadod.

## 6. Bemutató lezárása

1. A tunnelnek fenntartott PowerShell-ablakban nyomj **Ctrl+C**-t. Ellenőrizd, hogy a `cloudflared` leállt. Ha külön háttérfolyamatként indítottad, annak az azonosítóját állítsd le; ne állíts le más, nem ehhez a bemutatóhoz tartozó folyamatot.
2. Mondd: „A nyilvános tunnel leállt, ezért az ideiglenes URL már nem szolgálja ki a helyi alkalmazást. A Swarm szolgáltatásait külön tudom ellenőrizni a `docker stack services projekt` paranccsal.”
3. A beadáshoz az **aktuális** nyilvános címet és a működő rendszer képernyőképét használd. Ha a tunnel újraindult, a régi URL nem biztos, hogy érvényes.

## Gyors sorrend, ha kevés az idő

1. Weboldal: fiktív mérkőzés létrehozása és oldalfrissítés.
2. `docker stack services projekt`: `1/1`, `2/2`, `1/1`.
3. API skálázása `3/3`-ra, majd vissza `2/2`-re.
4. Egy API-konténer leállítása, automatikus pótlás bemutatása.
5. `stack.yml`: hálózatok, volume, healthcheck, secret.
6. Csak tesztadatok, ideiglenes tunnel, a végén Ctrl+C.
