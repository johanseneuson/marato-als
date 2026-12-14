# Talaia

**Quan és el moment de la gastrostomia a l'ELA?** · bitsxLaMarató 2026, repte d'IDIBELL

Prova-ho: **https://talaia-ego.pages.dev** · [Devpost](https://devpost.com/software/talaia)

## La idea 
A l'ELA, el moment de posar la sonda d'alimentació (gastrostomia) o començar el suport respiratori (VNI) es decideix a
les visites, cada 2–3 mesos. Entre visita i visita ningú no mesura res.

Talaia permet que el pacient es faci una prova a casa, cada dia, amb una cosa que ja té: uns AirPods.

## Com funciona
- **Prova de 60 segons.** L'app guia el pacient: moure el cap amunt i avall, a banda i banda, aguantar-lo quiet, i dir
  "pa-ta-ka". Els sensors de moviment dels AirPods mesuren la velocitat, la suavitat i l'estabilitat del coll, i el
  ritme de la parla.
- **Per què el coll.** La debilitat dels músculs flexors del coll va lligada a una pitjor funció pulmonar
  (Pavey et al. 2026, doi:10.1080/21678421.2025.2557939). És un senyal que es pot mesurar a casa sense cap aparell nou.
- **Arriba sol a la consulta.** El resultat apareix en segons al tauler del metge, al costat d'una previsió de quan
  caldrà la sonda i quan la VNI, que s'actualitza a cada visita.

## Què hem construït
- **App per a iPhone** (SwiftUI) que fa servir els AirPods: `sensor/ios`. Versió web amb la càmera: `sensor/web`.
- **Tauler per al metge** (React, Three.js): `app/`, servit per una API FastAPI: `api/`.
- **Model de previsió** entrenat amb dades reals de PRO-ACT (9.751 pacients): índex C de 0,80 per a nutrició i 0,77
  per a VNI en pacients reservats. Actualitzar a cada visita supera un model fet només a la primera visita.
  Codi: `core/` (`python -m core.forecast train --data proact`).

Els pacients de la demo són sintètics. Prototip de recerca, no és un dispositiu mèdic.

## Executar-ho
Cal Node 18+ i Python 3.11+.
```bash
uv venv && uv pip install -r requirements.txt
node scripts/dev.mjs      # API a :8000, tauler a http://localhost:5173, prova de coll a /necksense/
node scripts/check.mjs    # sintaxi, tests de Python i build del tauler (també al CI)
```
Les dades reals van a `data/` (no es pugen a git). Sense dades reals, tot funciona amb la cohort sintètica
(`python -m core.synth`). Interfícies i bibliografia verificada: `docs/`.

### Instal·lar l'app a l'iPhone
L'app no és a l'App Store: s'ha de compilar i instal·lar des del codi. Cal:
- **Un Mac amb Xcode 15 o més nou** (Xcode només funciona a macOS).
- Un iPhone amb iOS 16 o més nou i uns AirPods amb seguiment del cap (AirPods Pro, AirPods Max o AirPods de 3a
  generació o posteriors).
- Un Apple ID. N'hi ha prou amb el gratuït (Personal Team), però aleshores l'app caduca als 7 dies i s'ha de tornar a
  instal·lar.

```bash
brew install xcodegen
cd sensor/ios && xcodegen && open NeckSense.xcodeproj
```
A Xcode: target **NeckSense** → **Signing & Capabilities** → tria el teu equip. Connecta l'iPhone, selecciona'l i prem
**Run** (⌘R). La primera vegada, a l'iPhone: Configuració → General → VPN i gestió de dispositius → confia en el
certificat. Més detalls a `sensor/ios/README.md`.

### Connectar l'iPhone amb el tauler
**L'iPhone i l'ordinador on s'obre el web han d'estar connectats a la mateixa xarxa** (la mateixa Wi-Fi o el punt
d'accés del mòbil). L'app envia els resultats directament a l'API de l'ordinador. Xarxes com eduroam solen bloquejar
el trànsit entre dispositius: en aquest cas, feu servir el punt d'accés del mòbil.
```bash
node scripts/dev.mjs --lan   # obre l'API i el tauler a la xarxa local i mostra la IP de l'ordinador
```
A l'app, a Configuració, posa com a servidor `http://<IP de l'ordinador>:8000`.

## Equip 
Johan Sené · Iker Rodríguez · Gussem Yahia-Cheik · Joan Gimbert

**Fet amb:** Python · React · SwiftUI · Three.js · TypeScript
