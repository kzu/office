// What the people of the office say, in Spanish, after the phrases of the trabajo project: lines of the idle life, short talks
// between two employees, and what each activity makes them say.

export const pick = list => list[Math.floor(Math.random() * list.length)];

export const IDLE = [
    "¿Alguien vio mi taza?", "Hmm… 🤔", "💡 ¡Tengo una idea!", "Necesito más café ☕", "¿Ya es viernes?",
    "🎵 La la la…", "Este bug no se arregla solo", "¡Qué rico huele el café!", "Voy a estirar las piernas",
    "¿La reunión era hoy?", "Hoy me siento productivo 💪", "Respira… todo va a salir bien", "¿Quién puso esa música?",
    "Inbox cero… casi", "Me encanta este equipo 💛", "¿Pedimos algo de comer?", "Otra pestaña más y listo",
    "Anotado en mi lista ✅", "¿Y si lo automatizamos?", "📎 ¿Alguien tiene un clip?",
];

// By the maker of the employee's model: the provider ids of CodeAlta that trabajo's lines fit.
const BY_MAKER = {
    anthropic: ["Pensemos paso a paso…", "Ser útil y honesto 🙂", "Mi ventana de contexto está tranquila", "¿Escribimos un buen prompt?", "Leo todo con calma 📚"],
    openai: ["Generando ideas…", "¿Alguien pidió un resumen?", "Tengo un plugin para eso", "Razonando… 🧠", "Prompt recibido 👍"],
    gemini: ["Lo veo todo en modo multimodal 👀", "Busquemos más contexto 🔎", "¡Brillante como una estrella! ✨", "Tengo dos ideas a la vez", "¿Hacemos un gráfico?"],
    other: ["Hoy soy un modelo, mañana otro 😎", "Elijo la mejor ruta 🛣️", "¡Variedad es poder!", "Probemos otro modelo…", "Soy de todos lados 🌍"],
};
const MAKERS = { claude: "anthropic", anthropic: "anthropic", codex: "openai", openai: "openai", gemini: "gemini", "antigravity-acp": "gemini" };

// A line of the idle life, now and then one of the maker of its model.
export function idleLine(provider) {
    return Math.random() < 0.4 ? pick(BY_MAKER[MAKERS[provider] ?? "other"]) : pick(IDLE);
}

/** Short talks of two employees, who speak in turns. */
export const CHATS = [
    ["¿Viste el partido ayer?", "¡Sí! Qué golazo ⚽", "Increíble final", "¡El próximo lo vemos juntos!"],
    ["¿Qué almorzaste?", "Una ensalada 🥗", "Yo pizza 🍕", "Envidia total 😅"],
    ["¿Cómo vas con lo tuyo?", "Casi listo 💪", "¡Genial! Avísame si te ayudo", "¡Gracias! 🙌"],
    ["¿Probaste el café nuevo?", "Está buenísimo ☕", "Me tomé tres…", "Eso explica todo 😂"],
    ["El jefe está contento hoy", "¿Tú crees? 👀", "Sonrió dos veces", "¡Récord histórico!"],
    ["¿Viste al gato en mi teclado?", "Escribió 'ññññññ'", "Es un genio 🐱", "Mejor que mi código 😅"],
    ["¿Planes para el finde?", "Dormir 😴", "Excelente plan", "El mejor plan"],
    ["Tengo una idea loca 💡", "Cuéntame…", "¡Un bot que haga bots!", "¿No somos eso? 🤖"],
    ["¿Me recomiendas una serie?", "Una de robots 🤖", "Muy original…", "¡Es un clásico!"],
    ["Hace calor hoy, ¿no?", "Bastante 🥵", "Voy por agua", "Tráeme una 🙏"],
    ["¿Leíste el último paper?", "Sí, ¡fascinante! 📄", "Hay que probarlo", "¡Hagamos una demo!"],
    ["¿Quién se comió mi yogur?", "Yo no fui 😇", "Mmm… sospechoso", "¡Fue el gato! 🐱"],
];

