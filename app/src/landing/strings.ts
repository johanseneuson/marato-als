import { useLang, type Lang } from "../i18n";

// Landing page copy in English, Spanish and Catalan. Every number here is sourced in `sources.ts`.
// Placeholders like {n} are filled with `fill()` from ../i18n.

const en = {
  skip: "Skip to content",
  proto: "Research prototype, not a medical device",
  openDashboard: "Open the dashboard",
  tryNeck: "Try the neck test",
  language: "Language",
  motion: "Motion",
  calm: "Calm",
  bold: "Bold",

  h1a: "Feeding tube or breathing support.",
  h1b: "Which comes first, and when.",
  lede:
    "In ALS, the muscles for swallowing and the muscles for breathing weaken at different speeds. ALS Compass reads an ordinary clinic visit and forecasts both, so the care team can plan a gastrostomy while it is still safe.",
  heroFact: "Trained and tested on {n} people with ALS from PRO-ACT, the largest open database of ALS trials.",
  heroCanvas:
    "A schematic motor neuron drawn as points of light. A signal travels in along the dendrites, the cell body reaches threshold, and the impulse jumps from node to node down the axon to the muscle. The points slowly dim, the way motor neurons stop working in ALS; dimmed points carry no signal. The number of points stays the same.",
  figNeuron: "Motor neuron, schematic",
  phInput: "Input travels in along the dendrites",
  phSoma: "The cell body reaches threshold",
  phAxon: "The impulse jumps node to node along the axon",
  phMuscle: "The signal reaches the muscle",
  phFewer: "Fewer signals reach the muscle",
  phRest: "At rest",
  pause: "Pause animation",
  play: "Play animation",

  problemH: "The order matters as much as the date",
  problemP1:
    "A gastrostomy is a feeding tube placed through the abdomen. It is simpler and safer while breathing is still strong. When breathing starts to fail, the European guideline asks for breathing support (non-invasive ventilation, NIV) to come first.",
  problemP2:
    "So each clinic visit raises the same two questions: how long until eating is no longer safe, and how long until breathing needs help. Today there is no tool that answers both at once.",
  claimEan1: "If breathing is failing, start NIV first, and place the gastrostomy once the person is settled on NIV.",
  claimEan2: "Discuss gastrostomy early and again at regular intervals. Once someone is referred, it should happen without delay.",
  claimLizio:
    "The reference model for this challenge predicts gastrostomy within six months, once, from a single visit (263 patients, three Italian centres). It does not treat breathing support as a competing outcome.",

  explodedH: "Two systems, two clocks",
  explodedP:
    "ALS weakens the muscles for swallowing and the muscles for breathing, rarely at the same pace. The forecast follows each system against its own threshold.",
  explodedHint: "Scroll to separate the two systems",
  layerBulbarName: "Swallowing",
  layerBulbarParts: "Tongue, throat and oesophagus",
  layerBulbarOut: "Nutrition threshold",
  layerBulbarRule: "Weight loss of 10% or more, or ALSFRS-R swallowing score of 2 or less",
  layerRespName: "Breathing",
  layerRespParts: "Diaphragm and lungs",
  layerRespOut: "Breathing-support (NIV) criteria",
  layerRespRule: "FVC below 50% of predicted, or ALSFRS-R orthopnea or respiratory insufficiency score of 3 or less",
  proxyNote:
    "These are proxy thresholds: PRO-ACT records no tube or ventilation dates. The 10% weight loss and the 50% FVC cut-offs follow published sources; the ALSFRS-R item cut-offs are our own assumption.",
  partTongue: "Tongue",
  partPharynx: "Pharynx",
  partOesophagus: "Oesophagus",
  partTrachea: "Trachea",
  partLungs: "Lungs",
  partDiaphragm: "Diaphragm",
  anatomyAlt:
    "Side view of the head, neck and chest. The swallowing structures (tongue, pharynx, oesophagus) separate upwards in blue; the breathing structures (lungs, diaphragm) separate downwards in orange.",

  sliderH: "The forecast moves when the person changes",
  sliderFig: "Chance of having reached each threshold, demo patient S0001",
  sliderHint: "Drag the handle, or use the arrow keys, to compare visit 1 with visit 3.",
  sliderLabel: "Compare the forecast at visit 1 and visit 3",
  visit1: "Visit 1, month 0",
  visit3: "Visit 3, month 6",
  axisX: "Months since visit 1",
  axisY: "Chance reached",
  nutritionLine: "Nutrition",
  nivLine: "Breathing support",
  reachedAt: "reached at visit 3",
  sumV1:
    "At visit 1 (ALSFRS-R {total}, swallowing {sw}, FVC {fvc}%), both thresholds are more than a year away: nutrition in about {nut} months, breathing support in about {niv}. Chance that breathing comes first: {p}%.",
  sumV3:
    "By visit 3 (ALSFRS-R {total}, swallowing {sw}, weight {wt}% from baseline, FVC {fvc}%), the swallowing score has reached the nutrition threshold. Breathing support is now about {niv} months away, so there is still time to place the tube before NIV.",
  sliderSynthetic: "Synthetic patient",
  sliderSource:
    "Patient: fixtures/patient_example.json. Forecasts from the model trained on the synthetic cohort, baked on {date} with {cmd}.",

  pathwaysH: "What it follows",
  pathNutrition: "Nutrition",
  pathNutritionShort: "When the gastrostomy window is likely to open",
  pathNutritionBody:
    "From weight, the swallowing and speech items and the bulbar subscore, the model forecasts when weight loss reaches 10% or the swallowing score reaches 2. The dashboard turns this into an act-before date: the first day with a 25% chance that either threshold has been met.",
  pathBreathing: "Breathing",
  pathBreathingShort: "When the criteria for breathing support are likely to be met",
  pathBreathingBody:
    "From FVC % of predicted and the breathing items, it forecasts when FVC falls below 50% or orthopnea or respiratory insufficiency reaches 3. It also gives the chance that breathing comes first, which sets the order of the two procedures.",
  pathNeck: "Neck test (NeckSense)",
  pathNeckShort: "A 60-second head-movement test with any phone or laptop camera",
  pathNeckBody:
    "Weak neck flexion goes with lower breathing capacity: FVC 70.0% of predicted with weak neck flexion, 86.8% with normal strength (Pavey 2026). The test measures speed, smoothness and off-plane wobble, following Pancani 2017. Checked on synthetic movement only so far; it does not change the forecast yet.",
  pathPassive: "Passive monitoring",
  pathPassiveShort: "Everyday head turns from earbuds, compared with the person's own baseline",
  pathPassiveBody:
    "In simulation, the stricter setting gives about 0.6 false alerts per person-year and catches a 2% weekly decline in about 1.5 months. An alert only asks for a 60-second neck test. Everything here is simulated: no real earbud data exists yet.",
  pathVoice: "Voice (pa-ta-ka)",
  pathVoiceShort: "Syllable repetition recorded in the browser; the audio stays on the device",
  synthetic: "Synthetic",

  evidenceH: "Tested on people the model never saw",
  evidenceP:
    "PRO-ACT holds {patients} people with ALS and {visits} clinic visits from completed trials. The model was trained on 80% of the patients and tested on the other 20%.",
  evidenceFig: "How well the forecast ranks who reaches each threshold first (C-index)",
  cIndexHelp: "C-index: 0.5 is a coin toss, 1.0 is a perfect ranking.",
  rowNutFollow: "Nutrition, follow-up visits",
  rowNivFollow: "Breathing support, follow-up visits",
  rowNutVisits: "Nutrition, visit 1 to visit 3 and later",
  rowNivVisits: "Breathing support, visit 1 to visit 3 and later",
  legendOnce: "Predicted once, at the first visit",
  legendUpdated: "Updated at every visit",
  legendV1: "Visit 1",
  legendV3: "Visit 3 and later",
  whichFirstH: "Which comes first",
  whichFirstBody:
    "AUC {auc} (95% CI {lo} to {hi}) on held-out patients whose order of events is known. Calibrated on average: {pred}% predicted, {obs}% observed.",
  evidenceCaveat: "Proxy outcomes, trial participants, internal validation only.",
  seeValidation: "Full model validation is in the dashboard, on the “Model validation” tab.",
  provSource: "Source",
  provData: "Data",
  provRows: "Evaluated on",
  provCmd: "Reproduce",
  provReal: "Real PRO-ACT, held-out patients",
  showSource: "Show source for {what}",

  howH: "From one visit to a plan",
  stepVisit: "Visit",
  stepVisitBody: "ALSFRS-R items, weight and FVC, as collected in clinic",
  stepModels: "Two survival models",
  stepModelsBody: "One for nutrition, one for breathing support, refitted at every visit",
  stepCurves: "Two curves",
  stepCurvesBody: "The chance of reaching each threshold over the coming months, with an 80% range",
  stepFirst: "Which first",
  stepFirstBody: "The chance that the breathing criteria come before the nutrition threshold",
  stepDate: "Act-before date",
  stepDateBody: "The first day with a 25% chance that either threshold has been met",
  stepNotes: "Notes",
  stepNotesBody: "One for the neurologist, and a gentler one for the person and their family",

  builtH: "Built in a weekend by five people and their agents",
  builtP:
    "Each of us ran several AI coding agents. They took tickets from a shared queue, tested and merged their own changes, and asked us when a decision needed a human. We answered, and checked the science.",
  builtTickets: "tickets",
  builtPrs: "merged changes",
  builtQuestions: "questions to us",
  builtAsOf: "From GitHub on {when}, Barcelona time.",
  builtRule: "Every number on this page comes from code in the repository, with the command to reproduce it in paper/results/.",

  limitsH: "What it is not",
  limit1: "Not a medical device. A research prototype, made to be discussed with clinicians.",
  limit2: "Proxy outcomes. PRO-ACT has no gastrostomy or ventilation dates, so the events are thresholds on scores, weight and FVC.",
  limit3: "Trial population. People in PRO-ACT were on average younger and progressed more slowly than people seen in clinic.",
  limit4: "Internal validation only. No external or clinic cohort yet.",
  limit5: "The neck, voice and earbud parts are feasibility prototypes and do not change the forecast.",
  footChallenge: "bitsxLaMarató 2026, FIB-UPC, Barcelona. Challenge proposed by IDIBELL:",
  footChallengeTitle: "Menjar i respirar amb seguretat: quan és el moment de la gastrostomia en l'ELA?",
  footData: "Demo patients are synthetic. No patient data is stored or shown.",
};

