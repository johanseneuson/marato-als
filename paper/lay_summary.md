# ALS Compass: lay summary

Numbers come from `paper/results/TRACE.md`: 9,751 (T5), 102 (T98), 60 seconds (T13, design).

## Català

**Què passa.** L'ELA afebleix a poc a poc els músculs que fem servir per empassar i per respirar. Arriba un moment en
què cal pensar en una sonda d'alimentació (gastrostomia) i en ajuda per respirar a la nit (ventilació no invasiva).
La gastrostomia és més segura si es fa abans que la respiració estigui massa afectada. Per això importa saber què
arribarà primer, i quan.

**Què hem fet.** Hem fet una eina per a l'equip mèdic que, a cada visita, estima quan es podria arribar a cada una de
les dues situacions i quina és més probable que arribi primer. Cada visita nova actualitza l'estimació. L'hem
desenvolupat i provat amb dades d'assajos clínics de 9.751 persones amb ELA. Actualitzar la previsió amb les mesures
de cada visita era més precís que fer-ho només el primer dia, sobretot perquè fa servir les mesures més recents.

També hem construït dues mesures senzilles amb un mòbil: una prova de moviment del coll de 60 segons amb la càmera
(encara no provada amb persones), i repetir "pa-ta-ka" en veu alta. En gravacions reals de 102 persones amb ELA, parlar més a poc a poc anava lligat a
més dificultat per empassar.

**Què no és.** És un prototip de recerca, no un producte sanitari, i no substitueix el criteri de l'equip mèdic. Les
dades no tenien les dates reals de gastrostomia ni de ventilació; hem fet servir aproximacions (pèrdua de pes,
puntuacions d'empassar i de respirar). Cal validar-ho amb pacients de les unitats d'ELA abans de fer-ho servir.

## Español

**Qué ocurre.** La ELA debilita poco a poco los músculos que usamos para tragar y para respirar. Llega un momento en
que hay que pensar en una sonda de alimentación (gastrostomía) y en ayuda para respirar por la noche (ventilación no
invasiva). La gastrostomía es más segura si se hace antes de que la respiración esté muy afectada. Por eso importa
saber qué llegará primero, y cuándo.

**Qué hemos hecho.** Hemos creado una herramienta para el equipo médico que, en cada visita, estima cuándo se podría
llegar a cada una de las dos situaciones y cuál es más probable que llegue antes. Cada visita nueva actualiza la
estimación. La hemos desarrollado y probado con datos de ensayos clínicos de 9.751 personas con ELA. Actualizar la
previsión con las medidas de cada visita era más preciso que hacerlo solo el primer día, sobre todo porque usa las
medidas más recientes.

También hemos construido dos medidas sencillas con un móvil: una prueba de movimiento del cuello de 60 segundos con
la cámara (aún no probada con personas), y repetir "pa-ta-ka" en voz alta. En grabaciones reales de 102 personas con ELA, hablar más despacio iba
ligado a más dificultad para tragar.

**Qué no es.** Es un prototipo de investigación, no un producto sanitario, y no sustituye el criterio del equipo
médico. Los datos no tenían las fechas reales de gastrostomía ni de ventilación; hemos usado aproximaciones (pérdida de
peso, puntuaciones de tragar y de respirar). Hay que validarlo con pacientes de las unidades de ELA antes de usarlo.

## English

**The problem.** ALS slowly weakens the muscles used to swallow and to breathe. At some point a feeding tube
(gastrostomy) and breathing support at night (non-invasive ventilation) need to be considered. A gastrostomy is safer
when it is done before breathing is badly affected. So it matters to know which need will come first, and when.

**What we built.** A tool for the clinical team that, at every visit, estimates when each of the two needs may arrive
and which is more likely to come first. Each new visit updates the estimate. We developed and tested it on clinical
trial data from 9,751 people with ALS. Refreshing the estimate with each new visit's measurements was more accurate
than relying on the first visit alone, mainly because it uses the latest measurements.

We also built two simple phone measures: a 60-second neck movement test using the camera (not yet tested on
people), and repeating "pa-ta-ka" aloud. In real recordings of 102 people with ALS, slower speech went with more difficulty swallowing.

**What it is not.** It is a research prototype, not a medical device, and it does not replace the clinical team's
judgement. The data had no real dates of gastrostomy or ventilation, so we used stand-ins (weight loss, swallowing
and breathing scores). It needs testing with patients from ALS clinics before any use.
