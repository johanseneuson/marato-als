# Talaia

**Quan és el moment de la gastrostomia a l'ELA?** · bitsxLaMarató 2026, repte d'IDIBELL

Prova-ho: **https://talaia-ego.pages.dev** · [Devpost](https://devpost.com/software/talaia)

## La idea inicial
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

## Equip 
Johan Sené · Iker Rodríguez · Gussem Yahia-Cheik · Joan Gimbert

**Fet amb:** Python · React · SwiftUI · Three.js · TypeScript
