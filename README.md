# RallyPoint – röplabdaeredmény-nyilvántartó

A RallyPoint mérkőzések létrehozását, szerkesztését, törlését és lekérdezését teszi lehetővé. Tervezett és lejátszott mérkőzéseket kezel; az utóbbiaknál 3–5 játszma eredményét rögzíti, és ellenőrzi a röplabda pontozási szabályait. A felület csapatnév alapján keres, állapot szerint szűr, és összesítést mutat.

## Architektúra

```mermaid
flowchart LR
    U[Böngésző] -->|HTTP 8080| W[web: Nginx<br/>1 replika]
    W -->|/api, Swarm DNS| A[api: Node.js<br/>2 replika]
    A -->|SQL, Swarm DNS| D[(db: PostgreSQL<br/>1 replika)]
    D --> V[(db_data volume)]
    S[Docker secret] --> A
    S --> D
    T[Cloudflare Quick Tunnel] -->|HTTP| W
```

| Szolgáltatás | Szerep | Hálózat | Replikák | Publikált port |
| --- | --- | --- | ---: | --- |
| `web` | Statikus felület és API reverse proxy | `public` overlay | 1 | 8080 |
| `api` | Üzleti logika, REST API, healthcheck | `public`, `private` overlay | 2 | nincs |
| `db` | Tartós adattárolás | `private` overlay | 1 | nincs |

Az API a `db` nevet használja, a web az `api` nevet; csak a webes belépési pont publikus. Az adatbázis jelszava külső Docker secretben van. A `db_data` névvel ellátott volume az adatokat a konténer újralétrehozása után is megőrzi **ugyanazon a node-on**. A stack a DB-t manager node-ra rögzíti; több manager esetén a lokális volume nem replikálódik. Többnode-os, node-hibát is túlélő telepítéshez megosztott tárhely vagy megfelelő volume driver és célzott placement szükséges.

## Előfeltételek

- Docker Engine és Docker Swarm támogatás; a Docker parancs legyen elérhető a terminálban.
- Elérhető image-registry. Egyetlen node-os demonstrációhoz a helyi `registry:2.8.3` is elég; több node esetén Docker Hub, GHCR vagy minden node által elérhető saját registry kell.
- Szabad 8080-as port és kb. 1 GB szabad memória.
- Nyilvános URL-hez `cloudflared` és internetkapcsolat.
- A parancsok PowerShellhez készültek. Docker Desktop esetén Linux konténerek legyenek bekapcsolva.

## Build és Swarm-telepítés (PowerShell, egy node)

Az alábbi parancsokat a repository gyökeréből futtasd. A helyi registryt külön konténer futtatja, **nem** része a három alkalmazásszolgáltatásnak. A példában rögzített verziók szerepelnek. A `stack.yml` nem épít image-et.

```powershell
docker swarm init
docker node ls
docker run -d --restart always -p 5000:5000 --name volley-registry registry:2.8.3

$env:IMAGE_REGISTRY = 'localhost:5000'
docker build -t "$env:IMAGE_REGISTRY/volley-results-api:1.0.0" ./backend
docker build -t "$env:IMAGE_REGISTRY/volley-results-web:1.0.1" ./frontend
docker push "$env:IMAGE_REGISTRY/volley-results-api:1.0.0"
docker push "$env:IMAGE_REGISTRY/volley-results-web:1.0.1"

$dbPassword = Read-Host 'Adatbázis jelszó' -AsSecureString
$plainPassword = [System.Net.NetworkCredential]::new('', $dbPassword).Password
$plainPassword | docker secret create volley_db_password -
Remove-Variable plainPassword, dbPassword

docker stack config -c stack.yml
docker stack deploy --with-registry-auth -c stack.yml projekt
docker stack services projekt
docker stack ps projekt
```

**Megjegyzés:** Ha a Swarm már aktív, az `init` helyett a meglévő manageren folytasd. Ha a `volley_db_password` secret már létezik, nem kell újból létrehozni. A helyi registryhez kötött image-ek csak ezen az egy node-on használhatók. GHCR/Docker Hub esetén állítsd például `$env:IMAGE_REGISTRY = 'ghcr.io/FELHASZNALO'` értékre, jelentkezz be `docker login` paranccsal, és ugyanígy buildeld/pushold az image-eket. Minden node-nak hozzá kell férnie a registryhez. A `docker stack config` kimenetében ellenőrizd a feloldott image-neveket. Éles vagy többnode-os környezetben a registry TLS/hozzáférés beállítása is szükséges.

Az alkalmazás helyben: **http://localhost:8080**. Első induláskor a PostgreSQL inicializálása miatt rövid várakozás szükséges. A `docker stack services projekt` kimenetében az elvárt replikaszámok: `web 1/1`, `api 2/2`, `db 1/1`.

### Helyi fejlesztői ellenőrzés

Az API validációs tesztjei Docker nélkül futnak:

```powershell
cd backend
npm.cmd test
```

