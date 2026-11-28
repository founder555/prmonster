# 11 · Voice capture, voice preservation & live interview agents (L13–L15)
*Research date: 19 Nov 2026. Status: complete (L13–L15). Prices/licences verified by fetching official pages unless marked (unverified).*

## Why this file matters
The whole wedge ("real expert words") lives or dies here: a 60-second voice note must become an accurate transcript (including Greek / Cypriot Greek for the home market), a pitch that only re-arranges what the expert actually said, and an approval loop the expert trusts. PRBot generates from a profile; we generate from evidence.

---
## L13 · Speech capture & ASR

### Tool table (verified 19 Nov 2026 unless marked)
| Tool | Licence | Free tier / price | Status / notes | URL |
|---|---|---|---|---|
| faster-whisper 1.2.1 | MIT | free self-host | Last release 31 Oct 2025 (a year old, still the default Whisper runtime); up to 4x faster than openai/whisper; int8 CPU; Silero VAD built in; word timestamps | https://pypi.org/project/faster-whisper/ |
| WhisperX | BSD-2-Clause | free | 25.5K stars; active; 2026 "context-aware interleaved batching" (arXiv 2608.31170) improves punctuation/proper nouns; wav2vec2 word alignment; diarization via pyannote community-1 | https://github.com/m-bain/whisperX |
| whisper.cpp | MIT | free | 55.3K stars; CPU/Metal/CUDA/Vulkan/NPU, WASM in-browser, whisper-server (OpenAI-like API), Silero VAD v6.2, tinydiarize (EN only, experimental) | https://github.com/ggml-org/whisper.cpp |
| NVIDIA Parakeet-TDT-0.6B-v3 | CC-BY-4.0 (commercial OK) | free | 25 EU langs incl. Greek; auto language-ID; word timestamps; up to 24 min (3 h local attn). Greek FLEURS WER **20.70%** (NVIDIA) vs 31.66% in an independent run (Yap, Oct 2026) — weak for Greek, excellent for EN (6.34% Open ASR avg) | https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3 |
| NVIDIA Canary-1B-v2 | CC-BY-4.0 *(per paper/collection; card not opened)* | free | 25 EU langs + translation; worst on Cypriot phone calls (50.4% WER, aseto) | arXiv 2509.14128 |
| Moonshine Voice | MIT (code + streaming models, all langs); legacy non-EN non-streaming = non-commercial | free, on-device | 11.5K stars; STT in EN, ES, DE, ZH, JA, KO, VI, TL, UK, AR — **no Greek**; TTS 16 langs; Python/WASM/iOS/Android | https://github.com/moonshine-ai/moonshine |
| Kyutai STT (stt-1b-en_fr, stt-2.6b-en) | CC-BY-4.0 weights | free | Streaming, 0.5 s / 2.5 s delay, semantic VAD; EN + FR only | https://huggingface.co/kyutai/stt-2.6b-en |
| Voxtral Mini 3B 2507 | Apache-2.0 | free self-host | 8 langs (no Greek listed); audio Q&A + summarise + function calling from voice | https://huggingface.co/mistralai/Voxtral-Mini-3B-2507 |
| Voxtral Realtime (Mini-4B-Realtime-2602) | Apache-2.0 | free self-host | Streaming, sub-200 ms, 13 langs | https://docs.mistral.ai/studio/audio/speech_to_text |
| **Voxtral Transcribe 3** (Mini / Small / Realtime) | **closed weights** (API only) | $0.0035 / $0.004 / $0.008 per min; cached 10x cheaper | Launched 20 Oct 2026, public preview; 50 langs incl. all 24 EU official (→ Greek); diarization; **context biasing** (free-form key terms); segment timestamps only (no word-level); EU endpoints. Voxtral 2 models deprecated 31 Oct 2026, retire 30 Apr 2027 | https://docs.mistral.ai/inference/pricing ; https://mistral.ai/news/voxtral-3 |
| Groq Whisper | API | whisper-large-v3 **$0.111/h**, large-v3-turbo **$0.04/h**; min billed 10 s; 25 MB free / 100 MB dev; `prompt` 224 tokens for spelling | Free-tier daily caps (2K RPD / 28.8K audio-s/day) from round-2 notes — *not re-verified* | https://console.groq.com/docs/speech-to-text |
| Cloudflare Workers AI | API | whisper / whisper-large-v3-turbo **$0.0005/min**; deepgram nova-3 $0.0052/min; **pipecat smart-turn-v2 $0.00034/min**; 10K Neurons/day free (~200+ min of turbo at 46.6 neurons/min) | Page updated 18 Nov 2026 | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| pyannote speaker-diarization-community-1 | CC-BY-4.0 (gated: accept terms + HF token) | free | Exclusive diarization (easy merge with ASR words), offline use; DER e.g. AMI-IHM 17.0 vs 3.1's 18.8; paid precision-2 better | https://huggingface.co/pyannote/speaker-diarization-community-1 |

