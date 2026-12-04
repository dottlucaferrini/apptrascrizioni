# Registro delle decisioni

Ogni voce riporta: cosa si è deciso, perché, cosa costa se è sbagliata.

Contesto generale: è un'**applicazione di prova** che trascrive un file audio
caricato dall'utente. Diverse decisioni sono **deroghe** alle istruzioni di
progetto (CLAUDE.md) accettate solo per la prova: vanno riviste prima di un uso
reale.

---

## 2026-12-04 — Funzionalità della prova

- **Decisione:** l'utente carica un file audio esistente (mp3, m4a, wav, webm,
  ogg), ottiene il testo, può copiarlo o scaricarlo in .txt. Lingua riconosciuta
  automaticamente; nessuna distinzione tra parlanti, nessun tempo nel testo;
  nessuna registrazione dal browser.
- **Perché:** è il minimo utile per provare la trascrizione.
- **Costo se sbagliata:** basso; registrazione, parlanti, tempi ed export Word/PDF
  si possono aggiungere dopo.

## 2026-12-04 — D1: nessun database e niente Supabase

- **Decisione:** l'app non usa database né Supabase. Non conserva audio né
  trascrizioni: tutto resta solo nella pagina aperta dall'utente.
- **Perché:** scelta dell'utente per la prova; meno servizi da gestire e meno
  rischi per la privacy.
- **Deroga a CLAUDE.md:** "Supabase (PostgreSQL)", "Supabase Auth", archivio e
  cancellazione dei dati personali (non ci sono dati conservati).
- **Costo se sbagliata:** medio; aggiungere un archivio dopo richiede un database,
  le regole RLS e la cancellazione dei dati da parte dell'utente.

## 2026-12-04 — D2: file audio al massimo di 4 MB, inviati direttamente all'app

- **Decisione:** il file passa direttamente dal browser alla funzione su Vercel,
  senza spazio di appoggio. Limite fissato a 4 MB (circa 4 minuti di mp3 a
  128 kbps).
- **Perché:** Vercel accetta corpi di richiesta fino a 4,5 MB; teniamo un margine
  per l'involucro dell'invio. Nessun servizio di archiviazione in più.
- **Vincoli tecnici:** l'invio va a una route API (`app/api/.../route.ts`) come
  file binario (FormData), non come testo base64 (+33%) né tramite Server Action
  (limite predefinito 1 MB). Il server ricontrolla la dimensione, non solo il
  browser.
- **Costo se sbagliata:** medio; per file più lunghi servirà uno spazio
  temporaneo (es. Vercel Blob a Francoforte, `fra1`) o la suddivisione dell'audio.

## 2026-12-04 — D3: nessun limite per utente, solo tetto di spesa sulla chiave API