export type LKey = keyof typeof en;

const es: Record<LKey, string> = {
  skip: "Saltar al contenido",
  proto: "Prototipo de investigación, no es un producto sanitario",
  openDashboard: "Abrir el panel",
  tryNeck: "Probar el test del cuello",
  language: "Idioma",
  motion: "Movimiento",
  calm: "Sereno",
  bold: "Intenso",

  h1a: "Sonda de alimentación o soporte respiratorio.",
  h1b: "Qué llega antes, y cuándo.",
  lede:
    "En la ELA, los músculos de tragar y los de respirar se debilitan a ritmos distintos. ALS Compass lee una visita clínica normal y pronostica las dos cosas, para que el equipo pueda planificar la gastrostomía mientras todavía es segura.",
  heroFact: "Entrenado y evaluado con {n} personas con ELA de PRO-ACT, la mayor base de datos abierta de ensayos de ELA.",
  heroCanvas:
    "Una motoneurona esquemática dibujada con puntos de luz. Una señal entra por las dendritas, el cuerpo celular alcanza el umbral y el impulso salta de nodo en nodo por el axón hasta el músculo. Los puntos se apagan poco a poco, como dejan de funcionar las motoneuronas en la ELA; los puntos apagados no transmiten señal. El número de puntos no cambia.",
  figNeuron: "Motoneurona, esquema",
  phInput: "La entrada viaja por las dendritas",
  phSoma: "El cuerpo celular alcanza el umbral",
  phAxon: "El impulso salta de nodo en nodo por el axón",
  phMuscle: "La señal llega al músculo",
  phFewer: "Llegan menos señales al músculo",
  phRest: "En reposo",
  pause: "Pausar la animación",
  play: "Reanudar la animación",

  problemH: "El orden importa tanto como la fecha",
  problemP1:
    "Una gastrostomía es una sonda de alimentación que se coloca a través del abdomen. Es más sencilla y segura mientras la respiración aún es buena. Cuando la respiración empieza a fallar, la guía europea pide empezar antes el soporte respiratorio (ventilación no invasiva, VNI).",
  problemP2:
    "Por eso cada visita plantea las mismas dos preguntas: cuánto falta para que comer deje de ser seguro, y cuánto para que la respiración necesite ayuda. Hoy no hay ninguna herramienta que responda a las dos a la vez.",
  claimEan1: "Si la respiración falla, empezar primero la VNI y hacer la gastrostomía cuando la persona ya esté adaptada a la VNI.",
  claimEan2: "Hablar de la gastrostomía pronto y volver a hacerlo periódicamente. Una vez indicada, debe hacerse sin demora.",
  claimLizio:
    "El modelo de referencia de este reto predice la gastrostomía a seis meses, una sola vez, a partir de una visita (263 pacientes, tres centros italianos). No trata el soporte respiratorio como un desenlace que compite.",

  explodedH: "Dos sistemas, dos relojes",
  explodedP:
    "La ELA debilita los músculos de tragar y los de respirar, casi nunca al mismo ritmo. El pronóstico sigue cada sistema frente a su propio umbral.",
  explodedHint: "Desplázate para separar los dos sistemas",
  layerBulbarName: "Deglución",
  layerBulbarParts: "Lengua, garganta y esófago",
  layerBulbarOut: "Umbral nutricional",
  layerBulbarRule: "Pérdida de peso del 10% o más, o puntuación de deglución ALSFRS-R de 2 o menos",
  layerRespName: "Respiración",
  layerRespParts: "Diafragma y pulmones",
  layerRespOut: "Criterios de soporte respiratorio (VNI)",
  layerRespRule: "CVF por debajo del 50% del teórico, u ortopnea o insuficiencia respiratoria ALSFRS-R de 3 o menos",
  proxyNote:
    "Son umbrales indirectos: PRO-ACT no registra fechas de sonda ni de ventilación. Los cortes de pérdida de peso del 10% y CVF del 50% siguen fuentes publicadas; los cortes de los ítems ALSFRS-R son una suposición nuestra.",
  partTongue: "Lengua",
  partPharynx: "Faringe",
  partOesophagus: "Esófago",
  partTrachea: "Tráquea",
  partLungs: "Pulmones",
  partDiaphragm: "Diafragma",
  anatomyAlt:
    "Vista lateral de la cabeza, el cuello y el tórax. Las estructuras de la deglución (lengua, faringe, esófago) se separan hacia arriba en azul; las de la respiración (pulmones, diafragma) se separan hacia abajo en naranja.",

  sliderH: "El pronóstico se mueve cuando la persona cambia",
  sliderFig: "Probabilidad de haber alcanzado cada umbral, paciente de demostración S0001",
  sliderHint: "Arrastra el control, o usa las flechas del teclado, para comparar la visita 1 con la visita 3.",
  sliderLabel: "Comparar el pronóstico de la visita 1 y la visita 3",
  visit1: "Visita 1, mes 0",
  visit3: "Visita 3, mes 6",
  axisX: "Meses desde la visita 1",
  axisY: "Probabilidad",
  nutritionLine: "Nutrición",
  nivLine: "Soporte respiratorio",
  reachedAt: "alcanzado en la visita 3",
  sumV1:
    "En la visita 1 (ALSFRS-R {total}, deglución {sw}, CVF {fvc}%), los dos umbrales quedan a más de un año: nutrición en unos {nut} meses, soporte respiratorio en unos {niv}. Probabilidad de que la respiración llegue antes: {p}%.",
  sumV3:
    "En la visita 3 (ALSFRS-R {total}, deglución {sw}, peso {wt}% respecto al inicio, CVF {fvc}%), la puntuación de deglución ya ha alcanzado el umbral nutricional. El soporte respiratorio queda ahora a unos {niv} meses, así que aún hay tiempo de colocar la sonda antes de la VNI.",
  sliderSynthetic: "Paciente sintético",
  sliderSource:
    "Paciente: fixtures/patient_example.json. Pronósticos del modelo entrenado con la cohorte sintética, generados el {date} con {cmd}.",

  pathwaysH: "Qué sigue",
  pathNutrition: "Nutrición",
  pathNutritionShort: "Cuándo es probable que se abra la ventana de la gastrostomía",
  pathNutritionBody:
    "A partir del peso, los ítems de deglución y habla y la subpuntuación bulbar, el modelo pronostica cuándo la pérdida de peso llega al 10% o la deglución llega a 2. El panel lo convierte en una fecha límite para actuar: el primer día con un 25% de probabilidad de que se haya alcanzado alguno de los dos umbrales.",
  pathBreathing: "Respiración",
  pathBreathingShort: "Cuándo es probable que se cumplan los criterios de soporte respiratorio",
  pathBreathingBody:
    "A partir de la CVF (% del teórico) y los ítems respiratorios, pronostica cuándo la CVF baja del 50% o la ortopnea o la insuficiencia respiratoria llegan a 3. También da la probabilidad de que la respiración llegue antes, que decide el orden de los dos procedimientos.",
  pathNeck: "Test del cuello (NeckSense)",
  pathNeckShort: "Un test de 60 segundos de movimiento de la cabeza con la cámara de un móvil o portátil",
  pathNeckBody:
    "La debilidad al flexionar el cuello va con menos capacidad respiratoria: CVF del 70,0% del teórico con el cuello débil, 86,8% con fuerza normal (Pavey 2026). El test mide velocidad, suavidad y balanceo fuera del plano, siguiendo a Pancani 2017. De momento solo se ha comprobado con movimiento sintético; todavía no cambia el pronóstico.",
  pathPassive: "Monitorización pasiva",
  pathPassiveShort: "Giros de cabeza del día a día con auriculares, comparados con la propia línea base de la persona",
  pathPassiveBody:
    "En simulación, el ajuste más estricto da unas 0,6 alertas falsas por persona y año y detecta un descenso del 2% semanal en aproximadamente 1,5 meses. Una alerta solo pide hacer el test del cuello de 60 segundos. Todo es simulado: aún no existen datos reales de auriculares.",
  pathVoice: "Voz (pa-ta-ka)",
  pathVoiceShort: "Repetición de sílabas grabada en el navegador; el audio no sale del dispositivo",
  synthetic: "Sintético",

  evidenceH: "Evaluado con personas que el modelo nunca vio",
  evidenceP:
    "PRO-ACT reúne {patients} personas con ELA y {visits} visitas de ensayos ya terminados. El modelo se entrenó con el 80% de los pacientes y se evaluó con el 20% restante.",
  evidenceFig: "Cómo ordena el pronóstico quién alcanza antes cada umbral (índice C)",
  cIndexHelp: "Índice C: 0,5 es lanzar una moneda, 1,0 es un orden perfecto.",
  rowNutFollow: "Nutrición, visitas de seguimiento",
  rowNivFollow: "Soporte respiratorio, visitas de seguimiento",
  rowNutVisits: "Nutrición, de la visita 1 a la 3 y siguientes",
  rowNivVisits: "Soporte respiratorio, de la visita 1 a la 3 y siguientes",
  legendOnce: "Predicho una vez, en la primera visita",
  legendUpdated: "Actualizado en cada visita",
  legendV1: "Visita 1",
  legendV3: "Visita 3 y siguientes",
  whichFirstH: "Qué llega antes",
  whichFirstBody:
    "AUC {auc} (IC 95% {lo} a {hi}) en pacientes reservados cuyo orden de eventos se conoce. Calibrado en promedio: {pred}% predicho, {obs}% observado.",
  evidenceCaveat: "Desenlaces indirectos, participantes de ensayos, solo validación interna.",
  seeValidation: "La validación completa del modelo está en el panel, en la pestaña «Validación del modelo».",
  provSource: "Fuente",
  provData: "Datos",
  provRows: "Evaluado con",
  provCmd: "Reproducir",
  provReal: "PRO-ACT real, pacientes reservados",
  showSource: "Ver la fuente de {what}",

  howH: "De una visita a un plan",
  stepVisit: "Visita",
  stepVisitBody: "Ítems ALSFRS-R, peso y CVF, tal como se recogen en consulta",
  stepModels: "Dos modelos de supervivencia",
  stepModelsBody: "Uno para nutrición y otro para soporte respiratorio, reajustados en cada visita",
  stepCurves: "Dos curvas",
  stepCurvesBody: "La probabilidad de alcanzar cada umbral en los próximos meses, con un intervalo del 80%",
  stepFirst: "Qué antes",
  stepFirstBody: "La probabilidad de que los criterios respiratorios lleguen antes que el umbral nutricional",
  stepDate: "Fecha para actuar",
  stepDateBody: "El primer día con un 25% de probabilidad de haber alcanzado alguno de los dos umbrales",
  stepNotes: "Notas",
  stepNotesBody: "Una para la neuróloga o el neurólogo, y otra más cercana para la persona y su familia",

  builtH: "Hecho en un fin de semana por cinco personas y sus agentes",
  builtP:
    "Cada uno de nosotros dirigía varios agentes de programación con IA. Tomaban tickets de una cola compartida, probaban y fusionaban sus propios cambios, y nos preguntaban cuando una decisión necesitaba a una persona. Nosotros respondíamos y revisábamos la ciencia.",
  builtTickets: "tickets",
  builtPrs: "cambios fusionados",
  builtQuestions: "preguntas para nosotros",
  builtAsOf: "Datos de GitHub del {when}, hora de Barcelona.",
  builtRule: "Cada número de esta página sale de código del repositorio, con el comando para reproducirlo en paper/results/.",

  limitsH: "Lo que no es",
  limit1: "No es un producto sanitario. Es un prototipo de investigación, hecho para comentarlo con clínicos.",
  limit2: "Desenlaces indirectos. PRO-ACT no tiene fechas de gastrostomía ni de ventilación, así que los eventos son umbrales de puntuaciones, peso y CVF.",
  limit3: "Población de ensayos. Las personas de PRO-ACT eran, de media, más jóvenes y progresaban más despacio que las que se ven en consulta.",
  limit4: "Solo validación interna. Aún no hay cohorte externa ni clínica.",
  limit5: "Las partes de cuello, voz y auriculares son prototipos de viabilidad y no cambian el pronóstico.",
  footChallenge: "bitsxLaMarató 2026, FIB-UPC, Barcelona. Reto propuesto por el IDIBELL:",
  footChallengeTitle: "Menjar i respirar amb seguretat: quan és el moment de la gastrostomia en l'ELA?",
  footData: "Los pacientes de la demo son sintéticos. No se guardan ni se muestran datos de pacientes.",
};