### Greek & Cypriot Greek accuracy (the home-market test)
| Benchmark | Result | Source |
|---|---|---|
| FLEURS Greek, Whisper large-v3 | 11.02% (Greek Podcast Corpus paper); 12.32% (Speechmatics page); turbo 11.96% (Yap) / 13.94% (Whisper Notes) | ISCA 2024; speechmatics.com/speech-to-text/greek; yapapp.cc; whispernotes.app |
| FLEURS Greek, others | Speechmatics Enhanced 6.58% (vendor-reported); Parakeet v3 20.7–31.7%; Qwen3-ASR 1.7B 30.2% | as above |
| **Cypriot Greek phone calls** (1,027 real samples, 18 May 2026) | aseto.ai in-house 23.9% · Google Chirp 3 29.1% · ElevenLabs Scribe v2 36.5% · faster-whisper large-v3 39.3% · Azure 47.8% · Canary-1b-v2 50.4% | https://aseto.ai/wp-content/uploads/2026/06/aseto-cypriot-greek-stt-report-1.pdf (vendor report) |
| Cypriot Greek, academic | Whisper large-v3 zero-shot ~58% → fine-tuned 33.9% → curriculum multitask **24.9%** | Interspeech 2026 (klimi26); LREC 2026 DialRes |

**Read-out:** standard Greek is "usable with cleanup" (~11–12% WER Whisper large-v3). Cypriot Greek is not solved: open models are ~39% WER on phone audio, and **failures concentrate on named entities** (villages, companies) — exactly the words a pitch must get right. Voice notes are better than phone calls (wideband, one speaker, no codec), but plan for it.

### Implications for the build
1. **Default pipeline (free/OSS):** browser/WhatsApp/Telegram voice note → Opus/OGG → Cloudflare Workers AI `whisper-large-v3-turbo` ($0.0005/min; a 60-s note costs $0.0005, 1,000 notes/mo ≈ $0.50) with a self-host fallback of faster-whisper/WhisperX on a CPU box (int8). Groq turbo ($0.04/h) as a second cheap API.
2. **Greek path:** Whisper large-v3 (not turbo, not Parakeet) for Greek; or Voxtral Mini Transcribe 3 ($0.0035/min, EU-hosted, GDPR-friendly) with **context biasing** fed from the expert's fact store (their name, company, products, village, credentials). Run an in-house 50-note Greek/Cypriot eval before choosing — numbers above are mostly vendor-reported.
3. **Prompt/bias every transcription** with the expert's proper nouns (Groq/OpenAI `prompt` ≤224 tokens; Voxtral `context_bias`). This alone attacks the named-entity failure mode.
4. **Keep word timestamps** (WhisperX / faster-whisper / Groq `timestamp_granularities=word`) — they are the backbone of the quote-fidelity layer in L14 (each sentence in the pitch links to a time span in the audio). Note Voxtral 3 dropped word-level timestamps, so use it for text and WhisperX alignment for spans if needed.
5. **Diarization is only needed for L15** (interviews/podcasts). For a solo 60-s note, skip it.
6. **Confidence gating:** use `avg_logprob` / `no_speech_prob` (Groq verbose_json, faster-whisper) to flag low-confidence spans; never let a low-confidence span become a quoted claim without the expert re-confirming.