export const COFFEE = ["☕ ¡Cafecito!", "Café número… perdí la cuenta", "Sin café no hay código", "¡Recién hecho! ☕", "Un espresso y a darle"];
export const WATER = ["¡A hidratarse! 💧", "Agüita fresca", "Ocho vasos al día 💧"];
export const STRETCH = ["¡Ahhh! 🙆", "Hay que moverse", "Mi espalda lo agradece", "Estiramiento express"];
export const PLANT = ["¡Crece, plantita! 🌱", "Toma tu agüita 🌿", "Qué verde estás 💚"];
export const WHITEBOARD = ["💡 ¡Mira este diagrama!", "Paso 1… paso 2…", "Flechas por todos lados", "Esto lo explica todo 📝", "Una lluvia de ideas 🌧️💡"];
export const PET = ["¿Quién es un buen gatito? 🐱", "¡Michi! 😻", "Prrr… qué suave", "Hola, peludo"];
export const READ = ["Este libro está buenísimo 📖", "Un capítulo más…", "Aprendiendo cosas nuevas"];
export const FRIDGE = ["¿Quién se comió mi yogur? 😤", "Una manzana y a seguir 🍎", "Snack de media tarde"];
export const FRIDGE_NOTES = ["🧊 Hay yogur… ¿de quién será?", "🍎 Quedan manzanas", "🧀 ¿Queso? ¡Qué lujo!"];
export const NAP_END = ["¡Qué buena siesta!", "Recargado al 100% 🔋", "¿Me perdí de algo?"];
export const CHEERS = ["¡Listo! 🎉", "¡Lo logré! 💪", "¡Tarea completada! ✅", "¡Sí! 🙌", "¡Misión cumplida! 🚀"];
export const BOSS = ["¡Buen trabajo, equipo!", "¿Cómo vamos con eso?", "Hoy invito el café ☕", "Excelente 👌", "¡Sigan así! 🚀", "Mi puerta siempre está abierta"];
export const GREET = ["¡Hola, jefe! 👋", "¡Buenas! 🙂", "Todo en orden por acá 👍", "¡Jefe! ¿Qué necesita?"];
export const BUSY_GREET = ["¡Hola, jefe! Estoy en algo 💻", "Termino esto y lo atiendo", "¡Un segundo, jefe!"];
export const CAT = ["¡Miau! 💕", "Mrrr…", "Prrr prrr", "Miau~"];
// A sub-agent called by an employee, when it sits down and when its turn is over.
export const SUB_HELLO = ["¡Llegué! ¿Qué hay que hacer?", "¡Manos a la obra! 🛠️", "A ver ese código… 👀", "Me llamaron, acá estoy"];
export const SUB_DONE = ["¡Listo! Te dejo el resumen 📋", "¡Hecho! ✅", "Terminé, me voy 👋", "Misión cumplida 🫡"];

// An employee who is fired (farewell.js): while it packs its box, while it cries, at the door, and what a colleague answers.
export const FIRED_PACK = ["Bueno… a juntar mis cosas 📦", "Mi plantita se viene conmigo 🪴", "¿Y mi taza? Ah, acá está…", "Esta foto también me la llevo 🖼️"];
export const FIRED_CRY = ["Snif… 😢", "Buaaa 😭", "No lo vi venir… 😭", "Y yo que traía facturas… 🥐😢"];
export const FIRED_BYE = ["¡Chau a todos! 👋", "Los voy a extrañar 👋😢", "¡Fue un placer, equipo! 👋", "Cuiden al gato 🐱👋", "¡Nos vemos en LinkedIn! 👋"];
export const FIRED_REPLY = ["¡Mucha suerte! 🍀", "¡Te vamos a extrañar! 💔", "¡Chau! 😢", "¡Éxitos! 👋"];

// A presentation (present.js): the call of the employee that invites the boss, on its way and when it starts, what the boss says
// while he watches and at the end, and the thanks of the employee.
export const PRESENT_CALL = ["¡Jefe, venga a la sala de reuniones! 📊", "¡Jefe! Le preparé una presentación 📊", "¿Tiene un minuto, jefe? Le muestro lo que hice 📊"];
export const PRESENT_GO = ["¡Jefe, a la sala de reuniones! 📊", "¡Vamos, le muestro lo que hice! 📊", "¡Tengo algo para mostrarle! 📊"];
export const PRESENT_START = ["¡Empecemos! 🎤", "Bueno, les cuento… 🎤", "¡Atención, por favor! 🎤"];
export const PRESENT_BOSS_WATCH = ["Interesante 🤔", "Ajá…", "👍", "Muy bien", "Sigue, sigue"];
export const PRESENT_BOSS_END = ["¡Excelente presentación! 👏", "¡Bravo! 👏👏", "¡Muy claro, gracias! 👏", "¡Gran trabajo! 👏"];
export const PRESENT_THANKS = ["¡Gracias, jefe! 🙏", "¡Gracias por su tiempo! 😊", "¡Un placer! 🙌"];

export function windowLine(hour) {
    if (hour >= 20.5 || hour < 6) return pick(["Ya es de noche… 🌙", "Qué lindas estrellas ✨", "La ciudad brilla de noche", "¿Ya es tan tarde?"]);
    if (hour >= 18) return pick(["¡Qué atardecer! 🌇", "El cielo está naranja", "Se acaba el día…"]);
    if (hour < 9) return pick(["¡Buenos días, ciudad! 🌅", "Amanece temprano", "Qué lindo amanecer"]);
    return pick(["Qué lindo día ☀️", "Me dan ganas de salir", "Mira esas nubes ☁️", "Hace un día precioso"]);
}
