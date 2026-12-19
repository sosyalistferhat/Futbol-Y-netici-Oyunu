// Multilingual dynamic male football commentator powered by browser Web Speech API (speechSynthesis).
// Automatically adapts to navigator.language (tr, en, es, de, fr, pt, etc.) with zero API cost.

export type CommentaryEventType =
  | 'kickoff'
  | 'halftime'
  | 'fulltime'
  | 'goal'
  | 'post'
  | 'save'
  | 'danger'
  | 'long_shot'
  | 'through_pass'
  | 'wing_pass'
  | 'dribble'
  | 'corner'
  | 'free_kick'
  | 'yellow'
  | 'red';

export interface CommentaryPayload {
  type: CommentaryEventType;
  playerName?: string;
  assistName?: string;
  clubName?: string;
  homeName?: string;
  awayName?: string;
  homeGoals?: number;
  awayGoals?: number;
  reason?: string;
  fastMode?: boolean;
}

type LangCode = 'tr' | 'en' | 'es' | 'de' | 'fr' | 'pt';

const BCP47_MAP: Record<LangCode, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  fr: 'fr-FR',
  pt: 'pt-PT',
};

let cachedVoiceLang: string | null = null;
let cachedVoice: SpeechSynthesisVoice | null = null;
let lastSpokenAt = 0;
let lastUrgency = 0;
const lastPhraseIdxMap: Record<string, number> = {};

const MALE_VOICE_HINTS = [
  'tolga',
  'cem',
  'kaan',
  'mehmet',
  'ahmet',
  'mustafa',
  'male',
  'erkek',
  'david',
  'mark',
  'daniel',
  'george',
  'alex',
  'thomas',
  'paul',
  'pablo',
  'jorge',
  'diego',
  'stefan',
  'hans',
  'henri',
  'nicolas',
  'guillaume',
  'tiago',
  'cristiano',
  'guy',
  'ryan',
  'andrew',
  'christopher',
  'brian',
];

const FEMALE_VOICE_HINTS = [
  'yelda',
  'filiz',
  'seda',
  'zeynep',
  'emel',
  'aysel',
  'female',
  'kadın',
  'kadin',
  'woman',
  'samantha',
  'victoria',
  'karen',
  'susan',
  'zira',
  'hazel',
  'jenny',
  'aria',
  'monica',
  'helena',
  'laura',
  'katja',
  'hedda',
  'amélie',
  'amelie',
  'hortense',
  'julie',
  'joana',
  'ines',
  'lucia',
  'maria',
  'anna',
  'sofia',
  'emma',
];

export function detectCommentatorLanguage(): { code: LangCode; bcp47: string } {
  if (typeof navigator === 'undefined') return { code: 'tr', bcp47: 'tr-TR' };
  const raw = (navigator.languages?.[0] || navigator.language || 'tr-TR').trim();
  const short = raw.slice(0, 2).toLowerCase();
  if (short === 'tr' || short === 'en' || short === 'es' || short === 'de' || short === 'fr' || short === 'pt') {
    return { code: short, bcp47: raw.includes('-') ? raw : BCP47_MAP[short] };
  }
  return { code: 'en', bcp47: raw || 'en-US' };
}

function scoreMaleVoice(v: SpeechSynthesisVoice, bcp47: string): number {
  const vLang = v.lang.toLowerCase();
  const target = bcp47.toLowerCase();
  const prefix = target.slice(0, 2);
  let score = 0;

  if (vLang === target) score += 40;
  else if (vLang.startsWith(prefix)) score += 25;
  else return -100;

  const lowerName = `${v.name} ${v.voiceURI}`.toLowerCase();
  if (MALE_VOICE_HINTS.some((h) => lowerName.includes(h))) score += 30;
  if (FEMALE_VOICE_HINTS.some((h) => lowerName.includes(h))) score -= 35;
  if (v.localService) score += 4;
  return score;
}

function resolveVoice(bcp47: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (cachedVoice && cachedVoiceLang === bcp47) return cachedVoice;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    let best: SpeechSynthesisVoice | null = null;
    let bestScore = -99;
    for (let i = 0; i < voices.length; i++) {
      const sc = scoreMaleVoice(voices[i], bcp47);
      if (sc > bestScore) {
        bestScore = sc;
        best = voices[i];
      }
    }
    cachedVoice = best;
    cachedVoiceLang = bcp47;
    return cachedVoice;
  } catch {
    return null;
  }
}