### Novel features (L13)
1. **"Say it, see it" confidence highlighting** — the approval screen shows the transcript with low-confidence words underlined (whisper.cpp-style colour coding) and every proper noun/number boxed; tapping replays that 2-second audio slice. The expert fixes "ηλεκτρικό → Αλεθρικό" in one tap, and the correction is added to their personal bias list forever (self-improving per-expert vocabulary).
2. **Code-switch-aware Greek/English notes** — Cypriot experts mix Greek and English mid-sentence; run language-ID per VAD segment and transcribe each in its own language, then write the pitch in the journalist's language while keeping the original-language quote alongside ("as said, in Greek"). No PR tool handles bilingual experts; Cypriot dialect benchmarks show general models fail here.
3. **On-device private mode** — whisper.cpp WASM / Moonshine in the browser so sensitive notes (health, legal, finance experts) never leave the device until approved; only the approved text is uploaded. A clean GDPR/confidentiality selling point for regulated professionals.
4. **Open Cypriot-Greek eval set** — publish (with consent) a small anonymised Cypriot expert-voice-note benchmark + leaderboard; cheap authority/backlink magnet in the home market and a recruiting signal for a later fine-tune (Interspeech 2026 curriculum recipe got 24.9% WER).

---
## L14 · Voice & style preservation (text style + audio voice) and consent

### What the research says about "sounding like the expert"
| Finding | Source |
|---|---|
| LLMs approximate personal style in structured formats (news, email) but **struggle with informal writing** (blogs/forums) from a few samples; style must be measured by an ensemble (authorship attribution + verification + style match + AI-detection) | EMNLP Findings 2025 "Catch Me If You Can? Not Yet" (400+ authors, 40K gens/model) https://aclanthology.org/2025.findings-emnlp.532/ |
| ChatGPT's one-shot imitation of an individual's style is limited; humans personalise with first-person singular, digits, symbols | Digital Scholarship in the Humanities, Jun 2026 https://academic.oup.com/dsh/article/41/3/1401/8703383 |
| Post-editing LLM drafts raises similarity to the person's own style **but stays closer to LLM text**; people *perceive* it as their style even when detectors can still see LLM traces | ACL 2026 long paper https://aclanthology.org/2026.acl-long.2030.pdf |
| **Per-user LoRA works with small models**: rank-8 LoRA on Qwen2.5 0.5B–7B rewrites AI-edited text toward one author; quality plateaus across sizes → 0.5–1.5B is enough | arXiv 2607.29238 "InMyStyle" https://arxiv.org/html/2607.29238v2 |
| Fine-tuning buys most style signal but costs fluency; a hypernetwork that *predicts* LoRA weights from a few samples gives the best trade-off, incl. unseen authors | WNUT 2026 https://aclanthology.org/2026.wnut-1.17.pdf |
| Six frontier LLMs mostly fail to impersonate individual authors (Gemini 3 Pro best) | arXiv 2611.05771 |

**Implication:** don't try to *generate* the expert's voice; **preserve it**. The voice note already contains their words, rhythm and opinions. The agent's job is selection, ordering and trimming (extractive-first), with a light per-expert style layer only for connective tissue (greeting, bridge sentences, sign-off).

