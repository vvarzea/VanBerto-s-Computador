/*************************************************
 * 🤖 VanBerto's — Missão Internet Segura
 * Professora: Vanda Várzea
 *
 * Funcionalidades:
 * - Nome do aluno pedido no início → aparece nos resultados
 * - 3 opções de resposta (mais desafiante)
 * - Resposta certa mostrada com explicação curta após responder
 * - Flash vermelho no ecrã ao perder uma vida
 * - Animação de vitória ao completar nível (salto + giro + partículas)
 * - Estrelas de bónus por completar nível sem perder vidas
 * - Sombra nos itens do chão
 * - Porta abre com animação ao acertar a pergunta
 * - Botão "Recomeçar do zero" separado do "Reiniciar nível"
 * - Modo Apresentação (esconde HUD lateral, cursor oculto)
 *************************************************/

window.addEventListener("DOMContentLoaded", () => {

  // ===== DOM =====
  const startOverlay   = document.getElementById("startOverlay");
  const howOverlay     = document.getElementById("howOverlay");
  const quizOverlay    = document.getElementById("quizOverlay");
  const historyOverlay = document.getElementById("historyOverlay");
  const historyText    = document.getElementById("historyText");
  const btnHistory     = document.getElementById("btnHistory");
  const quizQuestion   = document.getElementById("quizQuestion");
  const quizAnswers    = document.getElementById("quizAnswers");
  const quizFeedback   = document.getElementById("quizFeedback");
  const quizExplanation= document.getElementById("quizExplanation");
  const btnCloseQuiz   = document.getElementById("btnCloseQuiz");
  const btnStart       = document.getElementById("btnStart");
  const btnHow         = document.getElementById("btnHow");
  const btnCloseHow    = document.getElementById("btnCloseHow");
  const btnMute        = document.getElementById("btnMute");
  const btnPause       = document.getElementById("btnPause");
  const btnRestart     = document.getElementById("btnRestartLevel");
  const btnRestartGame = document.getElementById("btnRestartGame");
  const btnPresent     = document.getElementById("btnPresent");
  const playerNameInput= document.getElementById("playerName");
  const gameOverOverlay= document.getElementById("gameOverOverlay");
  const winOverlay     = document.getElementById("winOverlay");

  // Flash vermelho + estrelas de bónus (injectados no body)
  const hitFlash   = document.createElement("div"); hitFlash.id   = "hitFlash";   document.body.appendChild(hitFlash);
  const bonusStars = document.createElement("div"); bonusStars.id = "bonusStars"; document.body.appendChild(bonusStars);

  let playerName = "";
  let presentationMode = false;

  // ===== Áudio (suave) =====
  let audioCtx = null;
  let muted = false;
  let highContrast = false;

  function ensureAudio() {
    if (muted) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function beep({ freq = 440, dur = 0.08, type = "square", vol = 0.06, slideTo = null }) {
    if (muted) return;
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const SFX = {
    jump()  { beep({ freq: 520, dur: 0.08, type: "square",   vol: 0.06,  slideTo: 660  }); },
    coin()  { beep({ freq: 900, dur: 0.06, type: "square",   vol: 0.055, slideTo: 1400 }); },
    hit()   { beep({ freq: 220, dur: 0.10, type: "sawtooth", vol: 0.055, slideTo: 160 }); setTimeout(() => beep({ freq: 140, dur: 0.14, type: "square", vol: 0.05, slideTo: 110 }), 120); },
    door()  { beep({ freq: 660, dur: 0.10, type: "triangle", vol: 0.055, slideTo: 990  }); },
    power() { beep({ freq: 330, dur: 0.10, type: "square",   vol: 0.055, slideTo: 880  }); },
    life()  { beep({ freq: 740, dur: 0.07, type: "triangle", vol: 0.055, slideTo: 1040 }); },
    win() {
      beep({ freq: 523, dur: 0.07, type: "square", vol: 0.055, slideTo: 659 });
      setTimeout(() => beep({ freq: 659, dur: 0.07, type: "square", vol: 0.055, slideTo: 784  }), 90);
      setTimeout(() => beep({ freq: 784, dur: 0.10, type: "square", vol: 0.055, slideTo: 1046 }), 180);
    },
    gameOver() {
      const notes = [330, 262, 196];
      notes.forEach((n, i) => setTimeout(() => beep({ freq: n, dur: 0.18, type: "square", vol: 0.055, slideTo: n * 0.75 }), i * 220));
    },
    finalWin() {
      const notes = [523, 659, 784, 1046, 988, 784, 1046, 1318];
      notes.forEach((n, i) => setTimeout(() =>
        beep({ freq: n, dur: i < 3 ? 0.08 : 0.10, type: "square", vol: 0.055, slideTo: n * 1.12 }), i * 95));
      setTimeout(() => beep({ freq: 1568, dur: 0.14, type: "triangle", vol: 0.055, slideTo: 1760 }), notes.length * 95 + 80);
    }
  };

  // ===== Guardar / carregar =====
  const SAVE_KEY = "vanbertosInternetSegura";
  function saveGame() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ muted, highContrast, currentLevel, score, lives })); } catch {}
  }
  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.muted === "boolean") muted = d.muted;
      if (typeof d.highContrast === "boolean") highContrast = d.highContrast;
      document.body.classList.toggle("high-contrast", !!highContrast);
    } catch {}
  }

  // ===== Elogios =====
  const PRAISE_MESSAGES = [
    "🛡️ Excelente!", "🤖 Muito bem!", "🔒 Boa apanhada!",
    "💡 Continua assim!", "👁️ Fantástico!", "⭐ Brilhante!"
  ];
  function pickPraise() {
    return PRAISE_MESSAGES[Math.floor(Math.random() * PRAISE_MESSAGES.length)];
  }

  function showFloat(scene, x, y, msg, color = "#14532d") {
    const t = scene.add.text(x, y, msg, {
      fontSize: "26px", fontStyle: "900", color,
      stroke: "#ffffff", strokeThickness: 6
    }).setOrigin(0.5).setDepth(999);
    scene.tweens.add({ targets: t, y: y - 44, alpha: 0, duration: 620,
      ease: "Sine.easeOut", onComplete: () => t.destroy() });
  }

  // ===== Quiz stats =====
  const quizStats = { total: 0, correct: 0, everWrong: false };
  const usedQuizByLevel = {};
  let lastQuizTheme = "dispositivos";

  function resetQuizStats() {
    quizStats.total = 0; quizStats.correct = 0; quizStats.everWrong = false;
  }

  function pickQuizForLevel(levelIdx, theme) {
    const pool = (theme && QUIZ_BY_THEME[theme]) ? QUIZ_BY_THEME[theme] : QUIZ_BY_THEME["dispositivos"];
    if (!usedQuizByLevel[levelIdx]) usedQuizByLevel[levelIdx] = new Set();
    const used = usedQuizByLevel[levelIdx];
    if (used.size >= pool.length) used.clear();
    let pick = Math.floor(Math.random() * pool.length), g = 0;
    while (used.has(pick) && g < 50) { pick = Math.floor(Math.random() * pool.length); g++; }
    used.add(pick);
    return pool[pick];
  }

  // ===== "Sabias que…?" — curiosidades sobre Internet Segura =====
  const HISTORY = [
    { title: "🏛️ Anos 1800 — Os primeiros sonhos!", text: "Ainda antes dos computadores existirem, o matemático Charles Babbage sonhou com uma máquina capaz de fazer cálculos sozinha. Em 1843, Ada Lovelace escreveu o primeiro programa da história — sem computador para o executar! Ada é considerada a primeira programadora do mundo. 💡" },

    { title: "⚙️ Anos 1930-40 — Os gigantes de metal!", text: "Os primeiros computadores eram enormes — ocupavam salas inteiras e pesavam toneladas! O ENIAC, criado em 1945 nos EUA, tinha 18 000 lâmpadas. Não tinha ecrã nem teclado — os resultados saíam impressos em papel. Imagina carregar esse computador para a escola! 😄" },

    { title: "💾 Anos 1950-60 — Do tamanho de um armário!", text: "Na década de 1950, os computadores ainda eram tão caros que só grandes empresas e governos os podiam ter. Depois vieram os transístores — componentes minúsculos que substituíram as lâmpadas enormes. Os computadores ficaram mais pequenos... mas ainda do tamanho de um armário! 📦" },

    { title: "🖥️ Anos 1970 — O chip que mudou tudo!", text: "Em 1971, a Intel criou o microprocessador — um 'cérebro' do tamanho de uma unha que fazia o trabalho de uma sala de máquinas. Em 1977, surgiu o Apple II — um dos primeiros computadores pensados para uso doméstico. A era do computador pessoal tinha começado! ✨" },

    { title: "🖱️ Anos 1980 — O computador entra em casa!", text: "Nos anos 80, o IBM PC tornou os computadores acessíveis a famílias e escolas. Em 1984, a Apple lançou o Macintosh — o primeiro computador popular com rato e janelas! Já não era preciso escrever comandos misteriosos: bastava apontar e clicar. Uma revolução! 🖱️" },

    { title: "🌐 Anos 1990 — Nasce a World Wide Web!", text: "Em 1991, Tim Berners-Lee inventou a World Wide Web — as páginas interligadas que conhecemos como 'internet'. De repente, qualquer pessoa podia criar uma página e partilhá-la com o mundo inteiro. A informação deixou de estar fechada em bibliotecas! 📚" },

    { title: "📧 Anos 1990-2000 — A era do email e dos portáteis!", text: "Nos anos 90, o email tornou-se a nova carta — instantânea e gratuita! Os computadores portáteis saíram dos escritórios e foram para as mochilas. O Windows 95 trouxe o botão Iniciar e tornou os PCs muito mais fáceis de usar! 💻" },

    { title: "📱 Anos 2000-2007 — Internet em todo o lado!", text: "Com o WiFi, já não era preciso cabo para navegar. Em 2004 surgiu o Facebook e em 2005 o YouTube. O telemóvel deixou de ser só para telefonar e começou a ter internet. O mundo ficou cada vez mais conectado! 🌍" },

    { title: "🤳 2007 em diante — O smartphone muda tudo!", text: "Em 2007, Steve Jobs apresentou o primeiro iPhone — um computador que cabia no bolso, com ecrã tátil. Em 2008, a Google lançou o Android. Em poucos anos, os smartphones tornaram-se mais poderosos do que os computadores que levaram o Homem à Lua em 1969! 🚀" },

    { title: "🤖 A era da Inteligência Artificial!", text: "Hoje os computadores aprendem sozinhos — é a Inteligência Artificial (IA)! Desde reconhecer a tua voz até sugerir vídeos, a IA está em todo o lado. Em menos de 80 anos, fomos de máquinas do tamanho de edifícios a chips invisíveis. Tu és parte desta história — usa a tecnologia com sabedoria! 🏆" },

    { title: "📶 Wi-Fi — Liberdade com Responsabilidade!", text: "O Wi-Fi surgiu nos anos 90 e mudou tudo — de repente podíamos ligar-nos à internet sem fios! Mas redes Wi-Fi públicas (como as de cafés ou aeroportos) podem ser perigosas: alguém mal-intencionado pode espiá-las. Usa sempre redes em que confias e nunca introduzas passwords em Wi-Fi público! 🔒" },

    { title: "🔄 Atualizações — O Escudo Invisível!", text: "Sabes o que são as atualizações que aparecem no teu telemóvel? São correções de segurança! Os programadores descobrem falhas nos programas e enviam atualizações para as tapar — como consertar um buraco numa parede. Se não atualizares, os hackers podem entrar. Mantém sempre tudo atualizado! 🛡️" },

    { title: "🎭 Deepfakes — Ver não é Acreditar!", text: "Com Inteligência Artificial moderna é possível criar vídeos falsos tão realistas que parecem verdadeiros — chamam-se deepfakes. Uma pessoa pode aparecer a dizer coisas que nunca disse! Antes de acreditar ou partilhar um vídeo surpreendente, verifica sempre a fonte e pede ajuda a um adulto! 🔍" },

    { title: "🤖 Inteligência Artificial — O Novo Superpoder!", text: "A IA aprende com milhões de exemplos para reconhecer imagens, traduzir línguas, escrever textos e muito mais. Já está no teu telemóvel (reconhecimento facial, sugestões de vídeos), na medicina e na ciência. Mas a IA também pode errar e ser usada para enganar — por isso o teu sentido crítico é mais importante do que nunca! 🧠" },

    { title: "🏆 Missão Final — Tu és o Herói Digital!", text: "Chegas ao último desafio! Ao longo desta missão aprendeste a proteger passwords, a reconhecer sites seguros, a evitar estranhos online, a identificar fake news, a proteger a tua privacidade e muito mais. A internet é uma ferramenta incrível — e agora sabes usá-la com segurança! Partilha o que aprendeste com a família e amigos! 🌐" },
  ];

  let pausedByTeacher = false;

  function showHistory(levelIndex, onDone) {
    const entry = HISTORY[levelIndex] || null;
    if (!entry) { onDone?.(); return; }
    awaitingStory = true;
    // Título em destaque + texto separado
    historyText.innerHTML = `<strong class="history-title">${entry.title}</strong>\n${entry.text}`;
    historyOverlay.classList.remove("hidden");
    if (sceneRef) sceneRef.physics.pause();
    btnHistory.onclick = () => {
      historyOverlay.classList.add("hidden");
      awaitingStory = false;
      if (sceneRef && !pausedByTeacher && !awaitingQuiz && startOverlay.classList.contains("hidden"))
        sceneRef.physics.resume();
      onDone?.();
    };
  }

  // ===== Dicas =====
  const QUIZ_TIPS = {
    dispositivos:    "O computador é a tua ferramenta — conhecê-lo bem é o primeiro passo!",
    internet:        "A internet liga mais de 5 mil milhões de pessoas em todo o mundo!",
    passwords:       "Uma boa password é como a chave de casa — não a partilhas com ninguém!",
    sitesSeguro:     "'https' + cadeado = ligação segura. Verifica sempre antes de partilhar dados!",
    estranhosOnline: "Online nunca sabes quem está do outro lado — protege sempre a tua identidade!",
    virus:           "Antivírus, atualizações e atenção aos downloads são a tua melhor defesa!",
    redesSociais:    "Pensa antes de publicar — o que colocas na internet pode ficar lá para sempre!",
    fakeNews:        "Verifica sempre a fonte antes de acreditar ou partilhar uma notícia!",
    cyberbullying:   "Trata os outros online como gostarias de ser tratado — a netiqueta é importante!",
    privacidade:     "Os teus dados pessoais são teus — controla quem tem acesso a eles!",
    inteligenciaArtificial: "A IA é uma ferramenta poderosa — usa-a com responsabilidade e espírito crítico!"
  };

  // ===== 20 perguntas por tema (sem religião, simplificadas, sempre 3 opções) =====
  const QUIZ_BY_THEME = {
    dispositivos: [
      {q:"O que é um computador?",a:[{t:"Uma máquina que processa informação.",ok:true},{t:"Um brinquedo eletrónico.",ok:false},{t:"Uma televisão com teclado.",ok:false}],exp:"O computador recebe, processa e guarda informação!"},
      {q:"Como se chama o ecrã do computador?",a:[{t:"Monitor.",ok:true},{t:"Teclado.",ok:false},{t:"Rato.",ok:false}],exp:"O monitor é o ecrã — um periférico de saída!"},
      {q:"Para que serve o rato?",a:[{t:"Para mover o cursor e clicar.",ok:true},{t:"Para escrever texto.",ok:false},{t:"Para guardar ficheiros.",ok:false}],exp:"O rato é um periférico de entrada!"},
      {q:"O teclado serve para…",a:[{t:"Escrever texto e comandos.",ok:true},{t:"Ver vídeos.",ok:false},{t:"Ligar à internet.",ok:false}],exp:"O teclado permite escrever e dar comandos ao computador!"},
      {q:"O que é um tablet?",a:[{t:"Um computador com ecrã tátil.",ok:true},{t:"Um tipo de teclado.",ok:false},{t:"Uma impressora portátil.",ok:false}],exp:"O tablet tem ecrã tátil — controlas com os dedos!"},
      {q:"Para que serve uma impressora?",a:[{t:"Para imprimir documentos em papel.",ok:true},{t:"Para guardar ficheiros.",ok:false},{t:"Para ligar à internet.",ok:false}],exp:"A impressora passa para papel o que está no ecrã!"},
      {q:"O que é o CPU?",a:[{t:"O 'cérebro' do computador.",ok:true},{t:"Um tipo de monitor.",ok:false},{t:"O cabo de energia.",ok:false}],exp:"O CPU processa todas as instruções do computador!"},
      {q:"Para que serve a memória RAM?",a:[{t:"Guardar temporariamente o que está a ser usado.",ok:true},{t:"Guardar fotos.",ok:false},{t:"Ligar ao ecrã.",ok:false}],exp:"A RAM é a memória de trabalho — quanto mais, mais rápido!"},
      {q:"O que é um smartphone?",a:[{t:"Um telemóvel com funções de computador.",ok:true},{t:"Um computador de secretária.",ok:false},{t:"Uma impressora.",ok:false}],exp:"O smartphone é um telemóvel inteligente com muitas funções!"},
      {q:"Para que serve uma pen USB?",a:[{t:"Guardar e transportar ficheiros.",ok:true},{t:"Ligar ao WiFi.",ok:false},{t:"Carregar a bateria.",ok:false}],exp:"A pen USB é um armazenamento portátil!"},
    ],
    internet: [
      {q:"O que é a internet?",a:[{t:"Uma rede mundial de computadores.",ok:true},{t:"Um programa de TV.",ok:false},{t:"Um tipo de computador.",ok:false}],exp:"A internet liga milhões de computadores em todo o mundo!"},
      {q:"O que é o WiFi?",a:[{t:"Ligar à internet sem fios.",ok:true},{t:"Um cabo de computador.",ok:false},{t:"Um programa.",ok:false}],exp:"WiFi liga dispositivos à internet sem precisar de cabos!"},
      {q:"Para que serve um browser?",a:[{t:"Para navegar na internet.",ok:true},{t:"Para fazer cálculos.",ok:false},{t:"Para imprimir.",ok:false}],exp:"O browser (Chrome, Firefox) é a janela para a internet!"},
      {q:"O que é um URL?",a:[{t:"O endereço de um site.",ok:true},{t:"O nome do computador.",ok:false},{t:"A password da rede.",ok:false}],exp:"O URL é o endereço do site, como www.escola.pt!"},
      {q:"O que é o email?",a:[{t:"Uma carta digital pela internet.",ok:true},{t:"Um tipo de computador.",ok:false},{t:"Um programa de jogos.",ok:false}],exp:"O email é como uma carta, mas digital e instantânea!"},
      {q:"O que é fazer download?",a:[{t:"Copiar ficheiros da internet para o computador.",ok:true},{t:"Enviar ficheiros.",ok:false},{t:"Apagar ficheiros.",ok:false}],exp:"Download = copiar da internet para o teu dispositivo!"},
      {q:"O que é uma app?",a:[{t:"Um programa para telemóvel ou tablet.",ok:true},{t:"Um vírus.",ok:false},{t:"Um cabo.",ok:false}],exp:"Apps são programas feitos para telemóvel ou tablet!"},
      {q:"O que é a cloud?",a:[{t:"Guardar ficheiros na internet.",ok:true},{t:"Uma tempestade no computador.",ok:false},{t:"O WiFi da escola.",ok:false}],exp:"A cloud guarda os teus ficheiros em servidores na internet!"},
      {q:"Para que serve o router?",a:[{t:"Distribuir a internet pelo WiFi.",ok:true},{t:"Imprimir documentos.",ok:false},{t:"Guardar ficheiros.",ok:false}],exp:"O router distribui a internet para todos os dispositivos!"},
      {q:"O que é streaming?",a:[{t:"Ver vídeos diretamente da internet.",ok:true},{t:"Guardar vídeos.",ok:false},{t:"Enviar emails.",ok:false}],exp:"Streaming é ver conteúdos sem precisar de os descarregar!"},
    ],
    passwords: [
      {q:"Uma boa password deve ter…",a:[{t:"Letras, números e símbolos.",ok:true},{t:"Apenas o teu nome.",ok:false},{t:"Apenas 4 números.",ok:false}],exp:"Mistura letras maiúsculas, minúsculas, números e símbolos!"},
      {q:"Qual é a password mais segura?",a:[{t:"G@t0#Azul99",ok:true},{t:"123456",ok:false},{t:"joao2015",ok:false}],exp:"Quanto mais variada e longa, mais difícil de adivinhar!"},
      {q:"Podes partilhar a tua password com…",a:[{t:"Ninguém.",ok:true},{t:"Os teus amigos.",ok:false},{t:"Toda a turma.",ok:false}],exp:"A password é como a chave de casa — não partilhas com ninguém!"},
      {q:"Quantos caracteres deve ter uma boa password?",a:[{t:"Pelo menos 8.",ok:true},{t:"Apenas 4.",ok:false},{t:"Exatamente 6.",ok:false}],exp:"Quanto mais longa, mais segura — idealmente 12 ou mais!"},
      {q:"O que é a autenticação de dois fatores?",a:[{t:"Uma segunda verificação além da password.",ok:true},{t:"Ter duas passwords.",ok:false},{t:"Fazer login duas vezes.",ok:false}],exp:"2FA adiciona uma segunda camada de segurança — muito útil!"},
      {q:"Onde guardar passwords de forma segura?",a:[{t:"Num gestor de passwords.",ok:true},{t:"Num papel no monitor.",ok:false},{t:"Num ficheiro 'passwords.txt'.",ok:false}],exp:"Um gestor de passwords guarda tudo de forma encriptada!"},
      {q:"'qwerty' é uma boa password?",a:[{t:"Não — é fácil de adivinhar.",ok:true},{t:"Sim — tem 6 letras.",ok:false},{t:"Sim — é difícil de escrever.",ok:false}],exp:"'qwerty' é das passwords mais usadas e menos seguras!"},
      {q:"Deves usar a mesma password em vários sites?",a:[{t:"Não — se um for hackeado, todos ficam em risco.",ok:true},{t:"Sim — é mais fácil lembrar.",ok:false},{t:"Sim — se for boa.",ok:false}],exp:"Usa passwords diferentes em cada site por segurança!"},
      {q:"Um amigo pede a tua password. O que fazes?",a:[{t:"Recuso — passwords são privadas.",ok:true},{t:"Dou — é amigo de confiança.",ok:false},{t:"Dou se prometer não contar.",ok:false}],exp:"Nunca partilhes passwords — mesmo com amigos!"},
      {q:"O que é uma frase-senha (passphrase)?",a:[{t:"Uma frase longa como password.",ok:true},{t:"A pergunta secreta.",ok:false},{t:"O nome de utilizador.",ok:false}],exp:"'OGatoComeuOPeixe!' é fácil de lembrar e muito segura!"},
    ],
    sitesSeguro: [
      {q:"Como sabes se um site é seguro?",a:[{t:"Tem 'https' e um cadeado.",ok:true},{t:"Tem muitas imagens.",ok:false},{t:"Tem muitos anúncios.",ok:false}],exp:"'https' + cadeado = ligação encriptada e segura!"},
      {q:"O que significa o cadeado no browser?",a:[{t:"A ligação está encriptada.",ok:true},{t:"O site está fechado.",ok:false},{t:"Precisas de password.",ok:false}],exp:"O cadeado protege os dados que envias ao site!"},
      {q:"Um site oferece um prémio grátis. O que fazes?",a:[{t:"Desconfio — provavelmente é fraude.",ok:true},{t:"Clico para receber.",ok:false},{t:"Partilho com a turma.",ok:false}],exp:"'Ganháste um prémio!' é quase sempre uma fraude!"},
      {q:"O que é phishing?",a:[{t:"Enganar pessoas para roubar dados.",ok:true},{t:"Um jogo de pesca online.",ok:false},{t:"Um tipo de vírus.",ok:false}],exp:"Phishing usa sites e emails falsos para roubar informação!"},
      {q:"Recebes um email com link estranho. O que fazes?",a:[{t:"Não clico e mostro a um adulto.",ok:true},{t:"Clico para ver.",ok:false},{t:"Reencaminho aos amigos.",ok:false}],exp:"Links suspeitos podem instalar vírus ou roubar dados!"},
      {q:"Um site pede para descarregar um programa grátis. Deves…",a:[{t:"Perguntar a um adulto primeiro.",ok:true},{t:"Descarregar logo.",ok:false},{t:"Instalar sem ler.",ok:false}],exp:"Programas desconhecidos podem conter malware!"},
      {q:"O que são cookies num site?",a:[{t:"Ficheiros que guardam preferências.",ok:true},{t:"Biscoitos digitais.",ok:false},{t:"Vírus disfarçados.",ok:false}],exp:"Cookies guardam as tuas preferências no browser!"},
      {q:"O que é spam?",a:[{t:"Emails não pedidos e indesejados.",ok:true},{t:"Um vírus perigoso.",ok:false},{t:"Um navegador.",ok:false}],exp:"Spam são emails que não pediste — ignora e apaga!"},
      {q:"'http' sem 's' significa…",a:[{t:"A ligação não está encriptada.",ok:true},{t:"O site é muito rápido.",ok:false},{t:"É um site para crianças.",ok:false}],exp:"Sem o 's', os dados não estão protegidos!"},
      {q:"Para pesquisas escolares devo usar…",a:[{t:"Sites de jornais, enciclopédias ou .edu/.gov.",ok:true},{t:"Qualquer site do Google.",ok:false},{t:"Sites com mais imagens.",ok:false}],exp:"Fontes confiáveis garantem informação correta!"},
    ],
    estranhosOnline: [
      {q:"Podes dar o teu nome a alguém online?",a:[{t:"Não — é informação privada.",ok:true},{t:"Sim — se parecer simpático.",ok:false},{t:"Sim — se for num jogo.",ok:false}],exp:"Nunca partilhes dados pessoais com desconhecidos online!"},
      {q:"Um estranho pede a tua morada. O que fazes?",a:[{t:"Recuso e conto a um adulto.",ok:true},{t:"Dou — é para uma prenda.",ok:false},{t:"Dou a da escola.",ok:false}],exp:"Morada = informação muito privada. Nunca partilhes!"},
      {q:"Um estranho quer encontrar-se contigo. O que fazes?",a:[{t:"Recuso e conto a um adulto.",ok:true},{t:"Aceito — já falámos muito.",ok:false},{t:"Aceito se for público.",ok:false}],exp:"Nunca te encontres com desconhecidos da internet!"},
      {q:"Podes partilhar fotos com desconhecidos?",a:[{t:"Não — podem usar de forma errada.",ok:true},{t:"Sim — se forem bonitas.",ok:false},{t:"Sim — é normal.",ok:false}],exp:"Fotos podem revelar onde vives — protege a tua privacidade!"},
      {q:"Se alguém online te incomodar, deves…",a:[{t:"Parar, guardar provas e contar a um adulto.",ok:true},{t:"Continuar para ser educado.",ok:false},{t:"Apagar tudo.",ok:false}],exp:"Guarda sempre provas e conta a um adulto de confiança!"},
      {q:"O que é o grooming?",a:[{t:"Um adulto a aproximar-se de crianças online para as prejudicar.",ok:true},{t:"Um jogo online.",ok:false},{t:"Um vírus.",ok:false}],exp:"Se algo parecer estranho online, conta SEMPRE a um adulto!"},
      {q:"A quem pedes ajuda se algo online te assustar?",a:[{t:"A um adulto de confiança.",ok:true},{t:"A um amigo da mesma idade.",ok:false},{t:"A ninguém.",ok:false}],exp:"Pais, professores e familiares estão lá para ajudar!"},
      {q:"Podes dizer a que horas chegas a casa online?",a:[{t:"Não — pode ser perigoso.",ok:true},{t:"Sim — é só uma hora.",ok:false},{t:"Sim — se for criança.",ok:false}],exp:"Rotinas diárias são informação privada — não partilhes!"},
      {q:"Qual a regra sobre estranhos online?",a:[{t:"Nunca partilhar dados nem encontrar-se.",ok:true},{t:"Ser simpático com todos.",ok:false},{t:"Aceitar pedidos de amizade.",ok:false}],exp:"A regra de ouro da segurança online!"},
      {q:"Uma foto com uniforme da escola é segura?",a:[{t:"Não — revela onde estudas.",ok:true},{t:"Sim — só é o uniforme.",ok:false},{t:"Sim — fica gira.",ok:false}],exp:"O uniforme revela a tua escola — informação privada!"},
    ],
    virus: [
      {q:"O que é um vírus informático?",a:[{t:"Um programa malicioso.",ok:true},{t:"Um erro normal.",ok:false},{t:"Um jogo.",ok:false}],exp:"Vírus danificam computadores ou roubam informação!"},
      {q:"Como entra um vírus no computador?",a:[{t:"Por emails, downloads ou pens suspeitas.",ok:true},{t:"Por ligar com mãos sujas.",ok:false},{t:"Por ter muitos ficheiros.",ok:false}],exp:"Cuidado com emails, downloads e pens desconhecidas!"},
      {q:"Para que serve um antivírus?",a:[{t:"Detetar e eliminar vírus.",ok:true},{t:"Acelerar o computador.",ok:false},{t:"Ligar à internet.",ok:false}],exp:"O antivírus é como um médico para o teu computador!"},
      {q:"O que é malware?",a:[{t:"Software malicioso para causar dano.",ok:true},{t:"Uma atualização.",ok:false},{t:"Um programa de proteção.",ok:false}],exp:"Malware inclui vírus, spyware e ransomware!"},
      {q:"Deves atualizar o sistema operativo porque…",a:[{t:"As atualizações corrigem problemas de segurança.",ok:true},{t:"Fica com cores novas.",ok:false},{t:"Fica mais lento.",ok:false}],exp:"Atualizações corrigem falhas que os hackers exploram!"},
      {q:"O que é ransomware?",a:[{t:"Vírus que bloqueia e pede dinheiro.",ok:true},{t:"Jogo grátis.",ok:false},{t:"Atualização de segurança.",ok:false}],exp:"Ransomware é um crime digital — nunca pagues!"},
      {q:"Deves descarregar programas de…",a:[{t:"Sites oficiais e lojas reconhecidas.",ok:true},{t:"Qualquer site do Google.",ok:false},{t:"Links de email.",ok:false}],exp:"Só descarrega de fontes oficiais e de confiança!"},
      {q:"Pens USB encontradas no chão…",a:[{t:"Não ligar — podem ter vírus.",ok:true},{t:"Ligar para ver o que tem.",ok:false},{t:"São seguras.",ok:false}],exp:"Pens desconhecidas podem ter vírus propositadamente!"},
      {q:"O que é um firewall?",a:[{t:"Bloqueia ligações perigosas.",ok:true},{t:"Um vírus poderoso.",ok:false},{t:"Um programa de filmes.",ok:false}],exp:"O firewall é o porteiro digital do teu computador!"},
      {q:"Se o computador ficar lento de repente…",a:[{t:"Pode ser vírus ou malware.",ok:true},{t:"Está a trabalhar melhor.",ok:false},{t:"É uma atualização.",ok:false}],exp:"Lentidão súbita pode ser sinal de vírus — verifica!"},
    ],
    redesSociais: [
      {q:"O que não deves partilhar nas redes sociais?",a:[{t:"Morada, escola e rotinas.",ok:true},{t:"A cor favorita.",ok:false},{t:"Fotos de animais.",ok:false}],exp:"Informação pessoal pode ser usada por pessoas mal-intencionadas!"},
      {q:"Antes de aceitar amizade online deves…",a:[{t:"Verificar se conheço a pessoa.",ok:true},{t:"Aceitar sempre.",ok:false},{t:"Aceitar se tiver amigos em comum.",ok:false}],exp:"Perfis falsos são muito comuns nas redes sociais!"},
      {q:"O que publicas na internet…",a:[{t:"Pode ficar lá para sempre.",ok:true},{t:"Desaparece após 24h.",ok:false},{t:"Só veem os amigos.",ok:false}],exp:"Pensa SEMPRE antes de publicar — é difícil apagar!"},
      {q:"Idade mínima para a maioria das redes sociais?",a:[{t:"13 anos.",ok:true},{t:"8 anos.",ok:false},{t:"18 anos.",ok:false}],exp:"Esta regra existe para proteger as crianças!"},
      {q:"Podes partilhar fotos de outros sem pedir?",a:[{t:"Não — têm direito à sua imagem.",ok:true},{t:"Sim — se forem bonitas.",ok:false},{t:"Sim — se forem amigos.",ok:false}],exp:"Pede sempre autorização antes de publicar fotos de alguém!"},
      {q:"Se vires um comentário mau sobre ti…",a:[{t:"Guardar prova e contar a um adulto.",ok:true},{t:"Responder pior.",ok:false},{t:"Apagar a conta.",ok:false}],exp:"Guarda provas e pede ajuda — não respondas!"},
      {q:"Tudo o que partilhas nas redes…",a:[{t:"Pode ser visto por muitas pessoas.",ok:true},{t:"É privado.",ok:false},{t:"Desaparece.",ok:false}],exp:"Mesmo com conta privada, nunca sabes quem pode ver!"},
      {q:"O que é uma fake account?",a:[{t:"Um perfil com identidade falsa.",ok:true},{t:"Uma conta sem foto.",ok:false},{t:"Uma conta antiga.",ok:false}],exp:"Alguém pode fingir ser outra pessoa — desconfia!"},
      {q:"Porque fechar sessão em computadores partilhados?",a:[{t:"Outros podem aceder à tua conta.",ok:true},{t:"O computador parte-se.",ok:false},{t:"A internet fica lenta.",ok:false}],exp:"Fecha sempre a sessão em dispositivos que não são teus!"},
      {q:"O que é o tempo de ecrã?",a:[{t:"Tempo total a usar dispositivos.",ok:true},{t:"O brilho do monitor.",ok:false},{t:"O tamanho do ecrã.",ok:false}],exp:"Equilíbrio digital é importante para a saúde!"},
    ],
    fakeNews: [
      {q:"O que são fake news?",a:[{t:"Notícias falsas para enganar.",ok:true},{t:"Notícias de outros países.",ok:false},{t:"Notícias antigas.",ok:false}],exp:"Fake news manipulam opiniões — aprende a identificá-las!"},
      {q:"Como verificar se uma notícia é verdadeira?",a:[{t:"Verificar a fonte e outros sites.",ok:true},{t:"Se tiver muitas partilhas.",ok:false},{t:"Se tiver foto.",ok:false}],exp:"Verifica sempre quem escreveu e se outros meios dizem o mesmo!"},
      {q:"Título exagerado numa notícia provavelmente é…",a:[{t:"Clickbait para te fazer clicar.",ok:true},{t:"Notícia importante.",ok:false},{t:"Notícia de ciência.",ok:false}],exp:"Títulos alarmantes são frequentemente clickbait!"},
      {q:"Deves partilhar uma notícia antes de verificar?",a:[{t:"Não — podes espalhar informação falsa.",ok:true},{t:"Sim — partilha rápido.",ok:false},{t:"Sim — se tiver likes.",ok:false}],exp:"Verifica SEMPRE antes de partilhar!"},
      {q:"Uma foto prova que uma notícia é verdadeira?",a:[{t:"Não — fotos podem ser editadas.",ok:true},{t:"Sim — fotos não mentem.",ok:false},{t:"Sim — se for a cores.",ok:false}],exp:"Fotos podem ser manipuladas ou usadas fora de contexto!"},
      {q:"O que é desinformação?",a:[{t:"Informação falsa para enganar.",ok:true},{t:"Informação sobre desporto.",ok:false},{t:"Notícias estrangeiras.",ok:false}],exp:"Desinformação é um problema sério na era digital!"},
      {q:"Famosos nas redes sociais têm sempre razão?",a:[{t:"Não — também podem estar errados.",ok:true},{t:"Sim — são famosos.",ok:false},{t:"Sim — têm muitos seguidores.",ok:false}],exp:"Ser famoso não significa ter sempre razão. Verifica!"},
      {q:"Um site .com é sempre de confiança?",a:[{t:"Não — qualquer pessoa pode criar.",ok:true},{t:"Sim — .com é oficial.",ok:false},{t:"Sim — é verificado.",ok:false}],exp:"Qualquer pessoa pode criar um .com — verifica a fonte!"},
      {q:"O que é o pensamento crítico online?",a:[{t:"Questionar e verificar antes de acreditar.",ok:true},{t:"Acreditar em tudo.",ok:false},{t:"Só ler ciência.",ok:false}],exp:"Questiona tudo: quem escreveu? Quando? Tem provas?"},
      {q:"Mensagem alarmante no WhatsApp — o que fazes?",a:[{t:"Verificar antes de partilhar.",ok:true},{t:"Reencaminhar a todos.",ok:false},{t:"Acreditar — veio de amigo.",ok:false}],exp:"WhatsApp é um dos maiores meios de fake news — verifica!"},
    ],
    cyberbullying: [
      {q:"O que é cyberbullying?",a:[{t:"Bullying por meios digitais.",ok:true},{t:"Um vírus.",ok:false},{t:"Um jogo violento.",ok:false}],exp:"Cyberbullying é tão sério como o bullying presencial!"},
      {q:"Se alguém te magoar online, deves…",a:[{t:"Não responder, guardar provas e contar a adulto.",ok:true},{t:"Responder da mesma forma.",ok:false},{t:"Apagar e esquecer.",ok:false}],exp:"Guarda sempre provas e pede ajuda a um adulto!"},
      {q:"Pode-se fazer cyberbullying sem perceber?",a:[{t:"Sim — partilhar conteúdo negativo também é.",ok:true},{t:"Não — é sempre intencional.",ok:false},{t:"Não — se não disseste nada.",ok:false}],exp:"Gostar ou partilhar conteúdos que humilham também é bullying!"},
      {q:"A quem reportar cyberbullying?",a:[{t:"Plataforma, adultos e se grave à polícia.",ok:true},{t:"Só aos amigos.",ok:false},{t:"Não se pode reportar.",ok:false}],exp:"Há sempre formas de pedir ajuda — não estás sozinho!"},
      {q:"Cyberbullying afeta a saúde mental?",a:[{t:"Sim — causa ansiedade e tristeza reais.",ok:true},{t:"Não — é só virtual.",ok:false},{t:"Só se for sensível.",ok:false}],exp:"'É só virtual' não existe — as emoções são sempre reais!"},
      {q:"Porque é pior que bullying presencial?",a:[{t:"Acontece 24h e chega a muitas pessoas.",ok:true},{t:"Dói mais fisicamente.",ok:false},{t:"É mais fácil de provar.",ok:false}],exp:"Online não há descanso e pode espalhar-se muito rápido!"},
      {q:"Colega partilhou foto tua sem pedir. O que fazes?",a:[{t:"Pedir para apagar, reportar e contar a adulto.",ok:true},{t:"Partilhar dele também.",ok:false},{t:"Ignorar.",ok:false}],exp:"Partilhar fotos sem permissão pode ser ilegal!"},
      {q:"O que é a netiqueta?",a:[{t:"Boas maneiras na internet.",ok:true},{t:"Uma rede social.",ok:false},{t:"Um vírus.",ok:false}],exp:"Online somos todos pessoas reais — trata os outros bem!"},
      {q:"Podes ser punido por cyberbullying?",a:[{t:"Sim — tem consequências reais.",ok:true},{t:"Não — é só a internet.",ok:false},{t:"Só com palavrões.",ok:false}],exp:"Cyberbullying pode ter consequências na escola e legais!"},
      {q:"Vês alguém a sofrer cyberbullying. O que fazes?",a:[{t:"Apoiar e reportar.",ok:true},{t:"Ignorar.",ok:false},{t:"Partilhar para ver.",ok:false}],exp:"Ser testemunha ativa faz a diferença!"},
    ],
    privacidade: [
      {q:"O que é privacidade digital?",a:[{t:"Controlar os teus dados pessoais online.",ok:true},{t:"Usar internet em segredo.",ok:false},{t:"Ter computador só para ti.",ok:false}],exp:"Privacidade digital é um direito fundamental!"},
      {q:"O que são dados pessoais?",a:[{t:"Informação que te identifica.",ok:true},{t:"Dados do disco rígido.",ok:false},{t:"Passwords.",ok:false}],exp:"Nome, morada, telefone, fotos — tudo é dado pessoal!"},
      {q:"App pede acesso à câmara. Deves…",a:[{t:"Pensar se é mesmo necessário.",ok:true},{t:"Aceitar sempre.",ok:false},{t:"Recusar sempre.",ok:false}],exp:"Dá apenas as permissões que a app realmente precisa!"},
      {q:"Porque não partilhar localização em tempo real?",a:[{t:"Qualquer pessoa sabe onde estás.",ok:true},{t:"Gasta bateria.",ok:false},{t:"Torna o telemóvel lento.",ok:false}],exp:"Localização em tempo real pode ser perigosa!"},
      {q:"O que é o RGPD?",a:[{t:"Lei europeia que protege dados pessoais.",ok:true},{t:"Um vírus europeu.",ok:false},{t:"Um programa de segurança.",ok:false}],exp:"O RGPD garante que as empresas protejam os teus dados!"},
      {q:"O que é o histórico do browser?",a:[{t:"Lista dos sites visitados.",ok:true},{t:"Ficheiros guardados.",ok:false},{t:"Passwords.",ok:false}],exp:"Em computadores partilhados apaga o histórico!"},
      {q:"Porque apps gratuitas são grátis?",a:[{t:"Usam os teus dados para publicidade.",ok:true},{t:"São feitas por voluntários.",ok:false},{t:"O governo paga.",ok:false}],exp:"'Grátis' muitas vezes significa que os teus dados são o produto!"},
      {q:"O que fazer com contas que já não usas?",a:[{t:"Apagar — menos dados expostos.",ok:true},{t:"Deixar ficar.",ok:false},{t:"Mudar o email.",ok:false}],exp:"Menos contas ativas = menos risco!"},
      {q:"Podes pedir a uma empresa para apagar os teus dados?",a:[{t:"Sim — direito garantido pelo RGPD.",ok:true},{t:"Não — são da empresa.",ok:false},{t:"Só se pagares.",ok:false}],exp:"O 'direito ao apagamento' é garantido na Europa!"},
      {q:"O que é encriptação?",a:[{t:"Transformar dados em código ilegível.",ok:true},{t:"Apagar dados.",ok:false},{t:"Fazer backup.",ok:false}],exp:"Encriptação protege os teus dados de olhos indiscretos!"},
    ],
    wifiPublico: [
      {q:"Num Wi-Fi público, o melhor é…",a:[{t:"Evitar passwords e dados sensíveis.",ok:true},{t:"Fazer compras e pagamentos.",ok:false},{t:"Partilhar tudo normalmente.",ok:false}],exp:"Em redes públicas os teus dados podem ser espiados!"},
      {q:"Se o Wi-Fi se chama 'FREE WIFI!!!', deves…",a:[{t:"Desconfiar e pedir ajuda a um adulto.",ok:true},{t:"Ligar sempre — é grátis!",ok:false},{t:"Partilhar com todos os amigos.",ok:false}],exp:"Redes falsas podem roubar os teus dados!"},
      {q:"Quando usas Wi-Fi público, procura…",a:[{t:"Sites com 'https' e cadeado 🔒.",ok:true},{t:"Qualquer site serve.",ok:false},{t:"Só sites com muitas imagens.",ok:false}],exp:"O cadeado 🔒 garante que a ligação é mais segura!"},
      {q:"Se a ligação falha e pede para instalar algo…",a:[{t:"Não instalar e pedir ajuda.",ok:true},{t:"Instalar para ficar a funcionar.",ok:false},{t:"Reiniciar o computador.",ok:false}],exp:"Nunca instales programas desconhecidos!"},
      {q:"O teu Wi-Fi de casa deve ter…",a:[{t:"Uma password forte e secreta.",ok:true},{t:"O nome da família na password.",ok:false},{t:"Sem password — é mais fácil.",ok:false}],exp:"Password fraca no Wi-Fi = perigo para toda a família!"},
    ],
    atualizacoes: [
      {q:"Atualizações do sistema servem para…",a:[{t:"Corrigir falhas e melhorar a segurança.",ok:true},{t:"Tornar o computador mais lento.",ok:false},{t:"Apagar os teus ficheiros.",ok:false}],exp:"Atualizações corrigem falhas que os hackers exploram!"},
      {q:"Quando aparece 'Atualizar', deves…",a:[{t:"Atualizar com ajuda de um adulto.",ok:true},{t:"Ignorar para sempre.",ok:false},{t:"Desligar o computador.",ok:false}],exp:"Sistemas desatualizados são mais fáceis de atacar!"},
      {q:"Apps desatualizadas podem…",a:[{t:"Ter falhas que pessoas maliciosas aproveitam.",ok:true},{t:"Ficar sempre mais seguras.",ok:false},{t:"Funcionar melhor.",ok:false}],exp:"Mantém as tuas apps sempre atualizadas!"},
      {q:"Uma boa rotina digital é…",a:[{t:"Atualizar e reiniciar quando necessário.",ok:true},{t:"Nunca mexer em nada.",ok:false},{t:"Usar sempre a versão mais antiga.",ok:false}],exp:"Atualizações regulares = computador mais seguro!"},
      {q:"Podes atualizar uma app de…",a:[{t:"A loja oficial (App Store, Play Store).",ok:true},{t:"Qualquer site da internet.",ok:false},{t:"Um email de desconhecido.",ok:false}],exp:"Só descarrega atualizações de fontes oficiais!"},
    ],
    deepfakes: [
      {q:"O que é um deepfake?",a:[{t:"Um vídeo ou imagem falso criado com IA.",ok:true},{t:"Um jogo de vídeo.",ok:false},{t:"Um tipo de vírus.",ok:false}],exp:"Com IA é possível criar vídeos falsos muito realistas!"},
      {q:"Se vês um vídeo muito estranho de alguém famoso, deves…",a:[{t:"Verificar noutras fontes antes de acreditar.",ok:true},{t:"Partilhar logo com todos.",ok:false},{t:"Acreditar sempre — está em vídeo.",ok:false}],exp:"Ver não é acreditar — verifica sempre a fonte!"},
      {q:"Deepfakes podem ser usados para…",a:[{t:"Enganar e manipular pessoas.",ok:true},{t:"Só fazer piadas inofensivas.",ok:false},{t:"Melhorar a qualidade dos vídeos.",ok:false}],exp:"Deepfakes maliciosos podem fazer mal a pessoas reais!"},
      {q:"A melhor regra quando algo parece falso é…",a:[{t:"Verificar a fonte e pedir ajuda a um adulto.",ok:true},{t:"Partilhar para ser o primeiro a avisar.",ok:false},{t:"Apagar sem dizer nada.",ok:false}],exp:"Pensa antes de partilhar — podes estar a espalhar mentiras!"},
      {q:"Como podes perceber se uma imagem é falsa?",a:[{t:"Verificar em sites de fact-checking e comparar fontes.",ok:true},{t:"Não — é impossível saber.",ok:false},{t:"Se tiver muitos likes é verdadeira.",ok:false}],exp:"Existem ferramentas e sites que ajudam a detetar imagens falsas!"},
    ],
    inteligenciaArtificial: [
      {q:"O que é a Inteligência Artificial (IA)?",a:[{t:"Computadores que aprendem a fazer tarefas sozinhos.",ok:true},{t:"Um robô físico.",ok:false},{t:"Um tipo de vírus.",ok:false}],exp:"A IA aprende com dados para resolver problemas!"},
      {q:"Um chatbot de IA pode…",a:[{t:"Cometer erros — deves verificar o que diz.",ok:true},{t:"Saber sempre a verdade.",ok:false},{t:"Sentir emoções reais.",ok:false}],exp:"A IA pode errar — usa sempre o teu sentido crítico!"},
      {q:"Quando usas IA para ajudar num trabalho, deves…",a:[{t:"Verificar e adaptar com as tuas palavras.",ok:true},{t:"Copiar diretamente sem ler.",ok:false},{t:"Esconder que usaste IA.",ok:false}],exp:"A IA é uma ajuda, não um substituto do teu esforço!"},
      {q:"A IA aprende a partir de…",a:[{t:"Grandes quantidades de dados.",ok:true},{t:"Adivinhar.",ok:false},{t:"Magia.",ok:false}],exp:"Quanto mais dados de qualidade, melhor a IA aprende!"},
      {q:"Um deepfake é criado com…",a:[{t:"Inteligência Artificial.",ok:true},{t:"Uma câmara especial.",ok:false},{t:"Photoshop manual.",ok:false}],exp:"A IA pode criar vídeos e imagens falsas muito realistas!"},
      {q:"A IA pode ser usada para coisas boas como…",a:[{t:"Diagnósticos médicos e tradução de línguas.",ok:true},{t:"Só para jogos.",ok:false},{t:"Nada de útil.",ok:false}],exp:"A IA ajuda na medicina, ciência, educação e muito mais!"},
      {q:"Quando uma IA toma uma decisão importante sobre ti, tens direito a…",a:[{t:"Ser informado e pedir explicação.",ok:true},{t:"Aceitar sempre sem questionar.",ok:false},{t:"Nenhum direito.",ok:false}],exp:"A lei europeia garante transparência nas decisões de IA!"},
      {q:"Qual é o risco de partilhar dados pessoais com apps de IA?",a:[{t:"Os dados podem ser usados sem a tua autorização.",ok:true},{t:"Nenhum risco.",ok:false},{t:"O telemóvel fica mais lento.",ok:false}],exp:"Lê sempre as políticas de privacidade antes de usar uma app!"},
    ],
    missaoFinal: [
      {q:"Qual é a melhor regra para estar seguro online?",a:[{t:"Pensar antes de clicar e pedir ajuda quando há dúvidas.",ok:true},{t:"Clicar em tudo rapidamente.",ok:false},{t:"Não usar a internet.",ok:false}],exp:"Pensar antes de agir é a chave da segurança digital!"},
      {q:"Se algo te deixa desconfortável online, deves…",a:[{t:"Parar e falar com um adulto de confiança.",ok:true},{t:"Continuar para não parecer covarde.",ok:false},{t:"Guardar segredo.",ok:false}],exp:"Nunca estás sozinho — os adultos estão lá para ajudar!"},
      {q:"Um bom cidadão digital é alguém que…",a:[{t:"Protege os seus dados e respeita os outros.",ok:true},{t:"Partilha tudo sem pensar.",ok:false},{t:"Nunca usa a internet.",ok:false}],exp:"Cidadania digital é respeito + segurança + responsabilidade!"},
      {q:"Para manter as contas seguras, deves…",a:[{t:"Usar passwords fortes e não as partilhar.",ok:true},{t:"Usar '1234' em todas as contas.",ok:false},{t:"Dizer a password aos amigos.",ok:false}],exp:"Uma boa password é a primeira linha de defesa digital!"},
      {q:"O que aprendeste nesta missão?",a:[{t:"A usar a internet com segurança e responsabilidade.",ok:true},{t:"Que a internet é sempre perigosa.",ok:false},{t:"Que não preciso de aprender nada.",ok:false}],exp:"Parabéns — és agora um verdadeiro Herói Digital! 🏆"},
    ],
  };

  // ===== Temas visuais =====
  const THEMES = [
    { skyTop:0x87d4f0, skyBot:0xd4f5c0, hillColor:0x4ade80, grassTop:0x22c55e, platTint:0x86efac, doorTint:0xfbbf24 },
    { skyTop:0xffd6e7, skyBot:0xfff0e8, hillColor:0xf9a8d4, grassTop:0xec4899, platTint:0xfda4af, doorTint:0x818cf8 },
    { skyTop:0xfef9c3, skyBot:0xfef3c7, hillColor:0xa3e635, grassTop:0x65a30d, platTint:0xbef264, doorTint:0xf97316 },
    { skyTop:0xd1fae5, skyBot:0xecfdf5, hillColor:0x6ee7b7, grassTop:0x059669, platTint:0x6ee7b7,  doorTint:0xff6b6b },
    { skyTop:0xede9fe, skyBot:0xf5f3ff, hillColor:0xc4b5fd, grassTop:0x7c3aed, platTint:0xa78bfa,  doorTint:0x34d399 },
    { skyTop:0xffedd5, skyBot:0xfef3c7, hillColor:0xfca5a1, grassTop:0xef4444, platTint:0xfca5a5,  doorTint:0x2dd4bf },
    { skyTop:0xe0f2fe, skyBot:0xf0f9ff, hillColor:0x7dd3fc, grassTop:0x0284c7, platTint:0x7dd3fc,  doorTint:0xfb923c },
    { skyTop:0xdcfce7, skyBot:0xf0fdf4, hillColor:0x86efac, grassTop:0x16a34a, platTint:0x86efac,  doorTint:0xf472b6 },
    { skyTop:0xfce7f3, skyBot:0xfff1f2, hillColor:0xfda4af, grassTop:0xe11d48, platTint:0xfda4af,  doorTint:0x4ade80 },
    { skyTop:0xe8f8ff, skyBot:0xffffff, hillColor:0x93c5fd, grassTop:0x2563eb, platTint:0x93c5fd,  doorTint:0xfde047 },
  ];

  // ===== Níveis — ❤️ apenas nos níveis 5, 8, 11, 13, 15 =====
  const LEVELS = [
    { name:"Nível 1 — O Meu Computador", theme:0, quizTheme:"dispositivos", worldW:2600, spawn:{x:120,y:460}, doorX:2200,
      platforms:[{x:0,y:520,w:700,h:40},{x:800,y:460,w:280,h:26},{x:1180,y:395,w:280,h:26},{x:1560,y:460,w:280,h:26},{x:1900,y:520,w:900,h:40}],
      items:[{x:800,y:410,kind:"egg_yellow"},{x:1180,y:345,kind:"egg_gold"},{x:1560,y:410,kind:"flower"},{x:400,y:470,kind:"basket"}],
      malwares:[{x:600,y:480,vx:130},{x:1750,y:480,vx:-140}] },
    { name:"Nível 2 — A Internet", theme:1, quizTheme:"internet", worldW:2800, spawn:{x:120,y:460}, doorX:2450,
      platforms:[{x:0,y:520,w:620,h:40},{x:720,y:460,w:260,h:26},{x:1080,y:385,w:260,h:26},{x:1440,y:460,w:260,h:26},{x:1800,y:385,w:260,h:26},{x:2140,y:520,w:900,h:40}],
      items:[{x:720,y:410,kind:"egg_blue"},{x:1080,y:335,kind:"egg_gold"},{x:1440,y:410,kind:"flower"},{x:1800,y:335,kind:"basket"}],
      malwares:[{x:500,y:480,vx:145},{x:1560,y:480,vx:-155},{x:2300,y:480,vx:140}] },
    { name:"Nível 3 — Passwords Fortes", theme:2, quizTheme:"passwords", worldW:2900, spawn:{x:120,y:460}, doorX:2560,
      platforms:[{x:0,y:520,w:520,h:40},{x:620,y:470,w:240,h:26},{x:940,y:400,w:240,h:26},{x:1260,y:330,w:240,h:26},{x:1580,y:400,w:240,h:26},{x:1900,y:470,w:240,h:26},{x:2200,y:520,w:900,h:40}],
      items:[{x:620,y:420,kind:"egg_pink"},{x:940,y:350,kind:"egg_gold"},{x:1260,y:280,kind:"flower"},{x:1580,y:350,kind:"egg_yellow"},{x:1900,y:420,kind:"basket"}],
      malwares:[{x:400,y:480,vx:155},{x:1400,y:480,vx:-160},{x:2050,y:480,vx:155}] },
    { name:"Nível 4 — Sites Seguros", theme:3, quizTheme:"sitesSeguro", worldW:3000, spawn:{x:120,y:460}, doorX:2700,
      platforms:[{x:0,y:520,w:520,h:40},{x:640,y:460,w:260,h:26},{x:1010,y:380,w:260,h:26},{x:1380,y:460,w:260,h:26},{x:1750,y:380,w:260,h:26},{x:2120,y:460,w:260,h:26},{x:2460,y:520,w:840,h:40}],
      items:[{x:640,y:410,kind:"flower"},{x:1010,y:330,kind:"egg_blue"},{x:1380,y:410,kind:"egg_gold"},{x:1750,y:330,kind:"flower"},{x:2120,y:410,kind:"basket"}],
      malwares:[{x:440,y:480,vx:160},{x:1200,y:480,vx:-165},{x:1940,y:480,vx:165},{x:2640,y:480,vx:-160}] },
    { name:"Nível 5 — Estranhos Online", theme:4, quizTheme:"estranhosOnline", worldW:3000, spawn:{x:120,y:460}, doorX:2680,
      platforms:[{x:0,y:520,w:520,h:40},{x:610,y:460,w:240,h:26},{x:930,y:390,w:240,h:26},{x:1250,y:320,w:240,h:26},{x:1570,y:390,w:240,h:26},{x:1890,y:460,w:240,h:26},{x:2200,y:520,w:1000,h:40}],
      items:[{x:610,y:410,kind:"egg_yellow"},{x:930,y:340,kind:"flower"},{x:1250,y:270,kind:"egg_gold"},{x:1570,y:340,kind:"basket"},{x:1890,y:410,kind:"heart"},{x:320,y:470,kind:"egg_pink"}],
      malwares:[{x:500,y:480,vx:165},{x:1100,y:480,vx:-170},{x:1760,y:480,vx:170}], extraMid:true },
    { name:"Nível 6 — Vírus e Malware", theme:5, quizTheme:"virus", worldW:3000, spawn:{x:120,y:460}, doorX:2700,
      platforms:[{x:0,y:520,w:560,h:40},{x:680,y:460,w:240,h:26},{x:1040,y:380,w:240,h:26},{x:1400,y:300,w:240,h:26},{x:1760,y:380,w:240,h:26},{x:2120,y:460,w:240,h:26},{x:2460,y:520,w:840,h:40}],
      items:[{x:680,y:410,kind:"flower"},{x:1040,y:330,kind:"egg_blue"},{x:1400,y:250,kind:"egg_gold"},{x:1760,y:330,kind:"flower"},{x:2120,y:410,kind:"basket"}],
      malwares:[{x:460,y:480,vx:175},{x:1230,y:480,vx:-180},{x:1950,y:480,vx:180},{x:2700,y:480,vx:-175}], extraMid:true },
    { name:"Nível 7 — Redes Sociais", theme:6, quizTheme:"redesSociais", worldW:3000, spawn:{x:120,y:460}, doorX:2700,
      platforms:[{x:0,y:520,w:520,h:40},{x:640,y:460,w:220,h:26},{x:980,y:380,w:220,h:26},{x:1320,y:300,w:220,h:26},{x:1660,y:380,w:220,h:26},{x:2000,y:460,w:220,h:26},{x:2360,y:520,w:940,h:40}],
      items:[{x:640,y:410,kind:"egg_pink"},{x:980,y:330,kind:"egg_gold"},{x:1320,y:250,kind:"flower"},{x:1660,y:330,kind:"basket"},{x:2000,y:410,kind:"egg_blue"}],
      malwares:[{x:480,y:480,vx:180},{x:1180,y:480,vx:-185},{x:1880,y:480,vx:185},{x:2580,y:480,vx:-180}], extraMid:true },
    { name:"Nível 8 — Fake News", theme:7, quizTheme:"fakeNews", worldW:3200, spawn:{x:120,y:460}, doorX:2900,
      platforms:[{x:0,y:520,w:560,h:40},{x:680,y:450,w:220,h:26},{x:1020,y:370,w:220,h:26},{x:1360,y:290,w:220,h:26},{x:1700,y:370,w:220,h:26},{x:2040,y:450,w:220,h:26},{x:2420,y:520,w:1000,h:40}],
      items:[{x:680,y:400,kind:"egg_yellow"},{x:1020,y:320,kind:"flower"},{x:1360,y:240,kind:"egg_gold"},{x:1700,y:320,kind:"basket"},{x:2040,y:400,kind:"heart"},{x:380,y:470,kind:"egg_pink"}],
      malwares:[{x:540,y:480,vx:190},{x:1230,y:480,vx:-195},{x:1930,y:480,vx:195},{x:2660,y:480,vx:-190}], extraMid:true },
    { name:"Nível 9 — Cyberbullying", theme:8, quizTheme:"cyberbullying", worldW:3000, spawn:{x:120,y:460}, doorX:2700,
      platforms:[{x:0,y:520,w:500,h:40},{x:610,y:460,w:200,h:26},{x:910,y:380,w:200,h:26},{x:1210,y:300,w:200,h:26},{x:1510,y:220,w:200,h:26},{x:1810,y:300,w:200,h:26},{x:2110,y:380,w:200,h:26},{x:2460,y:520,w:840,h:40}],
      items:[{x:610,y:410,kind:"egg_blue"},{x:910,y:330,kind:"flower"},{x:1210,y:250,kind:"egg_gold"},{x:1510,y:170,kind:"basket"},{x:1810,y:250,kind:"flower"},{x:2110,y:330,kind:"egg_yellow"}],
      malwares:[{x:440,y:480,vx:200},{x:1080,y:480,vx:-205},{x:1730,y:480,vx:205},{x:2380,y:480,vx:-200}], extraMid:true },
    { name:"Nível 10 — Privacidade Digital", theme:9, quizTheme:"privacidade", worldW:3200, spawn:{x:120,y:460}, doorX:2900,
      platforms:[{x:0,y:520,w:500,h:40},{x:600,y:460,w:200,h:26},{x:890,y:380,w:200,h:26},{x:1180,y:300,w:200,h:26},{x:1470,y:220,w:200,h:26},{x:1760,y:300,w:200,h:26},{x:2050,y:380,w:200,h:26},{x:2340,y:460,w:200,h:26},{x:2660,y:520,w:860,h:40}],
      items:[{x:600,y:410,kind:"egg_pink"},{x:890,y:330,kind:"flower"},{x:1180,y:250,kind:"egg_gold"},{x:1470,y:170,kind:"basket"},{x:1760,y:250,kind:"egg_gold"},{x:2050,y:330,kind:"flower"},{x:2340,y:410,kind:"egg_blue"},{x:350,y:470,kind:"heart"}],
      malwares:[{x:440,y:480,vx:210},{x:1040,y:480,vx:-215},{x:1640,y:480,vx:215},{x:2240,y:480,vx:-210},{x:2840,y:480,vx:205}], extraMid:true },
    { name:"Nível 11 — Wi-Fi Público", theme:0, quizTheme:"wifiPublico", worldW:3000, spawn:{x:120,y:460}, doorX:2700,
      platforms:[{x:0,y:520,w:500,h:40},{x:620,y:460,w:220,h:26},{x:920,y:400,w:200,h:26},{x:1220,y:340,w:190,h:26},{x:1500,y:400,w:200,h:26},{x:1780,y:460,w:220,h:26},{x:2100,y:520,w:1000,h:40}],
      items:[{x:620,y:410,kind:"egg_blue"},{x:1220,y:290,kind:"egg_gold"},{x:1780,y:410,kind:"flower"},{x:400,y:470,kind:"heart"},{x:920,y:350,kind:"basket"}],
      malwares:[{x:440,y:480,vx:220},{x:1080,y:480,vx:-230},{x:1860,y:480,vx:225}], extraMid:true },
    { name:"Nível 12 — Atualizações", theme:1, quizTheme:"atualizacoes", worldW:3200, spawn:{x:120,y:460}, doorX:2920,
      platforms:[{x:0,y:520,w:520,h:40},{x:640,y:440,w:190,h:26},{x:920,y:360,w:190,h:26},{x:1200,y:440,w:190,h:26},{x:1480,y:360,w:190,h:26},{x:1760,y:440,w:190,h:26},{x:2060,y:520,w:1200,h:40}],
      items:[{x:640,y:390,kind:"egg_pink"},{x:920,y:310,kind:"egg_gold"},{x:1480,y:310,kind:"flower"},{x:1760,y:390,kind:"basket"},{x:1200,y:390,kind:"egg_blue"}],
      malwares:[{x:480,y:480,vx:235},{x:1340,y:480,vx:-245},{x:2150,y:480,vx:240}], extraMid:true },
    { name:"Nível 13 — Deepfakes", theme:2, quizTheme:"deepfakes", worldW:3400, spawn:{x:120,y:460}, doorX:3100,
      platforms:[{x:0,y:520,w:520,h:40},{x:680,y:440,w:170,h:26},{x:960,y:360,w:170,h:26},{x:1240,y:280,w:170,h:26},{x:1520,y:360,w:170,h:26},{x:1800,y:440,w:170,h:26},{x:2080,y:360,w:170,h:26},{x:2360,y:440,w:170,h:26},{x:2680,y:520,w:1200,h:40}],
      items:[{x:680,y:390,kind:"egg_yellow"},{x:1240,y:230,kind:"egg_gold"},{x:1800,y:390,kind:"flower"},{x:2360,y:390,kind:"basket"},{x:400,y:470,kind:"heart"},{x:960,y:310,kind:"egg_blue"}],
      malwares:[{x:500,y:480,vx:250},{x:1380,y:480,vx:-260},{x:2200,y:480,vx:255},{x:2900,y:480,vx:-250}], extraMid:true },
    { name:"Nível 14 — Inteligência Artificial", theme:4, quizTheme:"inteligenciaArtificial", worldW:3400, spawn:{x:120,y:460}, doorX:3100,
      platforms:[{x:0,y:520,w:520,h:40},{x:640,y:450,w:180,h:26},{x:920,y:375,w:180,h:26},{x:1200,y:300,w:180,h:26},{x:1480,y:375,w:180,h:26},{x:1760,y:450,w:180,h:26},{x:2040,y:375,w:180,h:26},{x:2320,y:300,w:180,h:26},{x:2600,y:450,w:180,h:26},{x:2880,y:520,w:1200,h:40}],
      items:[{x:640,y:400,kind:"egg_blue"},{x:1200,y:250,kind:"egg_gold"},{x:1760,y:400,kind:"flower"},{x:2320,y:250,kind:"basket"},{x:2600,y:400,kind:"egg_pink"},{x:400,y:470,kind:"heart"},{x:920,y:325,kind:"egg_yellow"}],
      malwares:[{x:480,y:480,vx:258},{x:1340,y:480,vx:-268},{x:2160,y:480,vx:263},{x:2860,y:480,vx:-258}], extraMid:true },
    { name:"Nível 15 — Missão Final! 🏆", theme:3, quizTheme:"missaoFinal", worldW:3600, spawn:{x:120,y:460}, doorX:3300,
      platforms:[{x:0,y:520,w:520,h:40},{x:640,y:450,w:190,h:26},{x:920,y:380,w:180,h:26},{x:1200,y:310,w:180,h:26},{x:1480,y:380,w:180,h:26},{x:1760,y:450,w:180,h:26},{x:2040,y:380,w:180,h:26},{x:2320,y:310,w:180,h:26},{x:2600,y:450,w:190,h:26},{x:2940,y:520,w:1200,h:40}],
      items:[{x:640,y:400,kind:"egg_pink"},{x:1200,y:260,kind:"egg_gold"},{x:1760,y:400,kind:"flower"},{x:2320,y:260,kind:"basket"},{x:2600,y:400,kind:"egg_blue"},{x:400,y:470,kind:"heart"},{x:920,y:330,kind:"egg_yellow"}],
      malwares:[{x:480,y:480,vx:270},{x:1300,y:480,vx:-280},{x:2080,y:480,vx:275},{x:2760,y:480,vx:-270},{x:3100,y:480,vx:265}], extraMid:true },
  ];

  // ===== Phaser =====
  let sceneRef = null, currentLevel = 0;
  let bgGraphics = null, hillsGraphics = null, groundGraphics = null, decorGraphics = null, starsGraphics = null;
  let clouds = [], butterflies = [], bees = [], petalEmitter = null;
  let player, platforms, itemsGroup, malwareGroup, door;
  let cursors, keySpace;
  let hudText, scoreText, heartsGfx, tipText, eggCountText;
  let progressBg, progressFill;
  let pauseOverlayGfx = null, pauseLabel = null, pauseVanImg = null;
  let transitionGfx = null, transitionLabel = null;
  let shadowGfx = null;
  let score = 0, lives = 3, livesLostThisLevel = 0;
  const MAX_LIVES = 5;
  let touch = { left: false, right: false, jump: false };
  let awaitingQuiz = false, awaitingStory = false;
  let powered = false, poweredTimer = null, invuln = false;
  let eggsCollected = 0, eggsTotal = 0;
  const GRAVITY = 1100;

  const config = {
    type: Phaser.AUTO,
    resolution: window.devicePixelRatio || 1,
    width: 960, height: 540,
    parent: "game",
    backgroundColor: "#87ceeb",
    physics: { default: "arcade", arcade: { gravity: { y: GRAVITY }, debug: false, overlapBias: 12, tileBias: 32 } },
    scale: { mode: Phaser.Scale.ENVELOP, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: { create, update }
  };

  const game = new Phaser.Game(config);
  window.__internetSegura_game = game;

  // ============================================================
  //  CREATE
  // ============================================================
  function create() {
    sceneRef = this;
    cursors  = this.input.keyboard.createCursorKeys();
    keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    this.physics.world.setBounds(0, 0, 2600, 540);
    this.cameras.main.setBounds(0, 0, 2600, 540);

    makeTextures(this);
    initBackground(this);

    // Sombra jogador
    shadowGfx = this.add.graphics().setDepth(1);

    // HUD (mesmo estilo do original)
    hudText      = this.add.text(14, 12, "", { fontSize: "18px", fontStyle: "900", color: "#14532d", stroke: "#fffde7", strokeThickness: 3 }).setScrollFactor(0).setDepth(100);
    scoreText    = this.add.text(14, 36, "", { fontSize: "16px", fontStyle: "900", color: "#14532d", stroke: "#fffde7", strokeThickness: 3 }).setScrollFactor(0).setDepth(100);
    heartsGfx    = this.add.graphics().setScrollFactor(0).setDepth(100);
    tipText      = this.add.text(14, 80, "", { fontSize: "14px", fontStyle: "800", color: "#166534", stroke: "#fffde7", strokeThickness: 2 }).setScrollFactor(0).setDepth(100);
    eggCountText = this.add.text(14,100, "", { fontSize: "13px", fontStyle: "800", color: "#92400e", stroke: "#fffde7", strokeThickness: 2 }).setScrollFactor(0).setDepth(100);

    // Barra de progresso com jogador e porta
    progressBg   = this.add.graphics().setScrollFactor(0).setDepth(100);
    progressFill = this.add.graphics().setScrollFactor(0).setDepth(100);
    progressBg.fillStyle(0x000000, 0.22);
    progressBg.fillRoundedRect(8, 116, 230, 12, 6);

    // Ecrã de pausa
    pauseOverlayGfx = this.add.graphics().setScrollFactor(0).setDepth(500);
    pauseVanImg  = this.add.image(480, 240, "vanberto_open").setScrollFactor(0).setDepth(501).setScale(3).setAlpha(0);
    pauseLabel   = this.add.text(480, 370, "⏸ PAUSA", { fontSize: "48px", fontStyle: "900", color: "#14532d", stroke: "#fffde7", strokeThickness: 7 }).setOrigin(0.5).setScrollFactor(0).setDepth(501).setAlpha(0);

    // Transição entre níveis
    transitionGfx   = this.add.graphics().setScrollFactor(0).setDepth(800).setAlpha(0);
    transitionLabel = this.add.text(480, 270, "", { fontSize: "36px", fontStyle: "900", color: "#ffffff", stroke: "#0f172a", strokeThickness: 8, align: "center" }).setOrigin(0.5).setScrollFactor(0).setDepth(801).setAlpha(0);

    // Grupos física
    platforms    = this.physics.add.staticGroup();
    itemsGroup   = this.physics.add.group({ allowGravity: false });
    malwareGroup = this.physics.add.group();

    player = this.physics.add.sprite(120, 460, "vanberto_open");
    player.setCollideWorldBounds(true);
    player.body.setSize(44, 48);
    player.body.setOffset(26, 40);

    this.physics.add.collider(player, platforms);
    this.physics.add.overlap(player, itemsGroup, onCollectItem, null, this);
    this.physics.add.collider(malwareGroup, platforms);
    this.physics.add.collider(player, malwareGroup, onHitMalware, null, this);

    this.cameras.main.startFollow(player, true, 0.08, 0.08);
    this.cameras.main.setDeadzone(140, 90);

    createTouchInput(this);
    loadGame();
    btnMute.textContent = muted ? "🔇 Som: OFF" : "🔊 Som: ON";
    loadLevel(this, currentLevel || 0);
    scheduleBlink(this);

    // Controlos professor
    if (btnPause && btnRestart) {
      btnPause.onclick = () => {
        if (!sceneRef) return;
        pausedByTeacher = !pausedByTeacher;
        if (pausedByTeacher) {
          sceneRef.physics.pause();
          btnPause.textContent = "▶ Continuar";
          showPauseScreen(true);
        } else {
          if (!awaitingQuiz && startOverlay.classList.contains("hidden") && historyOverlay.classList.contains("hidden"))
            sceneRef.physics.resume();
          btnPause.textContent = "⏸ Pausa";
          showPauseScreen(false);
        }
      };
      btnRestart.onclick = () => {
        if (!sceneRef) return;
        pausedByTeacher = false;
        btnPause.textContent = "⏸ Pausa";
        showPauseScreen(false);
        quizOverlay.classList.add("hidden");
        btnCloseQuiz.classList.add("hidden");
        awaitingQuiz = false;
        historyOverlay.classList.add("hidden");
        touch.left = touch.right = touch.jump = false;
        sceneRef.physics.resume();
        loadLevel(sceneRef, currentLevel);
        saveGame();
      };
    }

    window.addEventListener("keydown", (e) => {
      if (e.key?.toLowerCase() === "h") {
        highContrast = !highContrast;
        document.body.classList.toggle("high-contrast", highContrast);
        saveGame();
        tipText.setText(highContrast ? "🌗 Alto contraste: ON" : "🌗 Alto contraste: OFF");
      }
    });
  }

  function showPauseScreen(on) {
    if (!pauseOverlayGfx) return;
    if (on) {
      pauseOverlayGfx.clear();
      pauseOverlayGfx.fillStyle(0x000000, 0.55);
      pauseOverlayGfx.fillRect(0, 0, 960, 540);
      pauseVanImg.setAlpha(1);
      sceneRef.tweens.add({ targets: pauseVanImg, angle: { from: -6, to: 6 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      pauseLabel.setAlpha(1);
    } else {
      pauseOverlayGfx.clear();
      pauseVanImg.setAlpha(0);
      pauseLabel.setAlpha(0);
      sceneRef.tweens.killTweensOf(pauseVanImg);
      pauseVanImg.setAngle(0);
    }
  }

  // ============================================================
  //  UPDATE
  // ============================================================
  function update() {
    if (awaitingQuiz || !startOverlay.classList.contains("hidden") || !historyOverlay.classList.contains("hidden")) {
      player.setVelocityX(0);
      applyVanBertoTexture(sceneRef);
      updateShadow();
      return;
    }

    const speed = powered ? 320 : 280;
    const leftDown  = cursors.left.isDown  || touch.left;
    const rightDown = cursors.right.isDown || touch.right;
    const jumpDown  = cursors.up.isDown || keySpace.isDown || touch.jump;

    if (leftDown && !rightDown) {
      player.setVelocityX(-speed); player.setFlipX(true);  player.setAngle(-2);
    } else if (rightDown && !leftDown) {
      player.setVelocityX(speed);  player.setFlipX(false); player.setAngle(2);
    } else {
      player.setVelocityX(0); player.setAngle(0);
    }
    player.setScale(powered ? 1.18 : 1.0);

    if (jumpDown && player.body.blocked.down) {
      player.setVelocityY(powered ? -680 : -650);
      ensureAudio(); SFX.jump();
      touch.jump = false;
      sceneRef.tweens.add({ targets: player, scaleY: powered ? 1.26 : 1.11, scaleX: powered ? 1.11 : 0.95, duration: 120, yoyo: true });
    }

    applyVanBertoTexture(sceneRef);
    updateShadow();

    // Estrelas a piscar
    if (starsGraphics && starData.length) {
      starsGraphics.clear();
      const t = sceneRef.time.now * 0.001;
      starData.forEach(s => {
        const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        starsGraphics.fillStyle(0xffffff, alpha);
        starsGraphics.fillCircle(s.x, s.y, s.r);
      });
    }

    // Atualiza barra de progresso com posição do jogador em tempo real
    if (progressFill && LEVELS[currentLevel]) updateHUD(LEVELS[currentLevel]);

    // Borboletas
    butterflies.forEach(b => {
      b.x += b.vx;
      b.y += Math.sin(b.x * 0.012 + b.phase) * 0.65;
      b.t += 0.1;
      drawButterfly(b.gfx, b.x, b.y, b.c1, b.c2, b.t);
      const L = LEVELS[currentLevel];
      if (b.x > L.worldW + 80) b.x = -60;
      if (b.x < -80) b.x = L.worldW + 60;
    });

    // Abelhas decorativas (amigas!)
    bees.forEach(b => {
      b.x += b.vx;
      b.y += Math.sin(b.x * 0.018 + b.phase) * 0.9;
      b.t += 0.18;
      drawBee(b.gfx, b.x, b.y, b.t, b.vx > 0);
      const L = LEVELS[currentLevel];
      if (b.x > L.worldW + 80) b.x = -60;
      if (b.x < -80) b.x = L.worldW + 60;
    });

    malwareGroup.getChildren().forEach(m => {
      if (m.body.blocked.left)  m.setVelocityX( Math.abs(m.body.velocity.x));
      if (m.body.blocked.right) m.setVelocityX(-Math.abs(m.body.velocity.x));
      m.rotation += 0.022;
    });
  }

  function updateShadow() {
    if (!shadowGfx || !player) return;
    shadowGfx.clear();
    const px = player.x, py = player.y;
    let groundY = 520;
    platforms.getChildren().forEach(p => {
      if (!p.body) return;
      if (px >= p.body.left && px <= p.body.right && p.body.top > py && p.body.top < groundY)
        groundY = p.body.top;
    });
    const dist  = Math.max(0, groundY - py);
    const alpha = Math.max(0, 0.32 - dist * 0.001);
    const sc    = Math.max(0.3, 1 - dist * 0.003);
    shadowGfx.fillStyle(0x000000, alpha);
    shadowGfx.fillEllipse(player.x, groundY + 2, 44 * sc, 10 * sc);
  }

  // ===== Borboletas =====
  function spawnButterflies(scene, worldW) {
    butterflies.forEach(b => b.gfx.destroy());
    butterflies = [];
    const cols = [0xf9a8d4, 0xc4b5fd, 0xfde68a, 0x86efac, 0x93c5fd, 0xfda4af];
    const count = 4 + (currentLevel % 3);
    for (let i = 0; i < count; i++) {
      const gfx = scene.add.graphics().setDepth(-5);
      const bx  = Math.random() * worldW;
      const by  = 80 + Math.random() * 280;
      const vx  = (Math.random() < 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.5);
      butterflies.push({ gfx, x: bx, y: by, vx, c1: cols[i % cols.length], c2: cols[(i + 2) % cols.length], phase: Math.random() * Math.PI * 2, t: 0 });
    }
  }

  function drawButterfly(gfx, x, y, c1, c2, t) {
    gfx.clear();
    const f = Math.abs(Math.sin(t * 3));
    gfx.fillStyle(c1, 0.72);
    gfx.fillEllipse(x - 9 * f, y - 3, 16 * f + 2, 11);
    gfx.fillEllipse(x - 7 * f, y + 4, 11 * f + 2, 8);
    gfx.fillStyle(c2, 0.72);
    gfx.fillEllipse(x + 9 * f, y - 3, 16 * f + 2, 11);
    gfx.fillEllipse(x + 7 * f, y + 4, 11 * f + 2, 8);
    gfx.fillStyle(0x1a2e0a, 0.65);
    gfx.fillEllipse(x, y, 3, 14);
  }

  // ===== Abelhas decorativas (amigas!) =====
  function spawnBees(scene, worldW) {
    bees.forEach(b => b.gfx.destroy());
    bees = [];
    const count = 2 + (currentLevel % 3);
    for (let i = 0; i < count; i++) {
      const gfx = scene.add.graphics().setDepth(-4);
      const bx  = Math.random() * worldW;
      const by  = 120 + Math.random() * 220;
      const vx  = (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.7);
      bees.push({ gfx, x: bx, y: by, vx, phase: Math.random() * Math.PI * 2, t: 0 });
    }
  }

  function drawBee(gfx, x, y, t, facingRight) {
    gfx.clear();
    const dir = facingRight ? 1 : -1;
    const wingFlap = Math.abs(Math.sin(t * 5));

    // Asas (azul claro, semitransparentes, batem rápido)
    gfx.fillStyle(0xbfdbfe, 0.65);
    gfx.fillEllipse(x - dir * 5, y - 5 - wingFlap * 4, 14, 7 + wingFlap * 3);
    gfx.fillEllipse(x - dir * 5, y + 2 - wingFlap * 2, 10, 5 + wingFlap * 2);

    // Corpo (oval amarelo)
    gfx.fillStyle(0xfde047, 1);
    gfx.fillEllipse(x, y + 2, 16, 11);

    // Riscas pretas
    gfx.fillStyle(0x1c1917, 0.8);
    gfx.fillEllipse(x - dir * 2, y + 1, 5, 9);
    gfx.fillEllipse(x + dir * 3, y + 2, 4, 9);

    // Contorno corpo
    gfx.lineStyle(1.2, 0x92400e, 0.9);
    gfx.strokeEllipse(x, y + 2, 16, 11);

    // Cabeça (pequena, redonda, amarela)
    gfx.fillStyle(0xfbbf24, 1);
    gfx.fillCircle(x + dir * 9, y, 6);
    gfx.lineStyle(1, 0x92400e, 0.9);
    gfx.strokeCircle(x + dir * 9, y, 6);

    // Olho simpático (pequeno ponto preto com brilho branco)
    gfx.fillStyle(0x1c1917, 1);
    gfx.fillCircle(x + dir * 11, y - 1, 2);
    gfx.fillStyle(0xffffff, 1);
    gfx.fillCircle(x + dir * 11.5, y - 1.5, 0.8);

    // Ferrão pequenino (atrás)
    gfx.fillStyle(0x92400e, 1);
    gfx.fillTriangle(
      x - dir * 8, y + 2,
      x - dir * 13, y + 1,
      x - dir * 13, y + 3
    );
  }
  function startPetals(scene, worldW) {
    if (petalEmitter) { petalEmitter.stop(); petalEmitter.destroy(); }
    petalEmitter = scene.add.particles(0, 0, "petal", {
      x: { min: 0, max: worldW }, y: -10,
      speedX: { min: -12, max: 12 }, speedY: { min: 18, max: 42 },
      rotate: { min: 0, max: 360 }, lifespan: { min: 5000, max: 9000 },
      frequency: 380, quantity: 1, alpha: { start: 0.7, end: 0 },
      scale: { min: 0.6, max: 1.2 }, gravityY: 0
    }).setDepth(-3);
  }

  // ===== Dificuldade =====
  function difficultyFactor(idx) {
    let f = 1 + idx * 0.035;
    if (idx >= 10) f += 0.18 + (idx - 10) * 0.04;
    return Math.min(2.2, f);
  }

  // ===== Carregar Nível =====
  function loadLevel(scene, idx) {
    currentLevel = idx;
    const L = LEVELS[currentLevel];
    const T = THEMES[L.theme % THEMES.length];

    scene.physics.world.setBounds(0, 0, L.worldW, 540);
    scene.cameras.main.setBounds(0, 0, L.worldW, 540);

    platforms.clear(true, true);
    itemsGroup.clear(true, true);
    malwareGroup.clear(true, true);
    if (door) door.destroy();

    awaitingQuiz = false; invuln = false;
    clearPower(scene);
    livesLostThisLevel = 0;

    // contar ícones
    eggsCollected = 0;
    eggsTotal = L.items.filter(it => it.kind.startsWith("egg")).length;
    updateHUD(L);
    applyBackground(scene, L.theme % THEMES.length, L.worldW);

    // Plataformas
    L.platforms.forEach(p => {
      const plat = platforms.create(p.x, p.y, "platform_grass");
      plat.displayWidth = p.w; plat.displayHeight = p.h;
      plat.refreshBody(); plat.setTint(T.platTint);
      if (plat.body) { plat.body.checkCollision.left = false; plat.body.checkCollision.right = false; }
    });

    // Porta
    door = scene.physics.add.staticSprite(L.doorX, 430, "door_easter");
    door.setTint(T.doorTint);
    scene.physics.add.overlap(player, door, () => tryOpenDoor(scene), null, scene);
    scene.tweens.add({ targets: door, alpha: { from: 1, to: 0.75 }, duration: 700, yoyo: true, repeat: -1 });

    // Itens
    const keyMap = { egg_blue:"item_egg_blue", egg_yellow:"item_egg_yellow", egg_pink:"item_egg_pink", egg_gold:"item_egg_gold", flower:"item_flower", basket:"item_basket", heart:"item_heart" };
    L.items.forEach(it => {
      // sombra
      const shadow = scene.add.ellipse(it.x, it.y + 22, 32, 8, 0x000000, 0.18).setDepth(1);
      scene.tweens.add({ targets: shadow, scaleX: { from: 1, to: 0.7 }, alpha: { from: 0.18, to: 0.08 }, duration: 920, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });

      const obj = itemsGroup.create(it.x, it.y, keyMap[it.kind] || "item_egg_blue");
      obj.setDepth(2);
      scene.tweens.add({ targets: obj, y: obj.y - 8, duration: 920, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      obj.setData("kind", it.kind);
      obj.setData("shadow", shadow);
    });

    // Vírus
    const df = difficultyFactor(currentLevel);
    L.malwares.forEach(m => spawnVirus(scene, m.x, m.y ?? 480, m.vx, df));
    if (L.platforms.length >= 5) {
      const mid = L.platforms[Math.floor(L.platforms.length / 2)];
      spawnVirus(scene, mid.x, mid.y - 60, (currentLevel % 2 === 0) ? 170 : -170, df);
      if (currentLevel >= 10) { const q = L.platforms[Math.floor(L.platforms.length / 4)]; spawnVirus(scene, q.x, q.y - 60, (currentLevel % 2 === 0) ? -185 : 185, df); }
      if (currentLevel >= 12) { const t = L.platforms[Math.floor(L.platforms.length * 0.75)]; spawnVirus(scene, t.x, t.y - 60, (currentLevel % 2 === 0) ? 200 : -200, df); }
    }

    // Borboletas + abelhas + pétalas
    spawnButterflies(scene, L.worldW);
    spawnBees(scene, L.worldW);
    startPetals(scene, L.worldW);

    // Animação de entrada
    player.setPosition(-60, L.spawn.y);
    player.setVelocity(400, 0);
    touch.left = touch.right = touch.jump = false;
    scene.time.delayedCall(580, () => {
      player.setPosition(L.spawn.x, L.spawn.y);
      player.setVelocity(0, 0);
      snapPlayerToGround();
      player.setVelocityY(-300);
      scene.tweens.add({ targets: player, scaleX: { from: 0.85, to: 1 }, scaleY: { from: 1.15, to: 1 }, duration: 220, ease: "Bounce.easeOut" });
    });

    tipText.setText(currentLevel >= 10 ? "⚠️ Vírus mais rápidos a partir daqui — cuidado!" : "🎯 Apanha ícones de segurança · chega à 🚪 porta!");
    ensureAudio(); SFX.door();
    saveGame();
  }

  function spawnVirus(scene, x, y, vx, df) {
    const keys = ["virus_round", "virus_spike", "virus_bug"];
    const v = malwareGroup.create(x, y, keys[Math.floor(Math.random() * keys.length)]);
    v.setCollideWorldBounds(true); v.setBounce(1);
    v.setVelocityX(Math.round(vx * df));
    v.body.setSize(52, 52, true); v.setDepth(2);
    scene.tweens.add({ targets: v, scaleX: { from: 1.05, to: 1.22 }, scaleY: { from: 1.0, to: 1.14 }, duration: 430, yoyo: true, repeat: -1 });
  }

  function updateHUD(L) {
    hudText.setText(`VanBerto's — ${L.name}   (${currentLevel + 1}/${LEVELS.length})`);
    scoreText.setText(`⭐ Pontos: ${score}`);
    updateHearts();
    eggCountText.setText(`🛡️ Ícones: ${eggsCollected}/${eggsTotal}`);
    if (progressFill) {
      progressFill.clear();
      // Fundo da barra
      const BAR_X = 8, BAR_Y = 116, BAR_W = 230, BAR_H = 12;
      // Preenchimento baseado no progresso do nível (dentro do jogo)
      const levelPct = (currentLevel) / LEVELS.length;
      const levelNextPct = (currentLevel + 1) / LEVELS.length;
      // Barra de progresso geral (níveis completados — fundo verde)
      progressFill.fillStyle(0x166534, 0.55);
      progressFill.fillRoundedRect(BAR_X, BAR_Y, Math.max(6, Math.round(BAR_W * levelPct)), BAR_H, 6);
      // Progresso dentro do nível atual (posição do jogador → porta)
      if (player && L) {
        const worldW = L.worldW || 2600;
        const doorX  = L.doorX  || worldW - 200;
        const spawnX = L.spawn?.x || 120;
        const px     = Math.max(spawnX, Math.min(player.x, doorX));
        const inLevelPct = (px - spawnX) / Math.max(1, doorX - spawnX);
        const segStart = BAR_X + Math.round(BAR_W * levelPct);
        const segEnd   = BAR_X + Math.round(BAR_W * levelNextPct);
        const segW     = segEnd - segStart;
        // Segmento do nível atual preenchido até à posição do jogador
        progressFill.fillStyle(0x22c55e, 0.9);
        progressFill.fillRoundedRect(segStart, BAR_Y, Math.max(4, Math.round(segW * inLevelPct)), BAR_H, 6);
        // Ícone do jogador na barra (pequeno robô azul)
        const markerX = segStart + Math.round(segW * inLevelPct);
        progressFill.fillStyle(0x3b82f6, 1);
        progressFill.fillCircle(markerX, BAR_Y + BAR_H / 2, 7);
        progressFill.fillStyle(0xffffff, 1);
        progressFill.fillCircle(markerX, BAR_Y + BAR_H / 2, 3);
        // Ícone da porta no fim do segmento
        progressFill.fillStyle(0xf59e0b, 1);
        progressFill.fillRect(segEnd - 5, BAR_Y + 1, 8, BAR_H - 2);
        progressFill.fillStyle(0x0f172a, 0.7);
        progressFill.fillCircle(segEnd - 1, BAR_Y + BAR_H / 2, 2);
      }
    }
  }

  // Corações gráficos no HUD — cheios = vida, vazios = perdida
  function updateHearts() {
    if (!heartsGfx) return;
    heartsGfx.clear();
    const startX = 14, y = 58, size = 13, gap = 18;
    for (let i = 0; i < MAX_LIVES; i++) {
      const x = startX + i * gap;
      const full = i < lives;
      drawHudHeart(heartsGfx, x, y, size, full);
    }
  }

  function drawHudHeart(g, x, y, s, full) {
    // Coração desenhado com dois arcos + triângulo
    // s = metade da largura total
    const r = s * 0.52;
    // Arco esquerdo
    g.fillStyle(full ? 0xe11d48 : 0xfca5a5, full ? 1 : 0.45);
    g.fillCircle(x - r * 0.55, y - r * 0.18, r);
    // Arco direito
    g.fillCircle(x + r * 0.55, y - r * 0.18, r);
    // Triângulo inferior (preenche o V)
    g.fillTriangle(
      x - s,       y - r * 0.1,
      x + s,       y - r * 0.1,
      x,           y + s * 1.05
    );
    // Brilhinho branco no topo (só corações cheios)
    if (full) {
      g.fillStyle(0xffffff, 0.35);
      g.fillCircle(x - r * 0.3, y - r * 0.5, r * 0.32);
    }
    // Contorno suave
    g.lineStyle(1.2, full ? 0x9f1239 : 0xfda4af, full ? 0.7 : 0.4);
    g.strokeCircle(x - r * 0.55, y - r * 0.18, r);
    g.strokeCircle(x + r * 0.55, y - r * 0.18, r);
  }

  function snapPlayerToGround() {
    if (!player?.body || !platforms) return;
    player.body.updateFromGameObject();
    const pb = player.body;
    let best = null, bestTop = Infinity;
    platforms.getChildren().forEach(p => {
      if (!p.body) return;
      if (pb.right > p.body.left && pb.left < p.body.right) {
        const top = p.body.top;
        if (top >= pb.bottom - 2 && top < bestTop) { bestTop = top; best = p; }
      }
    });
    if (best) { const dy = pb.bottom - (best.body.top - 1); player.setVelocity(0, 0); player.y -= dy; player.body.updateFromGameObject(); }
  }

  // ===== Porta + Quiz =====
  function tryOpenDoor(scene) {
    if (awaitingQuiz) return;
    awaitingQuiz = true; snapPlayerToGround();
    scene.physics.pause(); ensureAudio(); SFX.door();
    lastQuizTheme = LEVELS[currentLevel].quizTheme;
    showQuiz(pickQuizForLevel(currentLevel, LEVELS[currentLevel].quizTheme), (ok) => {
      if (ok) { ensureAudio(); if (currentLevel === LEVELS.length - 1) SFX.finalWin(); else SFX.win(); nextLevel(scene); }
      else { scene.physics.resume(); awaitingQuiz = false; }
    });
  }

  // ===== Transição animada entre níveis =====
  function playLevelTransition(scene, nextIdx, onMidpoint) {
    if (!transitionGfx || !transitionLabel) { onMidpoint?.(); return; }
    const nextL = LEVELS[nextIdx];
    const label = nextL ? `🎯 Nível ${nextIdx + 1}\n${nextL.name.replace(/^Nível \d+ — /, "")}` : "🏆 Missão Concluída!";

    transitionGfx.clear();
    transitionGfx.fillStyle(0x0b1220, 1);
    transitionGfx.fillRect(0, 0, 960, 540);
    transitionLabel.setText(label);

    // Fade in
    scene.tweens.add({
      targets: [transitionGfx, transitionLabel],
      alpha: 1, duration: 320, ease: "Sine.easeIn",
      onComplete: () => {
        onMidpoint?.();
        // Aguarda um momento com o ecrã preto
        scene.time.delayedCall(520, () => {
          // Fade out
          scene.tweens.add({
            targets: [transitionGfx, transitionLabel],
            alpha: 0, duration: 380, ease: "Sine.easeOut"
          });
        });
      }
    });
  }

  function nextLevel(scene) {
    const next = currentLevel + 1;
    quizOverlay.classList.add("hidden"); btnCloseQuiz.classList.add("hidden");
    awaitingQuiz = false;

    // Para a física do jogador — sem levitar
    scene.physics.pause();
    player.setVelocity(0, 0);

    // Porta abre-se (dobra para o lado)
    if (door) {
      door.setOrigin(0, 0.5);
      scene.tweens.add({
        targets: door, scaleX: 0, duration: 340, ease: "Sine.easeIn",
        onComplete: () => { if (door) door.setAlpha(0); }
      });
    }

    // VanBerto anda para dentro da porta e encolhe a entrar
    const doorX = LEVELS[currentLevel].doorX;
    scene.tweens.add({
      targets: player,
      x: doorX,
      duration: 320,
      ease: "Sine.easeIn",
      onComplete: () => {
        // Encolhe e desaparece como se entrasse na porta
        scene.tweens.add({
          targets: player,
          scaleX: 0, scaleY: 0.6, alpha: 0,
          duration: 220, ease: "Sine.easeIn",
          onComplete: () => {
            player.setAlpha(1); player.setScale(1);
          }
        });
      }
    });
    player.setFlipX(false); // vira para a direita (direção da porta)

    // Partículas de celebração na porta
    const burst = scene.add.particles(0, 0, "spark_egg", {
      x: doorX, y: player.y - 20,
      speed: { min: 100, max: 280 }, lifespan: 600, quantity: 35,
      scale: { start: 1.2, end: 0 }, gravityY: 400,
      angle: { min: 0, max: 360 }
    });
    scene.time.delayedCall(400, () => burst.destroy());

    // Bónus por nível perfeito (sem perder vidas)
    if (livesLostThisLevel === 0) {
      score += 50;
      bonusStars.textContent = "⭐⭐⭐\n+50 Nível Perfeito!";
      bonusStars.classList.add("show");
      setTimeout(() => bonusStars.classList.remove("show"), 2000);
    }
    livesLostThisLevel = 0;

    // Aguarda a animação de entrada na porta antes de avançar
    setTimeout(() => {
      if (next >= LEVELS.length) {
        scene.physics.resume();
        showVictoryScreen(scene);
        return;
      }
      score += 100; scoreText.setText(`⭐ Pontos: ${score}`);
      showFloat(scene, player.x, player.y - 80, "+100 ⭐", "#facc15");
      playLevelTransition(scene, next, () => {
        showHistory(next, () => loadLevel(scene, next));
      });
      saveGame();
    }, 750);
  }
  function showGameOver() {
    try { sceneRef.physics.pause(); } catch {}
    awaitingQuiz = true;
    touch.left = touch.right = touch.jump = false;
    try { player.setVelocity(0, 0); } catch {}
    ensureAudio(); SFX.gameOver();
    document.getElementById("gameOverOverlay").classList.remove("hidden");
  }

  // ===== Dança do robot (vitória final) =====
  function robotDance(scene, done) {
    if (!player || !scene) { done?.(); return; }
    const t1 = scene.tweens.add({ targets: player, angle: { from: -14, to: 14 }, duration: 120, yoyo: true, repeat: 24 });
    const t2 = scene.tweens.add({ targets: player, y: player.y - 12, duration: 200, yoyo: true, repeat: 12 });
    scene.time.delayedCall(4400, () => {
      try { t1.stop(); t2.stop(); } catch {}
      player.setAngle(0);
      done?.();
    });
  }

  // ===== Confetis =====
  function startConfetti(durationMs = 5000) {
    const el = document.getElementById("confetti");
    if (!el) return;
    el.classList.remove("hidden");
    el.innerHTML = "";
    const emojis = ["🎉","✨","⭐","🎊","💫","🔒","🛡️","🤖"];
    const vw = Math.max(320, window.innerWidth || 800);
    for (let i = 0; i < 90; i++) {
      const s = document.createElement("span");
      s.textContent = emojis[i % emojis.length];
      s.style.left = (Math.random() * vw) + "px";
      s.style.animationDuration = (3.2 + Math.random() * 2.2) + "s";
      s.style.animationDelay = (Math.random() * 1.0) + "s";
      s.style.opacity = (0.75 + Math.random() * 0.25).toFixed(2);
      el.appendChild(s);
    }
    setTimeout(() => { el.classList.add("hidden"); el.innerHTML = ""; }, durationMs);
  }

  // ===== Vitória Final =====
  function showVictoryScreen(scene) {
    ensureAudio(); SFX.finalWin();
    startConfetti(6000);
    robotDance(scene, () => {
      const pct = quizStats.total ? Math.round((quizStats.correct / quizStats.total) * 100) : 0;
      let medal = "🥉 Bronze — missão concluída!";
      if (pct >= 70) medal = "🥈 Prata — muito bem!";
      if (pct >= 90) medal = "🥇 Ouro — excelente!";
      const master = (!quizStats.everWrong && quizStats.total > 0) ? " ⭐ Herói Perfeito!" : "";
      const nome = playerName ? playerName : "Herói Digital";
      document.getElementById("winPlayerName").textContent = nome;
      document.getElementById("winScore").textContent = score;
      document.getElementById("winPct").textContent = `${quizStats.correct}/${quizStats.total} (${pct}%)`;
      document.getElementById("winMedal").textContent = medal + master;
      document.getElementById("winOverlay").classList.remove("hidden");
    });
  }

  function showQuiz(quiz, done, isRetry) {
    quizOverlay.classList.remove("hidden");
    quizQuestion.textContent = (isRetry ? "🔄 Segunda tentativa! " : "") + quiz.q + " ❓";
    quizAnswers.innerHTML = ""; quizFeedback.textContent = ""; quizFeedback.style.color = "#14532d";
    quizExplanation.textContent = ""; quizExplanation.classList.add("hidden");
    btnCloseQuiz.classList.add("hidden");

    // Embaralhar e limitar a 3 opções: 1 certa + 2 erradas
    const correct = quiz.a.filter(x => x.ok);
    const wrong   = quiz.a.filter(x => !x.ok);
    for (let i = wrong.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [wrong[i], wrong[j]] = [wrong[j], wrong[i]]; }
    const opts = [...correct.slice(0, 1), ...wrong.slice(0, 2)];
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }

    let answered = false;
    opts.forEach(ans => {
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent = ans.t;
      b.onclick = () => {
        if (answered) return;
        answered = true;
        ensureAudio(); quizStats.total += 1;

        // Marcar visualmente todas as opções
        quizAnswers.querySelectorAll(".btn").forEach(btn => {
          btn.disabled = true;
          if (btn.textContent === correct[0].t) {
            btn.style.background = "#86efac"; btn.style.borderColor = "#166534";
          } else if (btn === b && !ans.ok) {
            btn.style.background = "#fca5a5"; btn.style.borderColor = "#991b1b";
          }
        });

        if (ans.ok) {
          quizStats.correct += 1;
          quizFeedback.textContent = isRetry ? "✅ Conseguiste na segunda tentativa! 💪" : "✅ Muito bem!";
          quizFeedback.style.color = "#166534";
          if (quiz.exp) {
            quizExplanation.textContent = "💡 " + quiz.exp;
            quizExplanation.classList.remove("hidden");
          }
          if (sceneRef && player) showFloat(sceneRef, player.x, player.y - 90, pickPraise(), "#22c55e");
          SFX.coin();
          setTimeout(() => { quizOverlay.classList.add("hidden"); done(true); }, quiz.exp ? 1800 : 900);

        } else {
          quizStats.everWrong = true;
          SFX.hit();

          // VanBerto abana a cabeça
          if (sceneRef && player) {
            sceneRef.tweens.add({
              targets: player,
              angle: { from: -10, to: 10 },
              duration: 80, yoyo: true, repeat: 4,
              ease: "Sine.easeInOut",
              onComplete: () => { if (player) player.setAngle(0); }
            });
          }

          if (!isRetry) {
            // Primeira vez que erra — mostra resposta certa e dá 2ª tentativa com nova pergunta
            if (quiz.exp) {
              quizExplanation.textContent = "💡 " + quiz.exp;
              quizExplanation.classList.remove("hidden");
            }
            // Dica temática extra (do QUIZ_TIPS)
            const tip = QUIZ_TIPS[LEVELS[currentLevel]?.quizTheme];
            quizFeedback.textContent = "❌ Quase! A resposta certa era: " + correct[0].t + "\nVais ter uma segunda tentativa com outra pergunta!";
            if (tip) quizFeedback.textContent += `\n💬 Lembra-te: ${tip}`;
            quizFeedback.style.color = "#991b1b";
            btnCloseQuiz.classList.remove("hidden");
            btnCloseQuiz.textContent = "🔄 Segunda tentativa";
            btnCloseQuiz.onclick = () => {
              btnCloseQuiz.classList.add("hidden");
              // Escolher nova pergunta diferente
              const retry = pickQuizForLevel(currentLevel, LEVELS[currentLevel].quizTheme);
              showQuiz(retry, done, true);
            };
          } else {
            // Segunda vez que erra — perde uma vida e fecha o quiz
            if (quiz.exp) {
              quizExplanation.textContent = "💡 " + quiz.exp;
              quizExplanation.classList.remove("hidden");
            }
            quizFeedback.textContent = "❌ Não foi desta! A resposta certa era: " + correct[0].t + "\nPerdeste uma vida. Tenta chegar à porta outra vez!";
            quizFeedback.style.color = "#991b1b";

            // Perde uma vida
            if (sceneRef) {
              lives = Math.max(0, lives - 1);
              updateHearts();
              livesLostThisLevel++;
              hitFlash.classList.add("active");
              setTimeout(() => hitFlash.classList.remove("active"), 200);
            }

            btnCloseQuiz.classList.remove("hidden");
            btnCloseQuiz.textContent = "Continuar";
            btnCloseQuiz.onclick = () => {
              quizOverlay.classList.add("hidden");
              btnCloseQuiz.classList.add("hidden");
              if (lives <= 0) {
                showGameOver();
              } else {
                done(false);
              }
            };
          }
        }
      };
      quizAnswers.appendChild(b);
    });
  }

  // ===== Itens =====
  const ITEM_LABELS = {
    egg_blue:   { label: "🔒 Cadeado +10",          color: "#3b82f6" },
    egg_yellow: { label: "💡 Dica de segurança +10", color: "#d97706" },
    egg_pink:   { label: "👁️ Atenção +10",          color: "#ec4899" },
    egg_gold:   { label: "✨ Escudo Dourado! SUPER", color: "#b45309" },
    flower:     { label: "🛡️ Proteção +10",         color: "#db2777" },
    basket:     { label: "🔑 Chave +10",             color: "#92400e" },
    heart:      { label: "❤️ +1 Vida!",          color: "#e11d48" }
  };

  function onCollectItem(playerObj, itemObj) {
    const kind   = itemObj.getData("kind");
    const shadow = itemObj.getData("shadow");
    if (shadow) shadow.destroy();
    itemObj.destroy();
    score += 10; scoreText.setText(`⭐ Pontos: ${score}`);
    const lbl = ITEM_LABELS[kind] || { label: "+10 ⭐", color: "#facc15" };
    showFloat(sceneRef, playerObj.x, playerObj.y - 68, lbl.label, lbl.color);
    if (Math.random() < 0.35) showFloat(sceneRef, playerObj.x, playerObj.y - 100, pickPraise(), "#22c55e");
    ensureAudio(); SFX.coin();
    const p = sceneRef.add.particles(0, 0, "spark_egg", { x: playerObj.x, y: playerObj.y, speed: { min: 50, max: 170 }, lifespan: 370, quantity: 14, scale: { start: 0.9, end: 0 }, gravityY: 400 });
    sceneRef.time.delayedCall(260, () => p.destroy());
    if (kind.startsWith("egg")) { eggsCollected = Math.min(eggsCollected + 1, eggsTotal); eggCountText.setText(`🛡️ Ícones: ${eggsCollected}/${eggsTotal}`); }
    if (kind === "egg_gold") { givePower(sceneRef); tipText.setText("✨ SUPER MODO: VanBerto's ficou maior e protegido!"); }
    if (kind === "heart") {
      if (lives < MAX_LIVES) {
        lives += 1; updateHearts(); ensureAudio(); SFX.life();
        tipText.setText("❤️ Ganhaste uma vida extra!");
        // Pulsar o heartsGfx ao ganhar vida
        if (heartsGfx && sceneRef) {
          sceneRef.tweens.add({
            targets: heartsGfx,
            scaleX: { from: 1, to: 1.25 }, scaleY: { from: 1, to: 1.25 },
            duration: 140, yoyo: true, repeat: 1, ease: "Back.easeOut"
          });
        }
      } else { showFloat(sceneRef, playerObj.x, playerObj.y - 100, "❤️ MÁXIMO!", "#fb7185"); }
    }
    saveGame();
  }

  function onHitMalware() {
    if (invuln) return;
    ensureAudio(); SFX.hit();

    // Flash vermelho no ecrã
    hitFlash.classList.add("active");
    setTimeout(() => hitFlash.classList.remove("active"), 200);

    if (powered) { clearPower(sceneRef); setInvuln(sceneRef, 800); tipText.setText("🛡️ Super modo usado! Cuidado."); return; }
    lives -= 1; updateHearts();
    livesLostThisLevel++;
    sceneRef.cameras.main.shake(120, 0.006);
    // Animação de coração a "partir" — shake rápido do heartsGfx
    if (heartsGfx && sceneRef) {
      sceneRef.tweens.add({
        targets: heartsGfx,
        x: { from: -4, to: 4 },
        duration: 60, yoyo: true, repeat: 3,
        ease: "Sine.easeInOut",
        onComplete: () => { if (heartsGfx) heartsGfx.x = 0; }
      });
    }
    setInvuln(sceneRef, 1200);
    const L = LEVELS[currentLevel];
    touch.left = touch.right = touch.jump = false;
    player.setVelocity(0, 0); player.setPosition(L.spawn.x, L.spawn.y); snapPlayerToGround();
    if (lives <= 0) {
      showGameOver();
    }
    saveGame();
  }

  function setInvuln(scene, ms) {
    invuln = true;
    const tw = scene.tweens.add({ targets: player, alpha: { from: 1, to: 0.35 }, duration: 80, yoyo: true, repeat: Math.floor(ms / 160) });
    scene.time.delayedCall(ms, () => { invuln = false; player.setAlpha(1); tw.stop(); });
  }

  function givePower(scene) {
    powered = true; ensureAudio(); SFX.power();
    player.setTint(0xffffff);
    scene.tweens.add({ targets: player, scaleX: 1.35, scaleY: 1.35, duration: 140, yoyo: true, repeat: 1 });
    if (poweredTimer) poweredTimer.remove(false);
    const base = currentLevel >= 10 ? 5200 : 7000;
    poweredTimer = scene.time.delayedCall(base, () => { clearPower(scene); tipText.setText("🎯 Apanha ícones de segurança e chega à porta!"); });
  }

  function clearPower(scene) {
    powered = false;
    if (poweredTimer) { poweredTimer.remove(false); poweredTimer = null; }
    if (player) player.clearTint();
  }

  // ===== Touch — botões visíveis + toque no canvas =====
  function createTouchInput(scene) {
    let downAt = 0;
    const TAP_MS = 190;
    // Toque no canvas (comportamento original mantido)
    scene.input.on("pointerdown", (p) => {
      ensureAudio();
      // Ignorar se clicou nos botões HTML sobrepostos
      downAt = scene.time.now;
      touch.left = p.x < scene.scale.width / 2;
      touch.right = !touch.left;
    });
    scene.input.on("pointerup", () => {
      const held = scene.time.now - downAt;
      touch.left = false; touch.right = false;
      if (held <= TAP_MS) touch.jump = true;
    });
    scene.input.on("pointerout", () => { touch.left = false; touch.right = false; touch.jump = false; });

    // Botões HTML visíveis
    const btnL = document.getElementById("btnLeft");
    const btnR = document.getElementById("btnRight");
    const btnJ = document.getElementById("btnJump");
    if (btnL && btnR && btnJ) {
      const press = (btn, action, val) => {
        const start = (e) => { e.preventDefault(); ensureAudio(); touch[action] = val; btn.classList.add("pressed"); };
        const end   = (e) => { e.preventDefault(); touch[action] = false; btn.classList.remove("pressed"); };
        btn.addEventListener("touchstart", start, { passive: false });
        btn.addEventListener("touchend",   end,   { passive: false });
        btn.addEventListener("touchcancel",end,   { passive: false });
        btn.addEventListener("mousedown",  start);
        btn.addEventListener("mouseup",    end);
        btn.addEventListener("mouseleave", end);
      };
      press(btnL, "left",  true);
      press(btnR, "right", true);
      // Saltar: ativa e desativa no próximo frame
      const jumpStart = (e) => { e.preventDefault(); ensureAudio(); touch.jump = true; btnJ.classList.add("pressed"); };
      const jumpEnd   = (e) => { e.preventDefault(); btnJ.classList.remove("pressed"); };
      btnJ.addEventListener("touchstart", jumpStart, { passive: false });
      btnJ.addEventListener("touchend",   jumpEnd,   { passive: false });
      btnJ.addEventListener("touchcancel",jumpEnd,   { passive: false });
      btnJ.addEventListener("mousedown",  jumpStart);
      btnJ.addEventListener("mouseup",    jumpEnd);
      btnJ.addEventListener("mouseleave", jumpEnd);
    }
  }

  // ===== VanBerto animação (igual ao original) =====
  function scheduleBlink(scene) {
    const blinkOnce = () => {
      if (!player) return;
      player.setTexture("vanberto_blink");
      scene.time.delayedCall(120, () => { if (player) applyVanBertoTexture(scene); });
      scene.time.delayedCall(2200 + Math.floor(Math.random() * 2600), blinkOnce);
    };
    scene.time.delayedCall(1800, blinkOnce);
  }

  function applyVanBertoTexture(scene) {
    if (!player || !player.body) return;
    if (awaitingQuiz || !startOverlay.classList.contains("hidden") || !historyOverlay.classList.contains("hidden")) {
      if (player.texture.key !== "vanberto_open") player.setTexture("vanberto_open");
      return;
    }
    const onGround = !!player.body.blocked.down;
    const moving   = Math.abs(player.body.velocity.x) > 5;
    if (onGround && moving) {
      const step = Math.floor(scene.time.now / 110) % 4;
      const frames = ["vanberto_walk1", "vanberto_walk2", "vanberto_walk3", "vanberto_walk4"];
      const tex = frames[step];
      if (player.texture.key !== tex) player.setTexture(tex);
    } else {
      if (player.texture.key !== "vanberto_open") player.setTexture("vanberto_open");
    }
  }

  // ============================================================
  //  TEXTURAS
  // ============================================================
  function makeTextures(scene) {
    makePlatformTexture(scene);
    makeDoorTexture(scene);
    makeVirusTextures(scene);
    makeSparkTexture(scene);
    makePetalTexture(scene);
    makeItemTextures(scene);
    makeVanBertoTexture(scene, "vanberto_open",  false, -1);
    makeVanBertoTexture(scene, "vanberto_blink", true,  -1);
    makeVanBertoTexture(scene, "vanberto_walk1", false,  0);
    makeVanBertoTexture(scene, "vanberto_walk2", false,  1);
    makeVanBertoTexture(scene, "vanberto_walk3", false,  2);
    makeVanBertoTexture(scene, "vanberto_walk4", false,  3);
  }

  // Plataforma com relva, borda branca no topo e sombra
  function makePlatformTexture(scene) {
    if (scene.textures.exists("platform_grass")) return;
    const g = scene.make.graphics({ x:0, y:0, add:false });
    g.fillStyle(0x000000, 0.18); g.fillRoundedRect(3, 22, 100, 6, 3);
    g.fillStyle(0x1e3a8a, 1);   g.fillRoundedRect(0, 6, 100, 18, 6);
    g.fillStyle(0x3b82f6, 1);   g.fillRoundedRect(0, 0, 100, 10, 5);
    g.lineStyle(2, 0xffffff, 0.7); g.strokeRect(0, 0, 100, 2);
    g.fillStyle(0x60a5fa, 0.25);
    for (let i=0;i<5;i++) g.fillRect(6+i*18, 10, 12, 3);
    g.fillStyle(0x93c5fd, 0.4); g.fillRoundedRect(3, 1, 94, 4, 3);
    g.lineStyle(2, 0x1e40af, 1); g.strokeRoundedRect(0, 0, 100, 24, 5);
    [14,36,58,82].forEach(fx => {
      g.fillStyle(0x34d399, 0.9); g.fillCircle(fx, 3, 2.5);
      g.fillStyle(0xffffff, 1);   g.fillCircle(fx, 3, 1);
    });
    g.generateTexture("platform_grass", 100, 28);
    g.destroy();
  }

  function makeDoorTexture(scene) {
    if (scene.textures.exists("door_easter")) return;
    const w=64, h=82;
    const tex = scene.textures.createCanvas("door_easter", w, h);
    const ctx = tex.getContext();
    // monitor body
    ctx.fillStyle="#1e3a8a"; ctx.beginPath(); ctx.roundRect(4,2,56,58,8); ctx.fill();
    ctx.strokeStyle="#60a5fa"; ctx.lineWidth=3; ctx.beginPath(); ctx.roundRect(4,2,56,58,8); ctx.stroke();
    // screen
    ctx.fillStyle="#0f172a"; ctx.beginPath(); ctx.roundRect(10,8,44,44,5); ctx.fill();
    ctx.fillStyle="#0c1a40"; ctx.beginPath(); ctx.roundRect(12,10,40,40,4); ctx.fill();
    // lock icon
    ctx.font="22px Apple Color Emoji,Segoe UI Emoji,sans-serif";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText("🔒",32,30);
    // https label
    ctx.font="bold 7px monospace"; ctx.fillStyle="#34d399";
    ctx.fillText("https://",32,44);
    // stand
    ctx.fillStyle="#1e3a8a"; ctx.beginPath(); ctx.roundRect(24,62,16,8,3); ctx.fill();
    ctx.strokeStyle="#60a5fa"; ctx.lineWidth=1.5; ctx.beginPath(); ctx.roundRect(24,62,16,8,3); ctx.stroke();
    // base
    ctx.fillStyle="#1e40af"; ctx.beginPath(); ctx.roundRect(16,70,32,8,3); ctx.fill();
    ctx.strokeStyle="#60a5fa"; ctx.lineWidth=1.5; ctx.beginPath(); ctx.roundRect(16,70,32,8,3); ctx.stroke();
    // LED
    ctx.beginPath(); ctx.arc(50,56,3,0,Math.PI*2); ctx.fillStyle="#34d399"; ctx.fill();
    tex.refresh();
  }

  function drawMiniEgg(ctx, cx, cy, color) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, 5, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 3); ctx.lineTo(cx + 2, cy - 3); ctx.stroke();
    ctx.restore();
  }

  // 3 Vírus coloridos (originais)
  function makeVirusTextures(scene) {
    // Redondo (vermelho)
    if (!scene.textures.exists("virus_round")) {
      const tex = scene.textures.createCanvas("virus_round", 60, 60);
      const ctx = tex.getContext();
      const cx = 30, cy = 30;
      ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.fillStyle = "rgba(220,38,38,0.18)"; ctx.fill();
      const gr = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, 22);
      gr.addColorStop(0, "#fca5a5"); gr.addColorStop(1, "#ef4444");
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = "#991b1b"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const x1 = cx + Math.cos(a) * 22, y1 = cy + Math.sin(a) * 22;
        const x2 = cx + Math.cos(a) * 30, y2 = cy + Math.sin(a) * 30;
        ctx.strokeStyle = "#ef4444"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.beginPath(); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fillStyle = "#fca5a5"; ctx.fill();
      }
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath(); ctx.arc(cx - 7, cy - 5, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 7, cy - 5, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - 5, cy + 7, 1.5, 0, Math.PI * 2); ctx.fillStyle = "#fca5a5"; ctx.fill();
      ctx.beginPath(); ctx.arc(cx,     cy + 7, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, cy + 7, 1.5, 0, Math.PI * 2); ctx.fill();
      tex.refresh();
    }
    // Estrela (laranja)
    if (!scene.textures.exists("virus_spike")) {
      const tex = scene.textures.createCanvas("virus_spike", 60, 60);
      const ctx = tex.getContext();
      const cx = 30, cy = 30, r1 = 24, r2 = 14;
      ctx.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = (Math.PI * 2 * i) / 20 - Math.PI / 2, r = i % 2 === 0 ? r1 : r2;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fillStyle = "#f97316"; ctx.fill();
      ctx.strokeStyle = "#c2410c"; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(cx - 5, cy - 5, 8, 0, Math.PI * 2); ctx.fillStyle = "#fff7ed"; ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = "#431407";
      ctx.beginPath(); ctx.arc(cx - 6, cy - 3, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 6, cy - 3, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#431407"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy + 7, 4, 0.2, Math.PI - 0.2); ctx.stroke();
      tex.refresh();
    }
    // Bicho (roxo)
    if (!scene.textures.exists("virus_bug")) {
      const tex = scene.textures.createCanvas("virus_bug", 60, 60);
      const ctx = tex.getContext();
      const gr = ctx.createRadialGradient(24, 22, 4, 30, 28, 22);
      gr.addColorStop(0, "#d8b4fe"); gr.addColorStop(1, "#7c3aed");
      ctx.beginPath(); ctx.ellipse(30, 30, 22, 18, 0, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = "#4c1d95"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(30, 30, 22, 18, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#4c1d95"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(24, 13); ctx.lineTo(18, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(36, 13); ctx.lineTo(42, 4); ctx.stroke();
      ctx.beginPath(); ctx.arc(18, 4, 3, 0, Math.PI * 2); ctx.fillStyle = "#7c3aed"; ctx.fill();
      ctx.beginPath(); ctx.arc(42, 4, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#4c1d95"; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) { const y = 22 + i * 10; ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(20, y + 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(52, y); ctx.lineTo(40, y + 2); ctx.stroke(); }
      ctx.fillStyle = "#1e1b4b";
      ctx.beginPath(); ctx.arc(24, 27, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(36, 27, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "white";
      ctx.beginPath(); ctx.arc(22.5, 25.5, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(34.5, 25.5, 1.5, 0, Math.PI * 2); ctx.fill();
      tex.refresh();
    }
  }

  function makeSparkTexture(scene) {
    if (scene.textures.exists("spark_egg")) return;
    const tex = scene.textures.createCanvas("spark_egg", 12, 12);
    const ctx = tex.getContext();
    const gr = ctx.createRadialGradient(6, 6, 1, 6, 6, 6);
    gr.addColorStop(0, "#fef9c3"); gr.addColorStop(0.5, "#fbbf24"); gr.addColorStop(1, "transparent");
    ctx.beginPath(); ctx.arc(6, 6, 6, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
    tex.refresh();
  }

  function makePetalTexture(scene) {
    if (scene.textures.exists("petal")) return;
    const tex = scene.textures.createCanvas("petal", 14, 10);
    const ctx = tex.getContext();
    const cols = ["#f9a8d4", "#fda4af", "#c4b5fd", "#fde68a", "#86efac", "#93c5fd"];
    const c = cols[Math.floor(Math.random() * cols.length)];
    ctx.beginPath(); ctx.ellipse(7, 5, 6, 4, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 1; ctx.stroke();
    tex.refresh();
  }

  function makeItemTextures(scene) {
    makeEggTexture(scene, "item_egg_blue",   "#60a5fa", "#2563eb");
    makeEggTexture(scene, "item_egg_yellow", "#fde68a", "#f59e0b");
    makeEggTexture(scene, "item_egg_pink",   "#fda4af", "#f43f5e");
    makeEggGoldTexture(scene);
    makeFlowerTexture(scene);
    makeBasketTexture(scene);
    makeHeartTexture(scene);
  }

  function makeEggTexture(scene, key, colorLight, colorDark) {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, 48, 58);
    const ctx = tex.getContext();
    // shield shape
    ctx.beginPath();
    ctx.moveTo(24,4); ctx.lineTo(44,12); ctx.lineTo(44,28);
    ctx.quadraticCurveTo(44,46,24,52);
    ctx.quadraticCurveTo(4,46,4,28); ctx.lineTo(4,12); ctx.closePath();
    const gr = ctx.createLinearGradient(4,4,44,52);
    gr.addColorStop(0,colorLight); gr.addColorStop(1,colorDark);
    ctx.fillStyle=gr; ctx.fill();
    ctx.strokeStyle="#1e3a8a"; ctx.lineWidth=2.5; ctx.stroke();
    ctx.font="16px Apple Color Emoji,Segoe UI Emoji,sans-serif";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText("🛡️",24,30);
    // shine
    ctx.save(); ctx.beginPath(); ctx.moveTo(24,4); ctx.lineTo(44,12); ctx.lineTo(44,28);
    ctx.quadraticCurveTo(44,46,24,52); ctx.quadraticCurveTo(4,46,4,28); ctx.lineTo(4,12); ctx.closePath(); ctx.clip();
    ctx.fillStyle="rgba(255,255,255,0.2)"; ctx.fillRect(4,4,20,48); ctx.restore();
    tex.refresh();
  }

  function makeEggGoldTexture(scene) {
    if (scene.textures.exists("item_egg_gold")) return;
    const tex = scene.textures.createCanvas("item_egg_gold", 52, 62);
    const ctx = tex.getContext();
    // gold shield
    ctx.beginPath();
    ctx.moveTo(26,4); ctx.lineTo(48,14); ctx.lineTo(48,30);
    ctx.quadraticCurveTo(48,50,26,56);
    ctx.quadraticCurveTo(4,50,4,30); ctx.lineTo(4,14); ctx.closePath();
    const gr = ctx.createLinearGradient(4,4,48,56);
    gr.addColorStop(0,"#fef9c3"); gr.addColorStop(1,"#f59e0b");
    ctx.fillStyle=gr; ctx.fill();
    ctx.strokeStyle="#92400e"; ctx.lineWidth=2.5; ctx.stroke();
    ctx.font="20px Apple Color Emoji,Segoe UI Emoji,sans-serif";
    ctx.textAlign="center"; ctx.textBaseline="middle";
    ctx.fillText("⭐",26,32);
    ctx.save(); ctx.beginPath(); ctx.moveTo(26,4); ctx.lineTo(48,14); ctx.lineTo(48,30);
    ctx.quadraticCurveTo(48,50,26,56); ctx.quadraticCurveTo(4,50,4,30); ctx.lineTo(4,14); ctx.closePath(); ctx.clip();
    ctx.fillStyle="rgba(255,255,255,0.25)"; ctx.fillRect(4,4,22,52); ctx.restore();
    tex.refresh();
  }

  function makeFlowerTexture(scene) {
    if (scene.textures.exists("item_flower")) return;
    const tex = scene.textures.createCanvas("item_flower", 50, 50);
    const ctx = tex.getContext();
    // key ring
    const gr = ctx.createRadialGradient(20,16,3,20,16,14);
    gr.addColorStop(0,"#fef9c3"); gr.addColorStop(0.4,"#fde047"); gr.addColorStop(1,"#f59e0b");
    ctx.beginPath(); ctx.arc(20,16,14,0,Math.PI*2); ctx.fillStyle=gr; ctx.fill();
    ctx.strokeStyle="#92400e"; ctx.lineWidth=2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(20,16,8,0,Math.PI*2); ctx.fillStyle="#1a1a1a"; ctx.fill();
    ctx.strokeStyle="#f59e0b"; ctx.lineWidth=1.5; ctx.stroke();
    // shaft
    ctx.fillStyle="#fde047"; ctx.fillRect(26,18,20,7); ctx.strokeStyle="#92400e"; ctx.lineWidth=1.5; ctx.strokeRect(26,18,20,7);
    ctx.fillStyle="#fde047"; ctx.fillRect(38,25,5,5); ctx.strokeStyle="#92400e"; ctx.lineWidth=1; ctx.strokeRect(38,25,5,5);
    ctx.fillStyle="#fde047"; ctx.fillRect(32,25,4,4); ctx.strokeRect(32,25,4,4);
    // shine
    ctx.beginPath(); ctx.ellipse(15,11,4,2.5,-0.4,0,Math.PI*2); ctx.fillStyle="rgba(255,255,255,0.5)"; ctx.fill();
    tex.refresh();
  }

  function makeBasketTexture(scene) {
    if (scene.textures.exists("item_basket")) return;
    const tex = scene.textures.createCanvas("item_basket", 50, 56);
    const ctx = tex.getContext();
    // shackle
    ctx.beginPath(); ctx.arc(25,20,13,Math.PI,0);
    ctx.lineWidth=5; ctx.strokeStyle="#34d399"; ctx.stroke();
    ctx.beginPath(); ctx.arc(25,20,8,Math.PI,0);
    ctx.lineWidth=2; ctx.strokeStyle="#0d9488"; ctx.stroke();
    // body
    ctx.fillStyle="#34d399"; ctx.fillRect(8,20,34,24);
    ctx.strokeStyle="#0d9488"; ctx.lineWidth=2; ctx.strokeRect(8,20,34,24);
    // rounded corners
    ctx.fillStyle="#34d399"; ctx.beginPath(); ctx.arc(8,44,4,0,Math.PI/2); ctx.fill();
    ctx.beginPath(); ctx.arc(42,44,4,Math.PI/2,Math.PI); ctx.fill();
    // keyhole
    ctx.beginPath(); ctx.arc(25,30,5,0,Math.PI*2); ctx.fillStyle="#0d9488"; ctx.fill();
    ctx.fillStyle="#0d9488"; ctx.fillRect(23,30,4,8);
    // shine
    ctx.fillStyle="rgba(255,255,255,0.3)"; ctx.fillRect(10,22,12,7);
    tex.refresh();
  }

  function makeHeartTexture(scene) {
    if (scene.textures.exists("item_heart")) return;
    const tex = scene.textures.createCanvas("item_heart", 50, 50);
    const ctx = tex.getContext();
    ctx.beginPath();
    ctx.moveTo(25, 42); ctx.bezierCurveTo(6, 30, 4, 16, 12, 10);
    ctx.bezierCurveTo(17, 6, 22, 8, 25, 13);
    ctx.bezierCurveTo(28, 8, 33, 6, 38, 10);
    ctx.bezierCurveTo(46, 16, 44, 30, 25, 42);
    ctx.closePath();
    const hgr = ctx.createRadialGradient(18, 14, 3, 25, 26, 20);
    hgr.addColorStop(0, "#fecdd3"); hgr.addColorStop(1, "#f43f5e");
    ctx.fillStyle = hgr; ctx.fill(); ctx.strokeStyle = "#9f1239"; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(18, 16, 5, 3, -0.5, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.fill();
    tex.refresh();
  }

  // ===== VanBerto — IDÊNTICO ao original, SEM enfeites =====
  function makeVanBertoTexture(scene, key, blink, step) {
    if (scene.textures.exists(key)) return;
    // Canvas maior em altura para dar espaço à antena no topo
    const w = 96, h = 104;
    const tex = scene.textures.createCanvas(key, w, h);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, w, h);

    // Toda a figura está deslocada 10px para baixo (Y_OFF=10)
    // para a antena ter espaço real no topo sem ser cortada
    const Y = 10; // offset vertical de toda a figura

    // aura suave azul de proteção
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(48, 52 + Y, 40, 0, Math.PI * 2);
    ctx.fillStyle = "#93c5fd"; ctx.fill();
    ctx.globalAlpha = 1;

    const bodyGr = ctx.createLinearGradient(0, 38 + Y, 0, 88 + Y);
    bodyGr.addColorStop(0, "#e5f2ff"); bodyGr.addColorStop(1, "#bfdbfe");
    const headGr = ctx.createLinearGradient(0, 10 + Y, 0, 44 + Y);
    headGr.addColorStop(0, "#e5f2ff"); headGr.addColorStop(1, "#bfdbfe");

    // ── ANTENA: haste ANTES da cabeça ──
    // Haste: nasce do topo da cabeça (y=10+Y=20) e sobe até y=4
    ctx.lineWidth = 3.5; ctx.strokeStyle = "#3b82f6";
    ctx.beginPath(); ctx.moveTo(48, 10 + Y); ctx.lineTo(48, 4); ctx.stroke();

    // Ovinho dourado na ponta — centrado em y=10, raio vertical 6px
    // Topo = 10 - 6 = 4 ✓ (dentro do canvas)
    {
      const gr = ctx.createRadialGradient(46, 7, 1, 48, 10, 7);
      gr.addColorStop(0, "#e0f2fe");
      gr.addColorStop(0.4, "#60a5fa");
      gr.addColorStop(1, "#1d4ed8");
      ctx.save();
      ctx.translate(48, 10);
      ctx.scale(1, 1.35);
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
      // brilho
      ctx.save();
      ctx.translate(48, 10);
      ctx.scale(1, 1.35);
      ctx.beginPath(); ctx.ellipse(-1.5, -2.5, 2.2, 1.4, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.6)"; ctx.fill();
      ctx.restore();
    }

    // ── CABEÇA (cobre a base da haste) ──
    rrFill(ctx, 26, 10 + Y, 44, 34, 18, headGr);

    // visor azul digital — ciano luminoso
    const visorGr = ctx.createLinearGradient(30, 16 + Y, 66, 34 + Y);
    visorGr.addColorStop(0, "#22d3ee"); visorGr.addColorStop(1, "#38bdf8");
    rrFill(ctx, 32, 18 + Y, 32, 18, 10, visorGr);

    if (blink) {
      ctx.globalAlpha = 0.85;
      rrFill(ctx, 32, 18 + Y, 32, 18, 10, "#e5f2ff");
      ctx.globalAlpha = 1;
    }

    // olhos
    ctx.fillStyle = "#0f172a";
    if (!blink) {
      fillCircle(ctx, 41, 27 + Y, 3);
      fillCircle(ctx, 55, 27 + Y, 3);
    } else {
      ctx.lineWidth = 3; ctx.strokeStyle = "#0f172a";
      strokeLine(ctx, 38, 27 + Y, 44, 27 + Y);
      strokeLine(ctx, 52, 27 + Y, 58, 27 + Y);
    }

    // corpo
    rrFill(ctx, 22, 40 + Y, 52, 40, 20, bodyGr);
    fillCircle2(ctx, 48, 62 + Y, 8, "#60a5fa");

    // braços — com balanço nas frames de andar
    const armSwing = (step === 2) ? -6 : (step === 3) ? 6 : 0; // graus de rotação dos braços
    // braço esquerdo
    ctx.save();
    ctx.translate(18, 60 + Y);
    ctx.rotate((armSwing * Math.PI) / 180);
    rrFill(ctx, -4, -12, 8, 24, 6, "#e5e7eb");
    ctx.restore();
    // braço direito
    ctx.save();
    ctx.translate(78, 60 + Y);
    ctx.rotate((-armSwing * Math.PI) / 180);
    rrFill(ctx, -4, -12, 8, 24, 6, "#e5e7eb");
    ctx.restore();

    // pernas — 4 poses para animação mais fluida
    const baseY = 74 + Y, stepAmt = 4;
    let leftY = baseY, rightY = baseY;
    if (step === 0) { leftY = baseY - stepAmt; rightY = baseY + stepAmt; }
    else if (step === 1) { leftY = baseY; rightY = baseY; }
    else if (step === 2) { leftY = baseY + stepAmt; rightY = baseY - stepAmt; }
    else if (step === 3) { leftY = baseY; rightY = baseY; }
    rrFill(ctx, 30, leftY, 14, 10, 4, "#1f2937");
    rrFill(ctx, 52, rightY, 14, 10, 4, "#1f2937");

    // contornos cabeça e corpo
    ctx.lineWidth = 3; ctx.strokeStyle = "#0f172a";
    rrPath(ctx, 26, 10 + Y, 44, 34, 18); ctx.stroke();
    rrPath(ctx, 22, 40 + Y, 52, 40, 20); ctx.stroke();

    tex.refresh();
  }

  // ===== Fundo rico =====
  let starData = [];

  function initBackground(scene) {
    bgGraphics     = scene.add.graphics().setDepth(-60);
    starsGraphics  = scene.add.graphics().setDepth(-55);
    hillsGraphics  = scene.add.graphics().setDepth(-50);
    groundGraphics = scene.add.graphics().setDepth(-10);
    decorGraphics  = scene.add.graphics().setDepth(-8);
    clouds = [];
    for (let i = 0; i < 20; i++) clouds.push(scene.add.graphics().setDepth(-40));
    applyBackground(scene, 0, 2600);
  }

  function applyBackground(scene, themeIdx, worldW) {
    const T = THEMES[themeIdx] || THEMES[0];

    // Céu gradiente
    bgGraphics.clear();
    bgGraphics.fillGradientStyle(T.skyTop, T.skyTop, T.skyBot, T.skyBot, 1);
    bgGraphics.fillRect(0, 0, worldW, 540);

    // Estrelas a piscar — geradas uma vez por nível, animadas no update
    starsGraphics.clear();
    starData = [];
    const starCount = 40 + Math.floor(worldW / 80);
    for (let i = 0; i < starCount; i++) {
      starData.push({
        x: Math.random() * worldW,
        y: 12 + Math.random() * 280,
        r: 0.8 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.2
      });
    }

    // Nuvens fofas
    const sp = Math.max(130, Math.floor(worldW / (clouds.length + 1)));
    clouds.forEach((g, i) => {
      g.clear();
      const x = 100 + i * sp, y = 55 + (i % 5) * 24, r = 18 + (i % 3) * 5;
      g.fillStyle(0xffffff, 0.18);
      g.fillCircle(x + 2, y + 4, r); g.fillCircle(x + 26, y + 8, r - 4); g.fillCircle(x - 20, y + 8, r - 3);
      g.fillStyle(0xffffff, 0.72);
      g.fillCircle(x, y, r); g.fillCircle(x + 24, y + 6, r - 4); g.fillCircle(x - 22, y + 7, r - 3); g.fillCircle(x + 12, y - 6, r - 7);
    });

    // Colinas (2 camadas)
    hillsGraphics.clear();
    hillsGraphics.fillStyle(T.hillColor, 0.28);
    for (let i = 0; i < Math.ceil(worldW / 320) + 1; i++) hillsGraphics.fillEllipse(i * 320 + 160, 420, 400, 200);
    hillsGraphics.fillStyle(T.grassTop, 0.22);
    for (let i = 0; i < Math.ceil(worldW / 240) + 1; i++) hillsGraphics.fillEllipse(i * 240 + 80 + (i % 2) * 60, 450, 320, 160);

    // Chão com relva
    groundGraphics.clear();
    groundGraphics.fillStyle(T.grassTop, 1);
    groundGraphics.fillRect(0, 510, worldW, 30);
    groundGraphics.fillStyle(0xbbf7d0, 0.45);
    groundGraphics.fillRect(0, 510, worldW, 8);
    groundGraphics.fillStyle(0x000000, 0.12);
    groundGraphics.fillRect(0, 534, worldW, 6);

    // Flores e tufos de relva decorativos
    decorGraphics.clear();
    const dc=[0x3b82f6,0x34d399,0xfbbf24,0xa78bfa,0x60a5fa,0x93c5fd];
    for (let i=0;i<Math.floor(worldW/55);i++) {
      const fx=18+i*55+(i%3)*8, fy=514+(i%2)*3, c=dc[i%dc.length];
      decorGraphics.fillStyle(c,0.75); decorGraphics.fillCircle(fx,fy,4);
      decorGraphics.fillStyle(0xffffff,0.7); decorGraphics.fillCircle(fx,fy,1.5);
    }
    decorGraphics.lineStyle(1.5,0x3b82f6,0.2);
    for (let i=0;i<Math.floor(worldW/80);i++) {
      const gx=12+i*80+(i%4)*10;
      decorGraphics.strokeRect(gx,511,10,4);
    }
  }

  // ===== Canvas helpers =====
  function rrPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function rrFill(ctx, x, y, w, h, r, fill) { rrPath(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
  function fillCircle(ctx, x, y, r)           { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  function fillCircle2(ctx, x, y, r, color)   { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
  function strokeLine(ctx, x1, y1, x2, y2)    { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  // ===== Botões UI =====
  btnMute.onclick = () => {
    muted = !muted;
    btnMute.textContent = muted ? "🔇 Som: OFF" : "🔊 Som: ON";
    if (!muted) { ensureAudio(); SFX.coin(); }
    saveGame();
  };
  btnHow.onclick      = () => howOverlay.classList.remove("hidden");
  btnCloseHow.onclick = () => howOverlay.classList.add("hidden");

  btnStart.onclick = () => {
    ensureAudio(); SFX.coin();
    playerName = (playerNameInput?.value || "").trim();
    currentLevel = 0; score = 0; lives = 3; livesLostThisLevel = 0;
    quizStats.total = 0; quizStats.correct = 0; quizStats.everWrong = false;
    try { localStorage.removeItem(SAVE_KEY); } catch {}
    startOverlay.classList.add("hidden");
    const tc = document.getElementById("touchControls");
    if (tc) tc.style.display = "";  // deixa o CSS decidir (só mostra em touch)
    if (sceneRef) { loadLevel(sceneRef, 0); showHistory(0, () => {}); saveGame(); }
  };

  if (btnRestartGame) {
    btnRestartGame.onclick = () => {
      if (!sceneRef) return;
      pausedByTeacher = false;
      btnPause.textContent = "⏸ Pausa";
      showPauseScreen(false);
      quizOverlay.classList.add("hidden");
      btnCloseQuiz.classList.add("hidden");
      historyOverlay.classList.add("hidden");
      awaitingQuiz = false;
      touch.left = touch.right = touch.jump = false;
      score = 0; lives = 3; livesLostThisLevel = 0;
      resetQuizStats();
      Object.keys(usedQuizByLevel).forEach(k => usedQuizByLevel[k].clear());
      scoreText.setText(`⭐ Pontos: ${score}`);
      updateHearts();
      sceneRef.physics.resume();
      loadLevel(sceneRef, 0);
      saveGame();
    };
  }

  // ===== Game Over buttons =====
  const btnRetry = document.getElementById("btnRetry");
  const btnExit  = document.getElementById("btnExit");
  if (btnRetry) {
    btnRetry.onclick = () => {
      gameOverOverlay.classList.add("hidden");
      lives = 3; score = 0; resetQuizStats(); livesLostThisLevel = 0;
      Object.keys(usedQuizByLevel).forEach(k => usedQuizByLevel[k].clear());
      scoreText.setText(`⭐ Pontos: ${score}`); updateHearts();
      awaitingQuiz = false;
      sceneRef.physics.resume();
      loadLevel(sceneRef, 0);
      saveGame();
    };
  }
  if (btnExit) {
    btnExit.onclick = () => {
      gameOverOverlay.classList.add("hidden");
      try { sceneRef.physics.pause(); } catch {}
      lives = 3; score = 0; resetQuizStats(); livesLostThisLevel = 0;
      startOverlay.classList.remove("hidden");
    };
  }

  // ===== Win restart =====
  const btnWinRestart = document.getElementById("btnWinRestart");
  if (btnWinRestart) {
    btnWinRestart.onclick = () => {
      winOverlay.classList.add("hidden");
      lives = 3; score = 0; resetQuizStats(); livesLostThisLevel = 0;
      Object.keys(usedQuizByLevel).forEach(k => usedQuizByLevel[k].clear());
      scoreText.setText(`⭐ Pontos: ${score}`); updateHearts();
      awaitingQuiz = false;
      sceneRef.physics.resume();
      loadLevel(sceneRef, 0);
      saveGame();
    };
  }

  if (btnPresent) {
    btnPresent.onclick = () => {
      presentationMode = !presentationMode;
      document.body.classList.toggle("presentation-mode", presentationMode);
      btnPresent.textContent = presentationMode ? "📽️ Normal" : "📽️ Apresentação";
    };
  }
});

window.addEventListener("resize", () => {
  try { if (window.__internetSegura_game?.scale) window.__internetSegura_game.scale.refresh(); } catch {}
});