function pickLineUnique(key: string, lines: string[]): string {
  if (lines.length === 0) return '';
  if (lines.length === 1) return lines[0];
  const prevIdx = lastPhraseIdxMap[key];
  let idx = Math.floor(Math.random() * lines.length);
  if (idx === prevIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length;
  }
  lastPhraseIdxMap[key] = idx;
  return lines[idx] ?? lines[0];
}

function buildPhrase(lang: LangCode, p: CommentaryPayload): string {
  const player = p.playerName || '';
  const assist = p.assistName || '';
  const club = p.clubName || '';
  const home = p.homeName || '';
  const away = p.awayName || '';
  const score = `${p.homeGoals ?? 0} - ${p.awayGoals ?? 0}`;
  const reason = p.reason || '';
  const key = `${lang}_${p.type}`;

  switch (lang) {
    case 'tr':
      switch (p.type) {
        case 'kickoff':
          return pickLineUnique(key, [
            `Hakem düdüğü çaldı! ${home} ve ${away} mücadelesi başlıyor!`,
            `Ve maç başladı! ${home} ile ${away} arasında dev randevu!`,
            `Santra yapıldı! ${home} - ${away} maçında ilk düdük çaldı!`,
          ]);
        case 'halftime':
          return pickLineUnique(key, [
            `İlk yarı sona erdi. Skor ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}.`,
            `Hakem ilk 45 dakikayı bitirdi! Soyunma odasına ${score} ile gidiliyor.`,
          ]);
        case 'fulltime':
          return pickLineUnique(key, [
            `Son düdük geldi! Maç ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0} sona erdi!`,
            `Ve hakem maçı bitirdi! Stadyumda skor ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}!`,
          ]);
        case 'goal':
          return assist
            ? pickLineUnique(key, [
                `Goooool! ${club} golü buluyor! ${assist} mükemmel pas verdi, ${player} ağları havalandırdı! Skor ${score}!`,
                `Muhteşem gol! ${assist} harika hazırladı, ${player} tek vuruşla kaleciyi çaresiz bıraktı! ${score}!`,
                `Goooool! ${player} ağları sarstı! ${assist} asist yaptı, ${club} tribünleri ayakta! Skor ${score}!`,
                `Top ağlarda! ${club} golü ${player} ile buldu, pas ${assist}'tan geldi! ${score}!`,
              ])
            : pickLineUnique(key, [
                `Goooool! Muhteşem bir vuruşla ağları sarstı! ${player}, ${club} adına golü attı! Skor ${score}!`,
                `İnanılmaz gol! ${player} harika bitirdi, ${club} öne geçiyor! Skor ${score}!`,
                `Goooool! ${player} affetmedi, tribünler yıkılıyor! ${club} golü buldu: ${score}!`,
                `Süper gol! ${player} kalecinin uzanamayacağı köşeye yolladı! Skor ${score}!`,
              ]);
        case 'post':
          return pickLineUnique(key, [
            `Direkten döndü, stadyum ayağa kalktı! ${player} sert vurdu ama direk izin vermedi!`,
            `İnanılmaz an! ${player} nefis vurdu, top direkten oyun alanına geri geldi!`,
            `Direk sarsıldı! ${player} gole çok yaklaştı, nefesler tutuldu!`,
            `Çataldan döndü! ${player}'ın füzesinde şans savunmanın yanındaydı!`,
            `Ah be direk! ${player} harika vurdu ama çerçeveyi kıl payı kaçırdı!`,
          ]);
        case 'save':
          return pickLineUnique(key, [
            `İnanılmaz bir kurtarış, kaleci devleşti! ${player} mutlak golü önledi!`,
            `Müthiş kurtarış! ${player} köşeye uzandı ve topu parmak uçlarıyla çeldi!`,
            `Harika refleks! ${player} kalesinde adeta duvar ördü!`,
            `Ne kurtarış ama! ${player} son anda uçarak takımını ayakta tuttu!`,
            `Kaleciden altın değerinde hamle! ${player} mutlak bir gole izin vermedi!`,
          ]);
        case 'danger':
          return pickLineUnique(key, [
            `Ceza sahasına sokuldu, ${player} şut açısı arıyor!`,
            `${club} çok tehlikeli geliyor, ${player} ceza sahasında boşluk buldu!`,
            `Büyük tehlike! ${player} kaleyi gördü, savunma panik halinde!`,
            `${player} ceza yayı üzerinde topla buluştu, şut gelebilir!`,
            `Tehlikeli atak! ${club} kaleye yaklaştı, tribünler ayakta!`,
          ]);
        case 'long_shot':
          return pickLineUnique(key, [
            `${player} ceza sahası dışından çok sert vuruyor!`,
            `${player} kaleyi yokladı, uzak mesafeden adeta füze gönderdi!`,
            `Müthiş şut denemesi! ${player} uzaklardan şansını denedi!`,
            `${player} ayağının üstüyle sert vurdu, top kaleye yöneldi!`,
            `Uzak mesafeden bomba gibi bir vuruş ${player}'dan!`,
          ]);
        case 'through_pass':
          return pickLineUnique(key, [
            `Harika bir ara pası! ${player} savunmanın arkasına sarktı!`,
            `Nefis ara pası! ${club} tek pasta defansı deldi, ${player} hareketlendi!`,
            `Savunma arkasına muhteşem bir top! ${player} hızla ilerliyor!`,
            `Akıl dolu pas! ${player} boş alana kaçtı, tehlike büyüyor!`,
            `Savunma çizgisini kıran pas! ${player} kaleciyle karşı karşıya kalabilir!`,
          ]);
        case 'wing_pass':
          return pickLineUnique(key, [
            `${club} kanattan hızlı açılıyor, tehlikeli atak!`,
            `Oyunu genişleten harika bir pas! ${player} kanatta topla buluştu!`,
            `${club} ters kanada uzun oynadı, ${player} hızlanıyor!`,
            `Kanat organizasyonu! ${player} çizgiye doğru sarktı!`,
            `Boş kanada müthiş top! ${club} hücumu genişletti!`,
          ]);
        case 'dribble':
          return pickLineUnique(key, [
            `${player} rakibini nefis bir çalımla geçti!`,
            `Şık bilek hareketi! ${player} birebirde sıyrılıyor!`,
            `Harika çalım! ${player} rakibini ekarte edip içeri kat etti!`,
            `${player} hızıyla rakibini geride bıraktı, büyük alkış alıyor!`,
            `Mükemmel birebir becerisi! ${player} savunmayı oyundan düşürdü!`,
          ]);
        case 'corner':
          return pickLineUnique(key, [
            `${club} köşe vuruşu kullanacak, ceza sahasında büyük heyecan!`,
            `Köşe gönderinde hareketlilik! ${club} uzun oyuncularını ileri çıkardı!`,
            `Korner atışı! ${club} duran toptan gol arıyor!`,
          ]);
        case 'free_kick':
          return pickLineUnique(key, [
            `Kritik noktadan serbest vuruş! ${club} baraj karşısında!`,
            `Tehlikeli bölgeden frikik! ${club} doğrudan kaleyi düşünebilir!`,
            `Hakem düdüğünü çaldı, ${club} çok kritik bir serbest vuruş kazandı!`,
          ]);
        case 'yellow':
          return pickLineUnique(key, [
            `Sarı kart! ${player}${reason ? `, ${reason} nedeniyle` : ''} uyarıldı.`,
            `Hakem elini cebine attı, ${player} sarı kart görüyor!`,
            `Sert müdahale sonrası ${player} sarı kartla cezalandırıldı.`,
          ]);
        case 'red':
          return pickLineUnique(key, [
            `Kırmızı kart! ${player}${reason ? `, ${reason} sonrası` : ''} oyun dışında kalıyor!`,
            `Hakem kırmızı kartını çıkardı! ${player} takımını sahada eksik bırakıyor!`,
          ]);
      }
      break;

    case 'es':
      switch (p.type) {
        case 'kickoff':
          return pickLineUnique(key, [
            `¡Pitido inicial! ¡Arranca el partido entre ${home} y ${away}!`,
            `¡Comienza el espectáculo! ${home} frente a ${away} ya rueda el balón!`,
          ]);
        case 'halftime':
          return `Final del primer tiempo. Marcador ${score}.`;
        case 'fulltime':
          return `¡Final del partido! ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}.`;
        case 'goal':
          return pickLineUnique(key, [
            `¡Gooool de ${club}! ¡Impresionante remate de ${player} para sacudir las redes! ¡${score}!`,
            `¡Qué golazo de ${player}! ¡${club} celebra en todo lo alto! ¡Marcador ${score}!`,
            `¡Al fondo de la red! ¡${player} define con clase para ${club}! ¡${score}!`,
          ]);
        case 'post':
          return pickLineUnique(key, [
            `¡Al palo! ¡El disparo de ${player} se estrella en la madera y el estadio se levanta!`,
            `¡Larguero! ¡${player} rozó un gol inolvidable!`,
          ]);
        case 'save':
          return pickLineUnique(key, [
            `¡Paradón espectacular de ${player}, el portero se agiganta bajo los palos!`,
            `¡Milagro en el área! ¡${player} vuela al ángulo para evitar el gol!`,
          ]);
        case 'danger':
          return pickLineUnique(key, [
            `¡Se mete en el área ${player}, busca ángulo de disparo!`,
            `¡Gran peligro! ¡${club} pisa el área con ${player}!`,
          ]);
        case 'long_shot':
          return pickLineUnique(key, [
            `¡Potente disparo de ${player} desde fuera del área!`,
            `¡Zapatazo lejano de ${player} buscando la escuadra!`,
          ]);
        case 'through_pass':
          return pickLineUnique(key, [
            `¡Gran pase filtrado de ${player} al espacio!`,
            `¡Pase quirúrgico a la espalda de la defensa para ${player}!`,
          ]);
        case 'wing_pass':
          return pickLineUnique(key, [
            `${club} abre el juego por la banda con peligro.`,
            `¡Cambio de orientación precioso hacia ${player}!`,
          ]);
        case 'dribble':
          return pickLineUnique(key, [
            `¡Qué regate de ${player} dejando atrás al defensor!`,
            `¡Magia de ${player} en el uno contra uno!`,
          ]);
        case 'corner':
          return `Saque de esquina para ${club}, sube todo el equipo.`;
        case 'free_kick':
          return `Falta peligrosa a favor de ${club}.`;
        case 'yellow':
          return `Tarjeta amarilla para ${player}.`;
        case 'red':
          return `¡Tarjeta roja! ¡${player} es expulsado del campo!`;
      }
      break;

    case 'de':
      switch (p.type) {
        case 'kickoff':
          return pickLineUnique(key, [
            `Anpfiff! Das Spiel zwischen ${home} und ${away} läuft!`,
            `Der Ball rollt! ${home} gegen ${away} ist eröffnet!`,
          ]);
        case 'halftime':
          return `Halbzeit! Es steht ${score}.`;
        case 'fulltime':
          return `Abpfiff! Endstand ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}.`;
        case 'goal':
          return pickLineUnique(key, [
            `Tooor für ${club}! ${player} hämmert den Ball unhaltbar ins Netz! ${score}!`,
            `Was für ein Treffer! ${player} trifft für ${club}! Neuer Spielstand ${score}!`,
            `Da zappelt der Ball im Netz! ${player} jubelt für ${club}! ${score}!`,
          ]);
        case 'post':
          return pickLineUnique(key, [
            `Pfosten! Das ganze Stadion hält den Atem an nach dem Kracher von ${player}!`,
            `Aluminium! ${player} scheitert hauchdünn am Pfosten!`,
          ]);
        case 'save':
          return pickLineUnique(key, [
            `Glanzparade! ${player} wächst über sich hinaus und lenkt den Ball aus dem Eck!`,
            `Weltklasse reagiert von ${player}! Was für eine Rettungstat!`,
          ]);
        case 'danger':
          return pickLineUnique(key, [
            `${player} dringt in den Strafraum ein und sucht den Abschluss!`,
            `Große Gefahr! ${club} kombiniert sich mit ${player} vor das Tor!`,
          ]);
        case 'long_shot':
          return pickLineUnique(key, [
            `${player} zieht wuchtig aus der Distanz ab!`,
            `Fernschuss-Hammer von ${player}!`,
          ]);
        case 'through_pass':
          return pickLineUnique(key, [
            `Traumpass in die Schnittstelle auf ${player}!`,
            `Genialer Steckpass hinter die Abwehrkette für ${player}!`,
          ]);
        case 'wing_pass':
          return `${club} verlagert das Spiel schnell auf den Flügel!`;
        case 'dribble':
          return `Starkes Dribbling von ${player} im Eins-gegen-Eins!`;
        case 'corner':
          return `Eckball für ${club}!`;
        case 'free_kick':
          return `Gefährlicher Freistoß für ${club}!`;
        case 'yellow':
          return `Gelbe Karte für ${player}.`;
        case 'red':
          return `Rote Karte! ${player} muss vom Platz!`;
      }
      break;

    case 'fr':
      switch (p.type) {
        case 'kickoff':
          return `Coup d'envoi entre ${home} et ${away} !`;
        case 'halftime':
          return `C'est la mi-temps, score ${score}.`;
        case 'fulltime':
          return `Fin du match ! ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}.`;
        case 'goal':
          return pickLineUnique(key, [
            `Buuut pour ${club} ! Superbe frappe de ${player} qui fait trembler les filets ! ${score} !`,
            `Quel but magnifique de ${player} pour ${club} ! Le stade explose ! ${score} !`,
          ]);
        case 'post':
          return `Sur le poteau ! Le stade se lève après la frappe terrible de ${player} !`;
        case 'save':
          return `Quel arrêt monumental de ${player} ! Le gardien sauve son équipe !`;
        case 'danger':
          return `${player} s'infiltre dans la surface et cherche l'ouverture !`;
        case 'long_shot':
          return `Frappe lointaine puissante de ${player} !`;
        case 'through_pass':
          return `Magnifique passe en profondeur pour ${player} !`;
        case 'wing_pass':
          return `${club} écarte le jeu sur l'aile avec vitesse.`;
        case 'dribble':
          return `Superbe dribble de ${player} qui élimine son adversaire !`;
        case 'corner':
          return `Corner pour ${club}, gros danger dans la surface !`;
        case 'free_kick':
          return `Coup franc dangereux pour ${club}.`;
        case 'yellow':
          return `Carton jaune pour ${player}.`;
        case 'red':
          return `Carton rouge ! ${player} est expulsé !`;
      }
      break;

    case 'pt':
      switch (p.type) {
        case 'kickoff':
          return `Apita o árbitro! Começa ${home} contra ${away}!`;
        case 'halftime':
          return `Intervalo de jogo. Placar ${score}.`;
        case 'fulltime':
          return `Fim de jogo! ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}!`;
        case 'goal':
          return pickLineUnique(key, [
            `Gooool de ${club}! Chute espetacular de ${player} para balançar as redes! ${score}!`,
            `É rede! ${player} marca um golaço para ${club}! ${score}!`,
          ]);
        case 'post':
          return `Na trave! A torcida levanta com a bomba de ${player}!`;
        case 'save':
          return `Defesa milagrosa de ${player}! O goleiro vira gigante!`;
        case 'danger':
          return `${player} invade a área buscando espaço para finalizar!`;
        case 'long_shot':
          return `${player} solta a bomba de fora da área!`;
        case 'through_pass':
          return `Lindo passe em profundidade para ${player}!`;
        case 'wing_pass':
          return `${club} abre a jogada pela ponta!`;
        case 'dribble':
          return `Que drible de ${player} no mano a mano!`;
        case 'corner':
          return `Escanteio para ${club}!`;
        case 'free_kick':
          return `Falta perigosa para ${club}!`;
        case 'yellow':
          return `Cartão amarelo para ${player}.`;
        case 'red':
          return `Cartão vermelho! ${player} está expulso!`;
      }
      break;

    case 'en':
    default:
      switch (p.type) {
        case 'kickoff':
          return pickLineUnique(key, [
            `Kickoff! ${home} versus ${away} is underway!`,
            `The whistle blows and we are off between ${home} and ${away}!`,
          ]);
        case 'halftime':
          return `Half time whistle. The score is ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}.`;
        case 'fulltime':
          return `Full time! Final score: ${home} ${p.homeGoals ?? 0}, ${away} ${p.awayGoals ?? 0}!`;
        case 'goal':
          return assist
            ? pickLineUnique(key, [
                `Goal for ${club}! Brilliant pass by ${assist}, and ${player} buries it into the net! ${score}!`,
                `What a goal! ${assist} picks out ${player} who rifles it home for ${club}! ${score}!`,
                `The net ripples! ${player} finishes off a sublime move from ${assist}! ${score}!`,
              ])
            : pickLineUnique(key, [
                `Goal! What a strike by ${player} to shake the net for ${club}! ${score}!`,
                `Unstoppable finish by ${player}! ${club} erupts in celebration! ${score}!`,
                `Clinical from ${player}! Straight into the corner for ${club}! ${score}!`,
              ]);
        case 'post':
          return pickLineUnique(key, [
            `Off the woodwork! The whole stadium is on its feet after ${player}'s strike!`,
            `Agonizingly close! ${player} rattles the frame of the goal!`,
          ]);
        case 'save':
          return pickLineUnique(key, [
            `What a save! ${player} makes himself huge and tips it away at full stretch!`,
            `Unbelievable reflexes from ${player} to deny a certain goal!`,
          ]);
        case 'danger':
          return pickLineUnique(key, [
            `${player} drives into the penalty area looking for a shooting angle!`,
            `Real danger here as ${club} pushes forward with ${player}!`,
          ]);
        case 'long_shot':
          return pickLineUnique(key, [
            `${player} unleashes a thunderbolt from outside the box!`,
            `Ferocious strike from distance by ${player}!`,
          ]);
        case 'through_pass':
          return pickLineUnique(key, [
            `Brilliant through ball splitting the defense for ${player}!`,
            `Incisive pass into space, ${player} is chasing it down!`,
          ]);
        case 'wing_pass':
          return pickLineUnique(key, [
            `${club} switches play out wide to stretch the defense!`,
            `Crisp diagonal ball out to ${player} on the flank!`,
          ]);
        case 'dribble':
          return pickLineUnique(key, [
            `Skilful dribble by ${player}, beating the defender one-on-one!`,
            `Quick feet from ${player} to glide past the challenge!`,
          ]);
        case 'corner':
          return `Corner kick for ${club}, big chance incoming!`;
        case 'free_kick':
          return `Dangerous free kick opportunity for ${club}!`;
        case 'yellow':
          return `Yellow card shown to ${player}.`;
        case 'red':
          return `Red card! ${player} is sent off!`;
      }
  }
}