### Tool table — text-side
| Tool / method | Licence | Cost | Use | Status |
|---|---|---|---|---|
| Style card (few-shot + explicit rules mined from the expert's own emails/LinkedIn/transcripts) | n/a | ~0 | default for all experts | works best for structured formats like pitches (per EMNLP 2025) |
| Per-expert LoRA (rank-8, Qwen2.5-1.5B class) | model licence (Qwen2.5 Apache-2.0 for most sizes — *verify per size*) | a few GPU-minutes per expert | optional "rewrite into my style" pass on bridge sentences only | research-validated (InMyStyle) |
| Style-similarity judge (sentence-transformer fine-tuned on authorship verification, calibrated to [0,1]) | OSS | free | score each draft vs expert's corpus; reject if below threshold | CoNLL 2026 recipe |
| Quote-fidelity / NLI checker (MiniCheck base MIT; AlignScore-style) | MIT (base) | free | every sentence in the pitch must be entailed by a transcript span or the verified fact store | from round-2 notes (09-journalist-trust); Bespoke-MiniCheck-7B licence still unverified |
| Word-timestamped transcript (WhisperX/faster-whisper) | MIT/BSD | free | provenance anchor for each quote | L13 |

### Tool table — audio voice cloning (for audio pitches / podcast clips)
| Tool | Licence | Price | Consent controls | Status | URL |
|---|---|---|---|---|---|
| ElevenLabs | proprietary | TTS v4 $0.08/1K chars; v4 Turbo/Flash $0.04/1K; Scribe v3 STT $0.20/h; Startup Grant 12 months / 33M chars free | **PVC: only your own voice, voice-CAPTCHA verification**, cannot clone others even with consent (share via link instead); IVC: consent attestation only; no-go voices for public figures; creative terms require keeping consent records 5 years; Prohibited Use Policy updated 9 Oct 2026 | live | https://elevenlabs.io/pricing/api ; https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning |
| Voxtral TTS 3 (Mistral) | closed | $13 / 1M chars | voice cloning offered (*consent terms not read*) | preview, 20 Oct 2026 | https://docs.mistral.ai/inference/pricing |
| F5-TTS | code MIT *(repo)*; **weights CC-BY-NC-4.0** | free | none built in | active | https://huggingface.co/SWivid/F5-TTS — **not usable commercially** with official weights |
| Kokoro-82M v1.0 | Apache-2.0 | free; APIs < $1/1M chars | **no zero-shot cloning** (54 preset voices, 8 langs) → zero impersonation risk | stable since Jan 2025 | https://huggingface.co/hexgrad/Kokoro-82M |
| Chatterbox (Resemble AI) | MIT | free | built-in **PerTh imperceptible watermark** + extractor | **retired research, unmaintained since Aug 2026**; Multilingual V3 (23 langs incl. Greek), Turbo 350M, Nano 110M (CPU) | https://github.com/resemble-ai/chatterbox |

### Legal / ethics (EU-first)
- **EU AI Act Art 50**, applicable from **2 Aug 2026**: providers must machine-mark synthetic audio (50(2)); deployers must disclose deepfakes — audio "resembling existing persons" — at first exposure (50(4)). EU icon set exists. https://commission.europa.eu/news-and-media/news/safer-and-more-transparent-ai-2026-08-02_en ; guidelines C(2026) 5054.
- **Denmark bill L 49** (tabled 8 Oct 2026; committee 22 Oct; 2nd reading scheduled 1 Dec 2026; proposed start **1 Jan 2027**): sharing realistic digital imitations of a person's voice/appearance without consent becomes unlawful; consent revocable; protection life + 50 years. **Not law yet.** https://timebinder.io/blog/denmark-deepfake-likeness-bill-l-49-what-creators-and-performers-should-keep ; https://www.euronews.com/2026/10/08/denmark-introduces-a-bill-protecting-peoples-faces-and-voices-from-deepfakes
- US NO FAKES Act (S. 4591) still a proposal (11 Nov 2026). No EU-wide likeness right (Biometric Update, 16 Nov 2026).
- Voice = biometric-adjacent personal data under GDPR when used to identify; get explicit, purpose-limited, revocable consent and log it.

### Implications
1. **Default: never synthesise the expert's voice.** Send journalists the *real* 15–30 s clip from the voice note (trimmed, denoised) — authenticity is the product. Cloning is an opt-in extra only for podcast-style clips, and then only with ElevenLabs PVC (self-verified) or self-hosted Chatterbox with its watermark kept on.
2. **F5-TTS is out for a commercial product** (NC weights). Chatterbox is MIT but unmaintained — pin a version, own the fork.
3. **Fidelity beats style.** A pitch that is 70–90% the expert's verbatim sentences, lightly trimmed, will read as human to journalists ("I can tell if you use AI", Muck Rack 2026) and pass Qwoted/HARO human-only rules better than any style transfer.
4. **Consent ledger is a feature, not paperwork**: ElevenLabs already makes customers keep 5-year consent records; we do it for them.

### Novel features (L14)
1. **Quote Receipts** — every sentence in the pitch carries an invisible link to the exact transcript span + audio timestamp it came from; the journalist-facing Proof Card (see 09) can play "the expert saying this" in their own voice. Sentences with no audio source are visibly marked "added by editor, approved by expert". Nobody in PR tooling does sentence-level provenance.
2. **Verbatim ratio meter + "no new claims" gate** — the approval screen shows "86% your words / 14% connective text" and blocks sending if any sentence introduces a number, credential, outlet or causal claim not entailed by the transcript or fact store (NLI check). Turns the zero-fabrication promise into a visible metric the expert and journalist can see.
3. **Real-voice soundbite attachment** — auto-cut the best 20-second clip from the voice note (highest-confidence, self-contained answer), loudness-normalised, captioned, C2PA-signed; offered to broadcast/podcast journalists as "approved, real, not synthetic" audio. Inverts the deepfake problem into a trust asset.
4. **Consent & likeness ledger** — per-expert record of what was consented (transcription, text pitches, real-clip sharing, synthetic voice yes/no, languages), with one-tap revoke that propagates takedown requests; pre-built for Denmark L 49 (from 1 Jan 2027 if passed) and AI Act Art 50(4) labelling. Default "synthetic voice: off".
5. **Style card that learns from edits, not from guessing** — every time the expert edits a draft, store (before, after) pairs; after ~30 pairs train a tiny rank-8 LoRA (InMyStyle recipe) used *only* for bridge sentences. The expert's corrections become the style model; no scraping of their past writing needed.

---
## L15 · Live interview agents & meeting/podcast capture

### Tool table (verified 19 Nov 2026)
| Tool | Licence | Free tier | Price | Status / notes | URL |
|---|---|---|---|---|---|
| **Pipecat** (Daily) | BSD-2-Clause | free | self-host; Pipecat Cloud optional | 17.3K stars, very active; STT/LLM/TTS/S2S plug-ins incl. Groq Whisper, Mistral, Moonshine, Kokoro, Ultravox, Gemini Live, OpenAI Realtime; **WhatsApp transport**, SmallWebRTC (no vendor), Pipecat Flows (YAML structured conversations), multi-agent handoff | https://github.com/pipecat-ai/pipecat |
| **LiveKit Agents** | Apache-2.0 (framework); turn-detection models under LiveKit Model License | Cloud Build $0: 1,000 agent-min/mo, $2.50 inference credits | Ship $50/mo, Scale $500/mo; agent session $0.01/min; example all-in ≈ **$0.048/min** (Gemma LLM + Deepgram + TTS + observability) | 15.3K stars; WhatsApp connector $0.004/min; semantic turn detection; built-in test/judge framework | https://github.com/livekit/agents ; https://livekit.io/pricing |
| Vapi | proprietary | $5 credits | $0.05/min hosting + pass-through models (calculator: ~$0.082–0.129/min at 1K min) | VapiCon 11–12 Nov 2026 | https://vapi.ai/pricing |
| Retell AI | proprietary | $10 credits, 20 concurrent | **$0.07–0.31/min**; infra $0.055/min + LLM + TTS; GPT Realtime 2.1 S2S $0.38/min, mini $0.07/min | $100M run-rate (Nov 2026) | https://www.retellai.com/pricing |
| Ultravox | proprietary (was open-weights) | 30 min free | $0.05/min; SIP $0.005/min | **Acquired by Inworld** (2026) — vendor risk | https://www.ultravox.ai/pricing |
| Mistral Voice Agents API | closed | — | $0.04/min (Mistral Small 4), $0.08/min larger | EU-hosted; public preview Oct 2026 | https://docs.mistral.ai/inference/pricing |
| ElevenLabs Realtime v1 Mini/Max | proprietary | — | $0.08/min connected audio + LLM tokens | OpenAI-Realtime-compatible, 90+ langs | https://elevenlabs.io/pricing/api |
| OpenAI Realtime / Gemini Live (via LiveKit Inference) | proprietary | — | GPT Realtime 2.1 $0.0676/min, 2.1 mini $0.0216/min, GPT-Live 1 $0.05/min, **Gemini 3.8 Live $0.0182/min** (LiveKit-listed rates) | direct-API prices not fetched | https://livekit.io/pricing |
| **Recall.ai** | proprietary | first 5 h free | **$0.50/h recording**; built-in transcription $0.15/h; storage 7 days free then $0.05/h/30 days; startup rate $0.25/h for first 10K h | Zoom/Meet/Teams/Webex/GoTo/Slack Huddles bots + desktop & mobile SDKs; US/EU/JP residency | https://www.recall.ai/pricing |
| **Meetily** | MIT (Community) | free | Pro $10/user/mo (annual) | 32.8K stars, v0.5.0; on-device Whisper/Parakeet, no bot, Ollama summaries; speaker ID only in Pro | https://github.com/Zackriya-Solutions/meetily |

### Cost of a 5-minute "AI interviewer" session (illustrative)
| Stack | ≈ $/min | 5-min interview |
|---|---|---|
| Pipecat self-host + SmallWebRTC + Cloudflare whisper-turbo ($0.0005) + DeepSeek V4.1 Flash/GLM-5.3-Flash + Kokoro self-host | < $0.005 (+ server) | **< $0.03** |
| LiveKit Cloud Build/Ship (example config) | 0.048 | 0.24 |
| Mistral Voice Agents (EU) | 0.04 | 0.20 |
| Ultravox | 0.05 | 0.25 |
| Vapi (mid config) | 0.08–0.13 | 0.40–0.65 |
| Retell | 0.07–0.31 | 0.35–1.55 |
| Recall.ai bot on an existing Zoom/podcast (record + transcribe) | 0.011 | 0.05 (per 5 min of call) |

**Read-out:** live voice is now cheap enough to include in a €29–99/mo plan. The OSS path (Pipecat or LiveKit Agents self-hosted) costs pennies; the managed path costs ~€0.20–0.25 per 5-min interview. Phone (PSTN) adds ~$0.01–0.015/min and a Cypriot/EU number; WhatsApp calling via Pipecat/LiveKit connectors avoids PSTN.

### Implications
1. **Interview, don't draft.** The best way to get "real words" from a busy expert isn't asking for a voice note — it's a 3–5 minute guided call that asks the journalist's actual questions, probes for a number/example/opinion, and stops. The output is a transcript we can quote extractively (L14).
2. **Build on Pipecat Flows** (YAML conversation graph, BSD-2) with a journalist-request → question-plan step; keep transport pluggable (browser WebRTC first, WhatsApp second, PSTN last).
3. **Disclose the AI** at call start (AI Act Art 50(1) — people must be told they're interacting with AI; applies from 2 Aug 2026) and record consent for recording; store audio in EU.
4. **Recall.ai or Meetily for "already-happening" talk** — podcasts, webinars, client Zoom calls: mine them for pre-approved quote banks rather than asking the expert for more time.
5. **Avoid vendor lock-in risk**: Ultravox acquired by Inworld, Chatterbox retired, Voxtral 3 closed weights — the voice stack churns monthly; keep every component behind an interface.

### Novel features (L15)
1. **"Reporter-in-your-pocket" 3-minute interview** — when a matching journalist request lands, the agent rings/WhatsApps the expert (or opens a browser call) and asks *that journalist's* questions, adds one follow-up that targets what the outlet usually quotes (a stat, a contrarian take, a local example), then drafts a pitch from the answers in the expert's own words. Replaces the blank-page voice note with a guided one; nothing like it in PRBot/Qwoted/Featured.
2. **Quote bank from existing appearances** — connect the expert's podcast RSS / YouTube / Zoom (Recall.ai or Meetily locally); auto-extract self-contained, timestamped, high-confidence quotable answers by topic, ask the expert to bless them once, and reuse them for instant replies to fast-deadline requests ("pre-approved quote" badge with the original clip link).
3. **Journalist-side "talk to the expert now" link** — the pitch includes a link the journalist can open to hear the approved soundbite and, if the expert opted in, book a 10-minute live call slot (calendar API) — or ask the *expert's* AI clarifying questions that are answered **only from approved quotes and the fact store**, with a "not something they've said — request a follow-up" fallback. Clearly labelled as AI under Art 50(1).
4. **Interview rehearsal / media training mode** — the same agent plays a tough journalist from the target outlet (style card built from that reporter's past articles), scores answers for clarity, quotability (<25-word standalone lines), jargon and hedging, and hands the expert their three best soundbites. A sticky weekly habit that also fills the quote bank.
5. **Bilingual interviewer for Cyprus/Greece** — interview in Greek (or code-switched Greek/English), pitch in English for UK/EU outlets while keeping the original-language quote and a translation note; Greek-language outlets get the native quote. Grounded in L13's Greek ASR findings (Whisper large-v3 / Voxtral 3 with context bias).

---
## Recommended stack (L13–L15 combined)
| Need | Pick (free/OSS first) | Paid fallback |
|---|---|---|
| Voice-note ASR (EN) | Cloudflare Workers AI whisper-large-v3-turbo ($0.0005/min) or self-host faster-whisper | Groq turbo $0.04/h |
| Greek / Cypriot Greek | Whisper large-v3 + prompt bias; own eval set | Voxtral Mini Transcribe 3 $0.0035/min with context_bias (EU) |
| Word timestamps / alignment | WhisperX (BSD-2) | — |
| Diarization (interviews) | pyannote community-1 (CC-BY-4.0, gated) | pyannoteAI precision-2 |
| Fidelity gate | NLI/MiniCheck-style entailment vs transcript + fact store | — |
| Style | style card + edit-pair LoRA (rank-8, small model) | — |
| Audio out | real clip from the expert (default); Kokoro for system voice only | ElevenLabs PVC (self-verified) for opt-in synthetic |
| Live interviewer | Pipecat (+Flows) self-host, SmallWebRTC/WhatsApp | LiveKit Cloud (~$0.048/min) or Mistral Voice Agents $0.04/min |
| Existing calls/podcasts | Meetily (MIT, local) | Recall.ai $0.50/h (+$0.15/h transcription) |

## Unverified / open items
- Groq free-tier audio caps (2K RPD / 28.8K audio-s/day) — from round-2 notes, not re-checked.
- Canary-1B-v2 licence (CC-BY-4.0 per paper) — model card not opened.
- Speechmatics Greek 6.58% WER and aseto.ai Cypriot numbers are vendor-reported.
- Voxtral TTS 3 voice-cloning consent terms not read.
- Direct OpenAI Realtime / Gemini Live API prices not fetched (LiveKit-listed rates used).
- Qwen2.5 licence per size (some sizes non-Apache) for the LoRA style model — check before shipping.
- MiniCheck / Bespoke-MiniCheck-7B licence — carried from round-2 notes.
- Denmark L 49 is a bill (2nd reading 1 Dec 2026, start 1 Jan 2027 if passed) — recheck after 1 Dec.

*Status: L13, L14, L15 complete (19 Nov 2026).*