const ca: Record<LKey, string> = {
  skip: "Salta al contingut",
  proto: "Prototip de recerca, no és un producte sanitari",
  openDashboard: "Obre el tauler",
  tryNeck: "Prova el test del coll",
  language: "Idioma",
  motion: "Moviment",
  calm: "Serè",
  bold: "Intens",

  h1a: "Sonda d'alimentació o suport respiratori.",
  h1b: "Què arriba abans, i quan.",
  lede:
    "En l'ELA, els músculs d'empassar i els de respirar s'afebleixen a ritmes diferents. ALS Compass llegeix una visita clínica normal i pronostica totes dues coses, perquè l'equip pugui planificar la gastrostomia mentre encara és segura.",
  heroFact: "Entrenat i avaluat amb {n} persones amb ELA de PRO-ACT, la base de dades oberta d'assajos d'ELA més gran.",
  heroCanvas:
    "Una motoneurona esquemàtica dibuixada amb punts de llum. Un senyal entra per les dendrites, el cos cel·lular arriba al llindar i l'impuls salta de node en node per l'axó fins al múscul. Els punts s'apaguen a poc a poc, com deixen de funcionar les motoneurones en l'ELA; els punts apagats no transmeten senyal. El nombre de punts no canvia.",
  figNeuron: "Motoneurona, esquema",
  phInput: "L'entrada viatja per les dendrites",
  phSoma: "El cos cel·lular arriba al llindar",
  phAxon: "L'impuls salta de node en node per l'axó",
  phMuscle: "El senyal arriba al múscul",
  phFewer: "Arriben menys senyals al múscul",
  phRest: "En repòs",
  pause: "Atura l'animació",
  play: "Reprèn l'animació",

  problemH: "L'ordre importa tant com la data",
  problemP1:
    "Una gastrostomia és una sonda d'alimentació que es col·loca a través de l'abdomen. És més senzilla i segura mentre la respiració encara és bona. Quan la respiració comença a fallar, la guia europea demana començar abans el suport respiratori (ventilació no invasiva, VNI).",
  problemP2:
    "Per això cada visita planteja les mateixes dues preguntes: quant falta perquè menjar deixi de ser segur, i quant perquè la respiració necessiti ajuda. Avui no hi ha cap eina que respongui totes dues alhora.",
  claimEan1: "Si la respiració falla, començar primer la VNI i fer la gastrostomia quan la persona ja estigui adaptada a la VNI.",
  claimEan2: "Parlar de la gastrostomia aviat i tornar-ne a parlar periòdicament. Un cop indicada, s'ha de fer sense demora.",
  claimLizio:
    "El model de referència d'aquest repte prediu la gastrostomia a sis mesos, una sola vegada, a partir d'una visita (263 pacients, tres centres italians). No tracta el suport respiratori com un desenllaç que hi competeix.",

  explodedH: "Dos sistemes, dos rellotges",
  explodedP:
    "L'ELA afebleix els músculs d'empassar i els de respirar, gairebé mai al mateix ritme. El pronòstic segueix cada sistema davant del seu propi llindar.",
  explodedHint: "Desplaça't per separar els dos sistemes",
  layerBulbarName: "Deglució",
  layerBulbarParts: "Llengua, gola i esòfag",
  layerBulbarOut: "Llindar nutricional",
  layerBulbarRule: "Pèrdua de pes del 10% o més, o puntuació de deglució ALSFRS-R de 2 o menys",
  layerRespName: "Respiració",
  layerRespParts: "Diafragma i pulmons",
  layerRespOut: "Criteris de suport respiratori (VNI)",
  layerRespRule: "CVF per sota del 50% del teòric, o ortopnea o insuficiència respiratòria ALSFRS-R de 3 o menys",
  proxyNote:
    "Són llindars indirectes: PRO-ACT no registra dates de sonda ni de ventilació. Els talls de pèrdua de pes del 10% i de CVF del 50% segueixen fonts publicades; els talls dels ítems ALSFRS-R són una suposició nostra.",
  partTongue: "Llengua",
  partPharynx: "Faringe",
  partOesophagus: "Esòfag",
  partTrachea: "Tràquea",
  partLungs: "Pulmons",
  partDiaphragm: "Diafragma",
  anatomyAlt:
    "Vista lateral del cap, el coll i el tòrax. Les estructures de la deglució (llengua, faringe, esòfag) se separen cap amunt en blau; les de la respiració (pulmons, diafragma) se separen cap avall en taronja.",

  sliderH: "El pronòstic es mou quan la persona canvia",
  sliderFig: "Probabilitat d'haver arribat a cada llindar, pacient de demostració S0001",
  sliderHint: "Arrossega el control, o fes servir les fletxes del teclat, per comparar la visita 1 amb la visita 3.",
  sliderLabel: "Compara el pronòstic de la visita 1 i la visita 3",
  visit1: "Visita 1, mes 0",
  visit3: "Visita 3, mes 6",
  axisX: "Mesos des de la visita 1",
  axisY: "Probabilitat",
  nutritionLine: "Nutrició",
  nivLine: "Suport respiratori",
  reachedAt: "assolit a la visita 3",
  sumV1:
    "A la visita 1 (ALSFRS-R {total}, deglució {sw}, CVF {fvc}%), tots dos llindars queden a més d'un any: nutrició en uns {nut} mesos, suport respiratori en uns {niv}. Probabilitat que la respiració arribi abans: {p}%.",
  sumV3:
    "A la visita 3 (ALSFRS-R {total}, deglució {sw}, pes {wt}% respecte a l'inici, CVF {fvc}%), la puntuació de deglució ja ha arribat al llindar nutricional. El suport respiratori queda ara a uns {niv} mesos, així que encara hi ha temps de col·locar la sonda abans de la VNI.",
  sliderSynthetic: "Pacient sintètic",
  sliderSource:
    "Pacient: fixtures/patient_example.json. Pronòstics del model entrenat amb la cohort sintètica, generats el {date} amb {cmd}.",

  pathwaysH: "Què segueix",
  pathNutrition: "Nutrició",
  pathNutritionShort: "Quan és probable que s'obri la finestra de la gastrostomia",
  pathNutritionBody:
    "A partir del pes, els ítems de deglució i parla i la subpuntuació bulbar, el model pronostica quan la pèrdua de pes arriba al 10% o la deglució arriba a 2. El tauler ho converteix en una data límit per actuar: el primer dia amb un 25% de probabilitat que s'hagi assolit algun dels dos llindars.",
  pathBreathing: "Respiració",
  pathBreathingShort: "Quan és probable que es compleixin els criteris de suport respiratori",
  pathBreathingBody:
    "A partir de la CVF (% del teòric) i els ítems respiratoris, pronostica quan la CVF baixa del 50% o l'ortopnea o la insuficiència respiratòria arriben a 3. També dona la probabilitat que la respiració arribi abans, que decideix l'ordre dels dos procediments.",
  pathNeck: "Test del coll (NeckSense)",
  pathNeckShort: "Un test de 60 segons de moviment del cap amb la càmera d'un mòbil o portàtil",
  pathNeckBody:
    "La feblesa en flexionar el coll va amb menys capacitat respiratòria: CVF del 70,0% del teòric amb el coll feble, 86,8% amb força normal (Pavey 2026). El test mesura velocitat, suavitat i balanceig fora del pla, seguint Pancani 2017. De moment només s'ha comprovat amb moviment sintètic; encara no canvia el pronòstic.",
  pathPassive: "Monitoratge passiu",
  pathPassiveShort: "Girs de cap del dia a dia amb auriculars, comparats amb la línia base de la mateixa persona",
  pathPassiveBody:
    "En simulació, l'ajust més estricte dona unes 0,6 alertes falses per persona i any i detecta un descens del 2% setmanal en aproximadament 1,5 mesos. Una alerta només demana fer el test del coll de 60 segons. Tot és simulat: encara no hi ha dades reals d'auriculars.",
  pathVoice: "Veu (pa-ta-ka)",
  pathVoiceShort: "Repetició de síl·labes enregistrada al navegador; l'àudio no surt del dispositiu",
  synthetic: "Sintètic",

  evidenceH: "Avaluat amb persones que el model no havia vist mai",
  evidenceP:
    "PRO-ACT aplega {patients} persones amb ELA i {visits} visites d'assajos ja acabats. El model es va entrenar amb el 80% dels pacients i es va avaluar amb el 20% restant.",
  evidenceFig: "Com ordena el pronòstic qui arriba abans a cada llindar (índex C)",
  cIndexHelp: "Índex C: 0,5 és tirar una moneda, 1,0 és un ordre perfecte.",
  rowNutFollow: "Nutrició, visites de seguiment",
  rowNivFollow: "Suport respiratori, visites de seguiment",
  rowNutVisits: "Nutrició, de la visita 1 a la 3 i següents",
  rowNivVisits: "Suport respiratori, de la visita 1 a la 3 i següents",
  legendOnce: "Predit una vegada, a la primera visita",
  legendUpdated: "Actualitzat a cada visita",
  legendV1: "Visita 1",
  legendV3: "Visita 3 i següents",
  whichFirstH: "Què arriba abans",
  whichFirstBody:
    "AUC {auc} (IC 95% {lo} a {hi}) en pacients reservats amb l'ordre d'esdeveniments conegut. Calibrat de mitjana: {pred}% predit, {obs}% observat.",
  evidenceCaveat: "Desenllaços indirectes, participants d'assajos, només validació interna.",
  seeValidation: "La validació completa del model és al tauler, a la pestanya «Validació del model».",
  provSource: "Font",
  provData: "Dades",
  provRows: "Avaluat amb",
  provCmd: "Reprodueix",
  provReal: "PRO-ACT real, pacients reservats",
  showSource: "Mostra la font de {what}",

  howH: "D'una visita a un pla",
  stepVisit: "Visita",
  stepVisitBody: "Ítems ALSFRS-R, pes i CVF, tal com es recullen a la consulta",
  stepModels: "Dos models de supervivència",
  stepModelsBody: "Un per a nutrició i un altre per a suport respiratori, reajustats a cada visita",
  stepCurves: "Dues corbes",
  stepCurvesBody: "La probabilitat d'arribar a cada llindar en els mesos vinents, amb un interval del 80%",
  stepFirst: "Què abans",
  stepFirstBody: "La probabilitat que els criteris respiratoris arribin abans que el llindar nutricional",
  stepDate: "Data per actuar",
  stepDateBody: "El primer dia amb un 25% de probabilitat d'haver arribat a algun dels dos llindars",
  stepNotes: "Notes",
  stepNotesBody: "Una per a la neuròloga o el neuròleg, i una altra més propera per a la persona i la seva família",

  builtH: "Fet en un cap de setmana per cinc persones i els seus agents",
  builtP:
    "Cadascú de nosaltres dirigia diversos agents de programació amb IA. Agafaven tiquets d'una cua compartida, provaven i fusionaven els seus propis canvis, i ens preguntaven quan una decisió necessitava una persona. Nosaltres responíem i revisàvem la ciència.",
  builtTickets: "tiquets",
  builtPrs: "canvis fusionats",
  builtQuestions: "preguntes per a nosaltres",
  builtAsOf: "Dades de GitHub del {when}, hora de Barcelona.",
  builtRule: "Cada número d'aquesta pàgina surt de codi del repositori, amb l'ordre per reproduir-lo a paper/results/.",

  limitsH: "El que no és",
  limit1: "No és un producte sanitari. És un prototip de recerca, fet per comentar-lo amb clínics.",
  limit2: "Desenllaços indirectes. PRO-ACT no té dates de gastrostomia ni de ventilació, així que els esdeveniments són llindars de puntuacions, pes i CVF.",
  limit3: "Població d'assajos. Les persones de PRO-ACT eren, de mitjana, més joves i progressaven més a poc a poc que les que es veuen a la consulta.",
  limit4: "Només validació interna. Encara no hi ha cohort externa ni clínica.",
  limit5: "Les parts de coll, veu i auriculars són prototips de viabilitat i no canvien el pronòstic.",
  footChallenge: "bitsxLaMarató 2026, FIB-UPC, Barcelona. Repte proposat per l'IDIBELL:",
  footChallengeTitle: "Menjar i respirar amb seguretat: quan és el moment de la gastrostomia en l'ELA?",
  footData: "Els pacients de la demo són sintètics. No es desen ni es mostren dades de pacients.",
};

const STRINGS: Record<Lang, Record<LKey, string>> = { en, es, ca };

/** `const s = useS(); s("h1a")`: landing copy in the current language. */
export function useS() {
  const lang = useLang();
  return (key: LKey) => STRINGS[lang][key];
}