function getUrgency(type: CommentaryEventType): number {
  if (type === 'goal' || type === 'red' || type === 'fulltime') return 3;
  if (type === 'post' || type === 'save' || type === 'yellow' || type === 'halftime' || type === 'kickoff') return 2;
  return 1;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function unlockSpeechSynthesis(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.getVoices();
  } catch {
    // ignore
  }
}

export function cancelCommentary(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakCommentary(enabled: boolean, payload: CommentaryPayload): void {
  if (!enabled || !isSpeechSupported()) return;
  const urgency = getUrgency(payload.type);

  // In fast-forward mode, only announce top-priority moments so speech never lags behind
  if (payload.fastMode && urgency < 3 && payload.type !== 'kickoff') return;

  const now = performance.now();
  const minGap = urgency === 3 ? 600 : urgency === 2 ? 2000 : 3200;

  try {
    const synth = window.speechSynthesis;
    if (synth.speaking) {
      if (urgency > lastUrgency && urgency >= 2) {
        synth.cancel();
      } else if (now - lastSpokenAt < minGap) {
        return;
      } else if (urgency === 1) {
        return;
      }
    } else if (now - lastSpokenAt < minGap) {
      return;
    }

    const { code, bcp47 } = detectCommentatorLanguage();
    const text = buildPhrase(code, payload);
    if (!text) return;

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = bcp47;
    const voice = resolveVoice(bcp47);
    if (voice) utter.voice = voice;

    // Preserve natural masculine broadcaster pitch & energetic cadence
    if (payload.type === 'goal') {
      utter.pitch = 1.12;
      utter.rate = 1.14;
      utter.volume = 1.0;
    } else if (urgency === 2) {
      utter.pitch = 1.04;
      utter.rate = 1.09;
      utter.volume = 0.96;
    } else {
      utter.pitch = 0.98;
      utter.rate = 1.06;
      utter.volume = 0.9;
    }

    lastSpokenAt = now;
    lastUrgency = urgency;
    synth.speak(utter);
  } catch {
    // ignore browser autoplay or speech synthesis errors silently
  }
}
