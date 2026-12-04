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

## 2026-12-04 — D3: nessun limite per utente, solo tetto di spesa su nexos.ai

- **Decisione:** il controllo dei costi è affidato a un tetto di spesa mensile
  sulla chiave nexos.ai, da impostare nel pannello di nexos.ai.
- **Perché:** contare le richieste per utente richiede di salvare dati, escluso
  da D1; senza login (D5) non esiste comunque un "utente".
- **Deroga a CLAUDE.md:** "Limita il numero di richieste ai modelli IA per utente".
- **Costo se sbagliata:** chi accede può esaurire il budget mensile e bloccare
  l'app fino al mese successivo (il tetto evita costi oltre il limite).

## 2026-12-04 — D4: registro tramite log di Vercel e pannello consumi di nexos.ai

- **Decisione:** nessun pannello amministratore nell'app. Ogni chiamata scrive
  una riga nei log di Vercel (data e ora, operazione, modello, durata, esito);
  i consumi complessivi si leggono nel pannello di nexos.ai.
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

## 2026-12-04 — Servizio di trascrizione: Whisper tramite nexos.ai (da verificare)

- **Decisione:** trascrizione con il modello Whisper attraverso il gateway
  nexos.ai, con il nome del modello in un unico punto di configurazione.
- **Perché:** nexos.ai è il gateway previsto dal progetto; Whisper è citato nella
  sua documentazione audio.
- **Da verificare prima dell'uso:** prezzo per minuto su nexos.ai e regione in cui
  l'audio viene elaborato. Riferimento: Whisper ~0,006 $/minuto, cioè circa 60 $
  per 1.000 trascrizioni da 10 minuti (con file da 4 MB, circa 25 $ per 1.000).
- **Alternativa:** Mistral Voxtral (azienda francese, ~0,003–0,004 $/minuto) se
  nexos.ai non garantisce l'elaborazione in UE.
- **Costo se sbagliata:** basso; il modello si cambia dalla configurazione.

## 2026-12-04 — Struttura tecnica

- **Decisione:** Next.js 16 (App Router, TypeScript), CSS semplice senza librerie
  di stile, caratteri di sistema (nessun font scaricato da Google), configurazione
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