Az alkalmazás integrációs működését a Swarm-telepítés után kell ellenőrizni; a helyi egységteszt önmagában nem bizonyít adatbázis-kapcsolatot vagy Swarm-viselkedést.

## Kötelező bemutatótesztek

1. **Funkció:** a http://localhost:8080 oldalon rögzíts egy tervezett mérkőzést (például Vasas SC–Békéscsaba), frissítsd az oldalt, és ellenőrizd, hogy megmaradt. Szerkeszd lejátszottá, és adj meg például `25:20`, `25:22`, `25:18` játszmákat. Frissíts ismét. Készíts képernyőképet az űrlapról és a listáról.
2. **Skálázás:** `docker service scale projekt_api=3`, majd `docker service ls` és `docker service ps projekt_api`. Elvárt állapot: `3/3`. Visszaállítás: `docker service scale projekt_api=2`.
3. **Task hiba és pótlás:** `docker ps --filter label=com.docker.swarm.service.name=projekt_api` paranccsal keresd meg az egyik API-konténer ID-ját, majd `docker kill <KONTENER_ID>`. A `docker service ps projekt_api --no-trunc` kimenetében látszódjon a leállt task és az új, futó task; a `docker service ls` ismét `2/2` replikát mutasson. Ez task szintű helyreállás, nem node szintű hibatűrés.
4. **Perzisztencia:** a mérkőzés mentése után `docker service update --force projekt_db`; várj a `1/1` állapotra, majd frissítsd a weboldalt. A mérkőzésnek meg kell maradnia. A volume és DB adatainak törlését kerüld.
5. **Külső elérés:** indítsd a tunnelt az alábbiak szerint. Nyisd meg az aktuális HTTPS URL-t másik hálózatról (például mobilinternetről), rögzíts vagy olvass vissza egy tesztmérkőzést, és készíts képernyőképet.

A 2026. december 7-én lefuttatott próbák tényleges eredményei és a mérkőzéslista képernyőképe a `dokumentacio.pdf` fájlban találhatók. Új környezetben vagy új telepítés után ismételd meg a próbákat, és frissítsd a bizonyítékokat.

## Nyilvános URL (ingyenes Quick Tunnel)

Miután a Swarm webszolgáltatás a 8080-as porton működik:

```powershell
cloudflared tunnel --url http://localhost:8080
```

A jelenlegi **nyilvános URL**: https://flag-nerve-cemetery-believes.trycloudflare.com. A tunnel és a számítógép működjön a bemutató alatt. A link ideiglenes, újraindításkor változhat; ilyen esetben az új linket írd be a beadásba és a `dokumentacio.pdf`-be. A bemutató után állítsd le a tunnelt. A tunnel átjáró a helyi Swarmhoz, nem felhőben futó Swarm.

## API

| Művelet | Útvonal | Leírás |
| --- | --- | --- |
| `GET` | `/api/matches` | Legfeljebb 500 mérkőzés listája, legújabb elöl |
| `POST` | `/api/matches` | Új mérkőzés |
| `PUT` | `/api/matches/:id` | Mérkőzés szerkesztése |
| `DELETE` | `/api/matches/:id` | Mérkőzés törlése |
| `GET` | `/health` | API és adatbázis állapota (csak belső hálózaton) |

Példa a web portján keresztüli adatfelvitelre:

```powershell
$body = @{ homeTeam='Vasas SC'; awayTeam='Békéscsaba'; venue='Budapest'; startsAt='2026-12-07T18:00:00+01:00'; status='scheduled'; sets=@() } | ConvertTo-Json
Invoke-RestMethod -Uri http://localhost:8080/api/matches -Method Post -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri http://localhost:8080/api/matches
```

## Beadás és ismert korlátok

- A GitHub-tároló: https://github.com/johnnydawe99/rallypoint-docker-swarm. Jelszó, token, személyes adat vagy a futó PostgreSQL volume ne kerüljön a repositoryba.
- A `dokumentacio.pdf` a helyi Swarm-tesztek tényleges eredményeit, a repository URL-jét és a nyilvános oldal képernyőképét tartalmazza. A külön mobilhálózatos próbát a bemutató előtt kell elvégezni.
- A PDF szöveges forrása a `docs/dokumentacio.md`. Szerkesztés után `pip install reportlab`, majd `python docs/generate_pdf.py` paranccsal újragenerálható (Unicode Arial vagy DejaVu Sans betűtípus szükséges).
- A webes CRUD jelenleg nem kér felhasználói bejelentkezést. A Quick Tunnel URL birtokában a tesztadatok módosíthatók. Nyilvános bemutatóra csak fiktív adatot használj; hosszabb távú éles használathoz hitelesítés szükséges.
- A DB egyetlen replikán, helyi volume-on fut; ez konténer újralétrehozást túlél ugyanazon a node-on, de nem node-kiesést.
- A lista legfeljebb 500 mérkőzést ad vissza; nagyobb adatmennyiséghez lapozás kell.