- **Decisione:** il controllo dei costi è affidato al limite di credito della
  chiave OpenRouter, da impostare nel pannello di OpenRouter (chiave dedicata
  all'app, limite basso).
- **Perché:** contare le richieste per utente richiede di salvare dati, escluso
  da D1; senza login (D5) non esiste comunque un "utente".
- **Deroga a CLAUDE.md:** "Limita il numero di richieste ai modelli IA per utente".
- **Costo se sbagliata:** chi accede può esaurire il budget mensile e bloccare
  l'app fino al mese successivo (il tetto evita costi oltre il limite).

## 2026-12-04 — D4: registro tramite log di Vercel e pannello consumi di OpenRouter

- **Decisione:** nessun pannello amministratore nell'app. Ogni chiamata scrive
  una riga JSON nei log di Vercel (data e ora, modello, formato, dimensione,
  durata, secondi di audio, costo, esito o codice d'errore), mai il nome del
  file né il testo; i consumi complessivi e il fornitore che ha servito ogni
  chiamata si leggono nella pagina Activity del pannello di OpenRouter.
- **Perché:** un pannello nell'app richiede di salvare dati, escluso da D1.
- **Deroga a CLAUDE.md:** "Pannello di controllo" riservato agli amministratori.
- **Costo se sbagliata:** i log di Vercel si conservano per poco tempo (dipende dal
  piano) e non c'è il dettaglio per utente.

## 2026-12-04 — D5: nessuna autenticazione nella prova

- **Decisione:** nessun login. L'accesso è limitato da D6.
- **Perché:** scelta dell'utente per la prova.
- **Deroga a CLAUDE.md:** "accessibile solo dopo l'autenticazione" e "limita
  l'accesso al dominio aziendale". Per un uso reale la scelta indicata è Auth.js
  (accesso con Google Workspace/Microsoft 365 senza database).
- **Costo se sbagliata:** senza D6 chiunque avesse il link potrebbe usare l'app a
  spese del progetto.

## 2026-12-04 — D6: pubblicazione su Vercel con Deployment Protection

- **Decisione:** l'app si pubblica su Vercel con la protezione di Vercel attiva:
  la apre solo chi è entrato nel proprio account Vercel del team.
- **Perché:** compensa l'assenza di login (D5) senza scrivere codice.
- **Regola:** la protezione standard non copre i domini personalizzati di
  produzione. Si usano quindi solo gli indirizzi `*.vercel.app`, finché non si
  attiva la protezione estesa (a pagamento) o un login vero.
- **Costo se sbagliata:** se la protezione non copre l'indirizzo usato, l'app
  è aperta a tutti (vedi rischio in D5).

## 2026-12-04 — Gateway: OpenRouter al posto di nexos.ai

- **Decisione:** le chiamate al modello passano da OpenRouter
  (`https://openrouter.ai/api/v1/audio/transcriptions`), chiave in
  `OPENROUTER_API_KEY`.
- **Perché:** scelta dell'utente.
- **Deroga a CLAUDE.md:** "Chiamate ai modelli IA tramite il gateway nexos.ai".
- **Nota privacy:** OpenRouter è un servizio statunitense: l'audio transita
  comunque dai suoi sistemi, anche se l'elaborazione è affidata a Mistral (D9).
- **Costo se sbagliata:** basso; indirizzo e modello stanno in
  `src/config/transcription.ts`.

## 2026-12-04 — D8: modello Mistral Voxtral Mini Transcribe

- **Decisione:** modello `mistralai/voxtral-mini-transcribe`.
- **Perché:** fornitore europeo, buono sulle lingue europee. Costo verificato il
  2026-12-04 sul listino OpenRouter e con una chiamata reale: 0,00005 $/secondo
  (0,003 $/minuto), cioè circa 12 $ ogni 1.000 trascrizioni da 4 minuti.
  Alternative scartate: GPT-4o Mini Transcribe (~12 $/1.000, stesso costo ma
  elaborazione negli USA), Grok STT
  (~7 $/1.000, USA), Whisper (~24 $/1.000).
- **Costo se sbagliata:** basso; il modello si cambia con `TRANSCRIPTION_MODEL`.

## 2026-12-04 — D9: elaborazione in UE tramite il solo fornitore Mistral

- **Decisione:** indirizzo standard di OpenRouter, chiedendo di usare solo
  Mistral (`provider.only = ["mistral"]`, senza ripieghi su altri fornitori).
- **Perché:** l'indirizzo garantito UE (`eu.openrouter.ai`) richiede il piano
  Business di OpenRouter, a pagamento.
- **Verificato (2026-12-04):** la documentazione ufficiale dell'endpoint di
  trascrizione accetta `provider.only` e `allow_fallbacks`. La risposta non
  indica quale fornitore ha servito la richiesta: per controllarlo si usa la
  pagina Activity del pannello OpenRouter. Il catalogo elenca per questo modello
  solo endpoint Mistral (tra cui `mistral/eu`, disponibile solo con l'indirizzo
  UE del piano Business).
- **Costo se sbagliata:** l'audio potrebbe essere elaborato fuori dall'UE.

## 2026-12-04 — D10: prova reale dalla sessione di sviluppo

- **Decisione (aggiornata):** la chiamata vera a OpenRouter è stata provata
  dalla sessione di sviluppo, con la chiave dell'utente inserita tramite il
  modulo sicuro dell'ambiente (mai nel codice né in chat). Su Vercel la chiave
  è nella variabile `OPENROUTER_API_KEY` (tipo Sensitive, produzione).
- **Esito (2026-12-04):** frase italiana di 5 s trascritta correttamente in mp3,
  wav, m4a, webm e ogg; costo 0,00025 $ a chiamata; tempo circa 1 s. Senza
  credito OpenRouter risponde 402 e l'app mostra il messaggio sul limite di
  spesa: per l'audio OpenRouter richiede almeno 0,50 $ di credito.
- **Costo se sbagliata:** basso; il formato della richiesta è confermato.

## 2026-12-04 — D11: la trascrizione parte con il pulsante "Trascrivi"

- **Decisione:** dopo la scelta del file l'utente vede nome, dimensione e un
  lettore per ascoltarlo; la trascrizione parte solo premendo "Trascrivi".
- **Perché:** evita di pagare trascrizioni di file scelti per errore.
- **Costo se sbagliata:** un tocco in più per l'utente.

## 2026-12-04 — D12: testo in sola lettura

- **Decisione:** il testo trascritto non è modificabile nell'app; si copia o si
  scarica in .txt.
- **Perché:** scelta dell'utente; interfaccia più semplice.
- **Costo se sbagliata:** le correzioni vanno fatte in un altro programma.

## 2026-12-04 — D13: avviso prima di perdere il lavoro

- **Decisione:** il browser chiede conferma prima di chiudere o ricaricare la
  pagina mentre la trascrizione è in corso o se il testo non è ancora stato
  copiato o scaricato; "Nuova trascrizione" chiede conferma nello stesso caso.
- **Perché:** l'app non conserva nulla (D1): perdere il testo significa
  ripagare la trascrizione.
- **Limite noto:** Safari su iPhone ignora l'avviso di uscita del browser; lì
  resta solo il messaggio a schermo "Il testo non viene salvato".
- **Costo se sbagliata:** un avviso in più.

## 2026-12-04 — Stile grafico da fiscolab.studio

- **Decisione:** colori, carattere (Titillium Web), angoli e logo ripresi dal
  sito fiscolab.studio; solo tema chiaro, come il sito. Il carattere è incluso
  nell'app (pacchetto `@fontsource/titillium-web`), quindi i visitatori non
  fanno richieste a Google.
- **Costo se sbagliata:** basso; i colori sono variabili in `globals.css`.

## 2026-12-04 — Struttura tecnica

- **Decisione:** Next.js 16 (App Router, TypeScript), CSS semplice senza librerie
  di stile, nessun font scaricato da Google (vedi stile grafico), configurazione
  di Next.js lasciata ai valori predefiniti (niente opzioni sperimentali).
- **Perché:** meno dipendenze e nessuna richiesta a servizi esterni per i font.
- **Costo se sbagliata:** basso.

## 2026-12-04 — D7: repository GitHub pubblico

- **Decisione:** il codice è su GitHub in un repository **pubblico**
  (`dottlucaferrini/apptrascrizioni`).
- **Perché:** scelta dell'utente.
- **Rischio:** chiunque può leggere il codice, le istruzioni di progetto e questo
  registro, comprese le protezioni mancanti (D3, D5). Nessuna chiave o password
  è nel repository: i file `.env` sono esclusi dal `.gitignore`.
- **Costo se sbagliata:** basso da correggere (si rende privato in qualsiasi
  momento), ma ciò che è stato pubblico può essere già stato copiato.

## 2026-12-04 — D14: nessuna informativa privacy nell'app

- **Decisione:** l'app non mostra un'informativa privacy (deroga alla regola
  GDPR di CLAUDE.md).
- **Perché:** scelta dell'utente: l'app è una prova per uso privato, protetta dal
  login di Vercel (D6), e non è aperta a terzi.
- **Cosa resta vero:** i file audio passano da Vercel (Francoforte) a OpenRouter
  (USA) e a Mistral (UE); l'app non salva né l'audio né il testo; i log di Vercel
  contengono solo dati tecnici (formato, dimensione, durata, costo, esito).
- **Costo se sbagliata:** se l'app viene usata da altre persone o con audio di
  clienti, serve un'informativa prima di aprirla: circa mezza giornata di lavoro.

## 2026-12-04 — D15: nessun limite sulla durata dell'audio

- **Decisione:** il limite resta sulla sola dimensione (4 MB). Non si legge la
  durata del file.
- **Perché:** scelta dell'utente: l'app è per uso privato dietro il login di
  Vercel, e poter trascrivere registrazioni lunghe è utile. La perdita massima è
  limitata dal tetto di credito sulla chiave OpenRouter (D3), che l'utente tiene
  basso (es. 5 $).
- **Rischio:** il servizio fa pagare i secondi di audio. Un file molto compresso
  (ogg/webm a bassa qualità) può contenere 70–90 minuti in 4 MB e costare circa
  0,25 $ invece di circa 0,012 $. I testi dell'app ora dicono "circa 4 minuti
  in mp3".
- **Costo se sbagliata:** basso; un limite sulla durata si aggiunge in seguito
  leggendo la durata del file sul server.

## 2026-12-04 — Correzioni dalla revisione di sicurezza

- **Decisione:**
  - nei log degli errori del servizio solo codice e messaggio d'errore, mai la
    risposta grezza (poteva contenere un pezzo dell'audio);
  - la chiave e l'audio si mandano solo a `openrouter.ai` o `eu.openrouter.ai`
    in https, senza seguire reindirizzamenti, qualunque sia il valore di
    `TRANSCRIPTION_API_URL`;
  - intestazioni di protezione su tutte le pagine (l'app non può essere inserita
    in un altro sito, niente "Next.js" dichiarato); la policy non limita gli
    script perché Next.js usa script inline;
  - le trascrizioni partite da altri siti vengono rifiutate (intestazione
    `Sec-Fetch-Site` del browser);
  - se l'utente chiude la pagina durante la trascrizione, la chiamata al servizio
    viene interrotta e il log registra `request_cancelled`.
- **Perché:** rilievi del revisore di sicurezza prima della pubblicazione.
- **Limite noto:** non è verificato se OpenRouter addebita comunque una chiamata
  interrotta quando l'audio è già stato inviato.
- **Costo se sbagliata:** basso; sono controlli piccoli e coperti da test.
