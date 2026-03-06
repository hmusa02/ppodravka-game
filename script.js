(function () {
  const API_BASE_URL = (window.API_BASE_URL || "").replace(/\/+$/, "");
  const ALLOW_DIRECT_SUPABASE_FALLBACK = window.ALLOW_DIRECT_SUPABASE_FALLBACK === true;
  const apiUrl = (path) => `${API_BASE_URL}${path}`;
  const warmupBackend = () => {
    if (!API_BASE_URL) return;
    fetch(apiUrl("/api/health"), { method: "GET" }).catch(() => {});
  };
  warmupBackend();
  const pageLoader = document.querySelector("[data-page-loader]");

  const hidePageLoader = () => {
    if (!pageLoader || pageLoader.hasAttribute("hidden")) return;
    pageLoader.classList.add("is-hidden");
    window.setTimeout(() => {
      pageLoader.setAttribute("hidden", "");
      document.body.classList.remove("is-loading");
    }, 280);
  };

  if (document.readyState === "complete") {
    hidePageLoader();
  } else {
    window.addEventListener("load", hidePageLoader, { once: true });
    // Safety fallback for very slow/blocked assets.
    window.setTimeout(hidePageLoader, 4500);
  }

  const SUPABASE_URL = window.SUPABASE_URL || "";
  const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";
  const supabase =
    window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
      : null;

  const VIEWER_TOKEN_KEY = "pg_viewer_token";

  const getViewerToken = () => {
    let token = window.localStorage.getItem(VIEWER_TOKEN_KEY) || "";
    if (!token || token.length < 16) {
      token = `${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random()
        .toString(36)
        .slice(2)}`;
      window.localStorage.setItem(VIEWER_TOKEN_KEY, token);
    }
    return token;
  };

  const viewerToken = getViewerToken();

  const formatHandle = (fullName) =>
    `@${(fullName || "")
      .replace(/\s+/g, "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()}`;

  const formatDateTime = (value) => {
    const d = value ? new Date(value) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} ${hours}:${minutes}`;
  };

  const normalizeForMatch = (value) =>
    (value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const randomFrom = (items) => items[Math.floor(Math.random() * items.length)];

  const hasAnyKeyword = (text, keywords) => keywords.some((keyword) => text.includes(keyword));

  const sanitizeUserText = (value) =>
    (value || "")
      .replace(/\s+/g, " ")
      .replace(/[<>]/g, "")
      .trim();

  const getSentenceCount = (text) => {
    const matches = sanitizeUserText(text).match(/[.!?]+/g);
    return matches ? matches.length : 1;
  };

  const getWordCount = (text) => {
    const cleaned = sanitizeUserText(text);
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  };

  const AI_RESPONSE_PARTS = {
    intros: {
      family: [
        "U tvojoj priči osjeti se toplina zajedništva koja male trenutke čini posebno dragocjenim.",
        "Tvoj juhuuu trenutak nosi onu lijepu bliskost koja se najčešće pamti upravo oko stola.",
        "Iz ove priče se vidi koliko zajednički trenuci mogu unijeti toplinu u svakodnevicu."
      ],
      rest: [
        "U tvojoj priči osjeti se mir koji dolazi kada dan na trenutak uspori.",
        "Tvoj juhuuu trenutak djeluje kao mali predah koji vraća dobru energiju.",
        "Iz ove priče se prepoznaje ona posebna ugoda koja dolazi uz kratku, ali vrijednu pauzu."
      ],
      tradition: [
        "U ovom juhuuu trenutku osjeti se poznata toplina uspomena i onih vrijednosti koje traju.",
        "Tvoja priča nosi notu tradicije koja uvijek vraća osjećaj bliskosti i doma.",
        "Iz ove priče se prepoznaje posebna veza između okusa, uspomena i topline doma."
      ],
      adventure: [
        "Tvoj juhuuu trenutak nosi energiju dana ispunjenog kretanjem i lijepim doživljajima.",
        "U ovoj priči osjeti se ritam aktivnog dana nakon kojeg toplina posebno prija.",
        "Iz tvog opisa dolazi ona lijepa energija trenutka koji stiže nakon aktivnosti i dobrog raspoloženja."
      ],
      seasonal: [
        "Tvoj juhuuu trenutak nosi svježinu i onu vedru energiju koja osvježi cijeli dan.",
        "U tvojoj priči osjeti se lagana i pozitivna atmosfera koja prirodno budi osmijeh.",
        "Iz ove priče se prepoznaje trenutak koji djeluje lagano, vedro i baš lijepo za pamtiti."
      ],
      cozy: [
        "U tvojoj priči osjeti se ona poznata toplina koja stvara osjećaj ugode.",
        "Tvoj juhuuu trenutak djeluje nježno, toplo i baš onako kako izgledaju mali trenuci za uživanje.",
        "Iz ove priče dolazi ona jednostavna, ali dragocjena toplina koja uljepša dan."
      ],
      generic: [
        "Svaki juhuuu trenutak ima svoju posebnu atmosferu, a u ovoj priči osjeti se prava toplina.",
        "Tvoja priča pokazuje koliko i mali trenuci mogu imati veliku vrijednost.",
        "U ovom juhuuu trenutku prepoznaje se ona posebna toplina koja obične dane čini ljepšim."
      ]
    },

    soupLines: {
      kokosja: [
        "Kokošija juha u takvom trenutku donosi poznat, umirujući osjećaj doma.",
        "Kokošija juha savršeno se uklapa u ovakve trenutke koji traže toplinu i bliskost.",
        "Baš kokošija juha u ovakvoj atmosferi dodatno naglašava osjećaj topline i zajedništva."
      ],
      gljiva: [
        "Krem juha od gljiva savršeno prati ovakve mirne i opuštene trenutke.",
        "Juha od gljiva u ovakvom juhuuu trenutku donosi ugodu, toplinu i malo predaha.",
        "Krem juha od gljiva lijepo se uklapa u trenutke koji traže mirniji ritam i toplinu."
      ],
      proljetna: [
        "Proljetna juha u takvom trenutku donosi laganu toplinu i svježu energiju.",
        "Baš proljetna juha lijepo prati trenutke koji djeluju vedro, lagano i pozitivno.",
        "Proljetna juha u ovakvoj atmosferi dodatno naglašava osjećaj svježine i dobrog raspoloženja."
      ],
      alpska: [
        "Alpska juha u takvom juhuuu trenutku donosi toplinu koja posebno prija nakon aktivnog dana.",
        "Baš alpska juha lijepo prati trenutke u kojima se traže odmor, toplina i dobar osjećaj.",
        "Alpska juha u ovakvoj priči djeluje kao savršen nastavak trenutka ispunjenog energijom i predahom."
      ],
      begova: [
        "Begova juha u ovakvom trenutku nosi bogatu toplinu koja prirodno budi uspomene.",
        "Baš Begova juha lijepo se uklapa u trenutke koji spajaju tradiciju, toplinu i zajedništvo.",
        "Begova juha u takvoj atmosferi dodatno naglašava osjećaj poznate, domaće topline."
      ],
      generic: [
        "Podravka juha u ovakvom juhuuu trenutku prirodno zaokružuje osjećaj topline i ugode.",
        "Topla juha u ovakvoj atmosferi djeluje kao mali detalj koji trenutak čini još ljepšim.",
        "Baš ovakvi trenuci pokazuju kako se toplina i jednostavno uživanje savršeno nadopunjuju."
      ]
    },

    closings: {
      family: [
        "Upravo takvi zajednički trenuci najduže ostaju u sjećanju.",
        "Baš ovakvi trenuci podsjećaju koliko toplina dijeljenja može značiti.",
        "Takvi trenuci najčešće postanu oni kojima se misli rado vraćaju."
      ],
      rest: [
        "Baš takvi mali predasi često poprave cijeli dan.",
        "Upravo ovakvi trenuci pokazuju koliko malo topline može značiti.",
        "Takvi mirni trenuci često budu najpotrebniji i najvrijedniji."
      ],
      tradition: [
        "Upravo takvi trenuci čuvaju ono što je poznato, blisko i vrijedno.",
        "Baš ovakvi trenuci pokazuju koliko tradicija i toplina lijepo idu zajedno.",
        "Takvi trenuci najljepše povezuju uspomene, okus i osjećaj doma."
      ],
      adventure: [
        "Baš ovakvi trenuci pokazuju kako toplina najviše prija nakon dobrog, ispunjenog dana.",
        "Upravo takvi trenuci lijepo spajaju energiju dana i zasluženi predah.",
        "Takvi trenuci često ostanu zapamćeni po dobroj energiji i toplom završetku dana."
      ],
      seasonal: [
        "Baš ovakvi trenuci lako unesu vedrinu i dobar osjećaj u dan.",
        "Upravo takvi lagani trenuci često postanu oni najljepši.",
        "Takvi trenuci prirodno vraćaju osmijeh i dobru energiju."
      ],
      cozy: [
        "Baš ovakvi trenuci pokazuju koliko je toplina ponekad sve što treba.",
        "Upravo takvi mali, topli trenuci često budu i najdraži.",
        "Takvi trenuci najljepše podsjete na vrijednost jednostavne ugode."
      ],
      generic: [
        "Baš takvi mali trenuci često postanu najljepši dio dana.",
        "Upravo u takvim trenucima toplina najviše dolazi do izražaja.",
        "Takvi trenuci najljepše pokazuju koliko jednostavne stvari mogu značiti."
      ]
    }
  };

  const SOUP_KEYWORDS = {
    kokosja: [
      "kokosj",
      "kokosij",
      "kokošj",
      "kokosija",
      "kokošija",
      "pileca",
      "pileća",
      "pileca juha",
      "pileća juha"
    ],
    gljiva: [
      "gljiv",
      "juha od gljiva",
      "krem juha od gljiva",
      "krem od gljiva",
      "gljive"
    ],
    proljetna: [
      "proljetn",
      "proljetna juha",
      "povrtna",
      "juha od povrca",
      "juha od povrća",
      "povrce",
      "povrće"
    ],
    alpska: [
      "alpsk",
      "alpska juha",
      "alpska krem"
    ],
    begova: [
      "begov",
      "begova juha",
      "begova corba",
      "begova čorba",
      "begova"
    ]
  };

  const THEME_KEYWORDS = {
    family: [
      "porodic",
      "obitelj",
      "obite",
      "zajedno",
      "za stolom",
      "stolom",
      "mama",
      "tata",
      "djeca",
      "deca",
      "sin",
      "kcer",
      "kćer",
      "baka",
      "djed",
      "deda",
      "kod kuce",
      "kod kuće",
      "dom"
    ],
    rest: [
      "predah",
      "pauza",
      "odmor",
      "mir",
      "tisina",
      "tišina",
      "nakon posla",
      "poslije posla",
      "posao",
      "napornog dana",
      "umor",
      "umorna",
      "umoran",
      "odah",
      "opust",
      "smiraj"
    ],
    tradition: [
      "tradic",
      "uspomen",
      "sjecanj",
      "sjećanj",
      "djetinj",
      "detinj",
      "bakina",
      "mamina",
      "porodicni recept",
      "obiteljski recept",
      "domace",
      "domaće",
      "poznat okus",
      "poznati okus"
    ],
    adventure: [
      "nakon setnje",
      "nakon šetnje",
      "nakon planinarenja",
      "planin",
      "izlet",
      "avantur",
      "setnj",
      "šetnj",
      "putovanje",
      "puta",
      "aktivnog dana",
      "nakon treninga",
      "trening",
      "priroda"
    ],
    seasonal: [
      "proljec",
      "proljeć",
      "sunce",
      "suncan",
      "sunčan",
      "vedra",
      "svjez",
      "svjež",
      "lagano",
      "novi pocetak",
      "novi početak",
      "vrt",
      "basta",
      "bašta"
    ],
    cozy: [
      "kisa",
      "kiša",
      "hladno",
      "zima",
      "vecer",
      "večer",
      "toplo",
      "dek",
      "kauc",
      "kauč",
      "ugodno",
      "ugoda",
      "toplina"
    ]
  };

  const detectSoupCategory = (text) => {
    const input = normalizeForMatch(text);

    for (const [category, keywords] of Object.entries(SOUP_KEYWORDS)) {
      if (hasAnyKeyword(input, keywords.map(normalizeForMatch))) {
        return category;
      }
    }

    return "generic";
  };

  const detectThemes = (text) => {
    const input = normalizeForMatch(text);
    const scores = {
      family: 0,
      rest: 0,
      tradition: 0,
      adventure: 0,
      seasonal: 0,
      cozy: 0
    };

    Object.entries(THEME_KEYWORDS).forEach(([theme, keywords]) => {
      keywords.forEach((keyword) => {
        if (input.includes(normalizeForMatch(keyword))) {
          scores[theme] += 1;
        }
      });
    });

    const sortedThemes = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .filter(([, score]) => score > 0)
      .map(([theme]) => theme);

    if (!sortedThemes.length) {
      sortedThemes.push("generic");
    }

    return sortedThemes;
  };

  const getLeadInsight = (text, primaryTheme) => {
    const wordCount = getWordCount(text);

    if (primaryTheme === "family" && wordCount > 14) {
      return randomFrom([
        "U tvojoj priči posebno se ističe vrijednost zajedničkih trenutaka.",
        "Iz tvog opisa jasno se osjeti toplina dijeljenja i bliskosti.",
        "Ovaj juhuuu trenutak djeluje kao prizor kojem se misli rado vraćaju."
      ]);
    }

    if (primaryTheme === "rest" && wordCount > 14) {
      return randomFrom([
        "U ovoj priči posebno se prepoznaje potreba za malim, ali vrijednim predahom.",
        "Tvoj opis lijepo pokazuje koliko kratka pauza može donijeti dobar osjećaj.",
        "Iz ovog juhuuu trenutka dolazi ona fina smirenost koja posebno prija."
      ]);
    }

    if (primaryTheme === "tradition" && wordCount > 14) {
      return randomFrom([
        "U ovom juhuuu trenutku posebno lijepo dolazi do izražaja vrijednost poznatih uspomena.",
        "Tvoj opis nosi onu toplinu koja često prati poznate okuse i lijepe navike.",
        "Iz ove priče se osjeti veza između svakodnevice i dragih uspomena."
      ]);
    }

    if (primaryTheme === "adventure" && wordCount > 14) {
      return randomFrom([
        "Ova priča nosi lijepu energiju trenutka koji dolazi nakon kretanja i dobrog ritma dana.",
        "Iz ovog juhuuu trenutka osjeti se zadovoljstvo koje prati aktivan i ispunjen dan.",
        "Tvoj opis donosi baš onu vrstu energije koja se lijepo zaokruži toplim predahom."
      ]);
    }

    if (primaryTheme === "seasonal" && wordCount > 14) {
      return randomFrom([
        "U ovoj priči posebno se osjeti vedrina i svježina trenutka.",
        "Tvoj juhuuu trenutak djeluje lagano, pozitivno i baš lijepo za pamtiti.",
        "Iz ovog opisa dolazi ona vrsta dobre energije koja prirodno vraća osmijeh."
      ]);
    }

    if (primaryTheme === "cozy" && wordCount > 14) {
      return randomFrom([
        "U tvojoj priči posebno se osjeti ona nježna ugoda koja dolazi uz tople trenutke.",
        "Ovaj juhuuu trenutak djeluje mekano, smireno i baš onako kako izgleda prava mala pauza.",
        "Iz ove priče dolazi onaj osjećaj ugode koji jednostavne trenutke čini posebnim."
      ]);
    }

    if (wordCount <= 6) {
      return randomFrom([
        "I u kratkim opisima ponekad se osjeti prava toplina trenutka.",
        "Ponekad je dovoljno samo nekoliko riječi da se prepozna lijep juhuuu trenutak.",
        "I jednostavan opis može nositi puno topline i dobrog osjećaja."
      ]);
    }

    if (getSentenceCount(text) >= 3) {
      return randomFrom([
        "Tvoja priča djeluje ispunjeno, toplo i baš lijepo za zaokružiti ovakvom porukom.",
        "Iz opisa se vidi da ovaj juhuuu trenutak ima poseban značaj i dobru energiju.",
        "Ovaj juhuuu trenutak ostavlja utisak priče koja se lako pamti."
      ]);
    }

    return "";
  };

  const buildAiReply = (text) => {
    const cleanText = sanitizeUserText(text);
    const soupCategory = detectSoupCategory(cleanText);
    const themes = detectThemes(cleanText);
    const primaryTheme = themes[0] || "generic";
    const secondaryTheme = themes[1] || primaryTheme;

    const introPool =
      AI_RESPONSE_PARTS.intros[primaryTheme] || AI_RESPONSE_PARTS.intros.generic;
    const soupPool =
      AI_RESPONSE_PARTS.soupLines[soupCategory] || AI_RESPONSE_PARTS.soupLines.generic;

    const closingTheme =
      AI_RESPONSE_PARTS.closings[secondaryTheme]
        ? secondaryTheme
        : primaryTheme;

    const closingPool =
      AI_RESPONSE_PARTS.closings[closingTheme] || AI_RESPONSE_PARTS.closings.generic;

    const intro = randomFrom(introPool);
    const soupLine = randomFrom(soupPool);
    const closing = randomFrom(closingPool);
    const leadInsight = getLeadInsight(cleanText, primaryTheme);

    const parts = [leadInsight, intro, soupLine, closing].filter(Boolean);

    return parts.join(" ");
  };

  const getAiReply = (text) => buildAiReply(text);

  const storiesSection = document.querySelector(".stories-section");

  const mapSubmissionErrorMessage = (dbMessage = "") =>
    dbMessage.includes("Već ste poslali prijavu danas")
      ? "Već ste poslali prijavu danas. Pokušajte ponovo sutra."
      : dbMessage.includes("Dosegli ste maksimalan broj prijava")
        ? "Dosegli ste maksimalan broj prijava za ovu nagradnu igru."
        : `Došlo je do greške pri slanju prijave. (${dbMessage || "Nepoznata greška"})`;

  const submitDirectToSupabase = async (payload) => {
    if (!supabase) {
      throw new Error("Supabase nije konfigurisan. Dodajte SUPABASE_URL i SUPABASE_ANON_KEY.");
    }

    const { error } = await supabase
      .from("submissions")
      .insert({
        message: payload.message,
        full_name: payload.fullName,
        address: payload.address,
        city: payload.city,
        postal_code: payload.postalCode,
        phone: payload.phone,
        email: payload.email,
        rules_accepted: payload.rulesAccepted,
        viewer_token: payload.viewerToken,
        status: "pending",
      });

    if (error) throw new Error(mapSubmissionErrorMessage(error.message || ""));
    return { ok: true };
  };

  const submitViaBackend = async (payload) => {
    const response = await fetch(apiUrl("/api/submissions"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message = result.message || "Došlo je do greške pri slanju prijave. Pokušajte ponovo.";
      throw new Error(message);
    }

    return result;
  };

  const submitApplication = async (payload) => {
    // Try backend first (if running), fallback to direct Supabase for static hosting.
    try {
      return await submitViaBackend(payload);
    } catch (backendError) {
      const message = backendError && backendError.message ? backendError.message : "";
      const looksLikeNoBackend =
        message.includes("Failed to fetch") ||
        message.includes("Cannot POST") ||
        message.includes("404") ||
        message.includes("410");

      if (looksLikeNoBackend && ALLOW_DIRECT_SUPABASE_FALLBACK) {
        return await submitDirectToSupabase(payload);
      }

      throw backendError;
    }
  };

  const loadStories = async () => {
    if (!storiesSection) return;

    const oldCards = storiesSection.querySelectorAll(".story-card");
    oldCards.forEach((card) => card.remove());

    try {
      if (!supabase) throw new Error("Supabase nije konfigurisan.");

      const { data, error } = await supabase.rpc("get_my_stories", {
        p_viewer_token: viewerToken,
      });

      let stories = Array.isArray(data) ? data : [];

      if (error) {
        const fallback = await supabase
          .from("submissions")
          .select("id, full_name, message, created_at, approved_at")
          .eq("status", "approved")
          .eq("viewer_token", viewerToken)
          .order("approved_at", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(3);

        if (fallback.error) throw fallback.error;
        stories = Array.isArray(fallback.data) ? fallback.data : [];
      }

      if (!stories.length) {
        const emptyCard = document.createElement("article");
        emptyCard.className = "story-card";
        emptyCard.innerHTML = '<p class="story-card__text">Trenutno nema odobrenih prijava.</p>';
        storiesSection.appendChild(emptyCard);
        return;
      }

      stories.slice(0, 3).forEach((item) => {
        const card = document.createElement("article");
        card.className = "story-card";
        const text = (item.message || "").trim();
        const handle = formatHandle(item.full_name);
        const date = formatDateTime(item.created_at);

        card.innerHTML = `
          <p class="story-card__handle">${handle}</p>
          <p class="story-card__date">${date}</p>
          <p class="story-card__text">${text}</p>
          <div class="story-card__meta">
            <span class="story-card__likes"><span class="story-card__heart">❤</span><span class="story-card__count">0</span></span>
            <button class="story-card__share" type="button">Podijeli</button>
          </div>
        `;

        storiesSection.appendChild(card);
      });

      storiesSection.querySelectorAll(".story-card__share").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const shareText = "Pogledaj moj Juhuuu trenutak!";
          const shareUrl = window.location.href;

          try {
            if (navigator.share) {
              await navigator.share({ text: shareText, url: shareUrl });
            } else {
              await navigator.clipboard.writeText(shareUrl);
              window.alert("Link je kopiran.");
            }
          } catch (_shareError) {
            // User cancelled share or clipboard unavailable.
          }
        });
      });
    } catch (error) {
      console.error("Stories load error:", error);
      const errorCard = document.createElement("article");
      errorCard.className = "story-card";
      const reason = error && error.message ? ` (${error.message})` : "";
      errorCard.innerHTML = `<p class="story-card__text">Nije moguće učitati odobrene prijave${reason}.</p>`;
      storiesSection.appendChild(errorCard);
    }
  };

  loadStories();

  const popup = document.querySelector("[data-popup13]");
  const openTargets = Array.from(document.querySelectorAll("[data-popup13-open]"));
  if (!popup || !openTargets.length) return;

  const steps = Array.from(popup.querySelectorAll("[data-popup13-step]"));
  const nextBtn = popup.querySelector("[data-popup13-next]");
  const sendBtn = popup.querySelector("[data-popup13-send]");
  const shareAiBtn = popup.querySelector("[data-popup13-share-ai]");
  const closeBtns = popup.querySelectorAll("[data-popup13-close]");
  const step1Textarea = popup.querySelector(".popup13__textarea");
  const step2Form = popup.querySelector(".popup13__form");
  const aiTextEl = popup.querySelector("[data-popup13-ai-text]");
  const submitStatusEl = popup.querySelector("[data-popup13-submit-status]");
  const limitTextEl = popup.querySelector("[data-popup13-limit-text]");

  const step2Fields = {
    fullName: step2Form ? step2Form.querySelector('input[name="fullName"]') : null,
    address: step2Form ? step2Form.querySelector('input[name="address"]') : null,
    city: step2Form ? step2Form.querySelector('input[name="city"]') : null,
    postalCode: step2Form ? step2Form.querySelector('input[name="postalCode"]') : null,
    phone: step2Form ? step2Form.querySelector('input[name="phone"]') : null,
    email: step2Form ? step2Form.querySelector('input[name="email"]') : null,
    rulesAccepted: step2Form ? step2Form.querySelector('input[name="rulesAccepted"]') : null,
  };

  const clearValidity = (field) => {
    if (!field) return;
    field.setCustomValidity("");
  };

  const setSubmitStatus = (message = "") => {
    if (!submitStatusEl) return;
    submitStatusEl.textContent = message;
  };

  const isLimitError = (message = "") => {
    const lower = message.toLowerCase();
    return (
      lower.includes("vec ste poslali prijavu danas") ||
      lower.includes("maksimalan broj prijava") ||
      lower.includes("dosegli ste maksimalan broj prijava")
    );
  };

  const validateStep1 = () => {
    if (!step1Textarea) return true;
    clearValidity(step1Textarea);

    if (!step1Textarea.value.trim()) {
      step1Textarea.setCustomValidity("Molimo vas unesite svoj juhuuu trenutak.");
      step1Textarea.reportValidity();
      return false;
    }

    return true;
  };

  const validateStep2 = () => {
    if (!step2Form) return true;

    const rules = [
      {
        field: step2Fields.fullName,
        message: "Molimo vas unesite vaše ime i prezime.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.address,
        message: "Molimo vas unesite vašu adresu.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.city,
        message: "Molimo vas unesite vaš grad.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.postalCode,
        message: "Molimo vas unesite vaš poštanski broj.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.phone,
        message: "Molimo vas unesite vaš broj telefona.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.email,
        message: "Molimo vas unesite vaš e-mail.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.email,
        message: "Molimo vas unesite ispravnu e-mail adresu.",
        invalid: (value, field) => !!value.trim() && field && !field.checkValidity(),
      },
      {
        field: step2Fields.rulesAccepted,
        message: "Molimo vas prihvatite pravila o nagradnoj igri.",
        invalid: (_value, field) => field && !field.checked,
      },
    ];

    for (const rule of rules) {
      const field = rule.field;
      if (!field) continue;
      clearValidity(field);
      const value = "value" in field ? field.value : "";

      if (rule.invalid(value, field)) {
        field.setCustomValidity(rule.message);
        field.reportValidity();
        return false;
      }
    }

    return true;
  };

  const showStep = (stepNumber) => {
    steps.forEach((step) => {
      step.hidden = step.getAttribute("data-popup13-step") !== String(stepNumber);
    });
  };

  const openPopup = () => {
    popup.hidden = false;
    popup.setAttribute("aria-hidden", "false");
    showStep(1);
    document.body.style.overflow = "hidden";
  };

  const closePopup = () => {
    popup.hidden = true;
    popup.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    showStep(1);

    if (step1Textarea) {
      step1Textarea.value = "";
      clearValidity(step1Textarea);
    }

    if (step2Form) {
      step2Form.reset();
      Object.values(step2Fields).forEach(clearValidity);
    }
    if (limitTextEl) {
      limitTextEl.textContent =
        "Vec ste poslali maksimalan broj prijava ili ste vec slali danas. Pokusajte ponovo sutra.";
    }

    setSubmitStatus("");
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.classList.remove("is-loading");
    }
  };

  openTargets.forEach((target) => {
    target.addEventListener("click", (event) => {
      event.preventDefault();
      openPopup();
    });
  });

  nextBtn &&
    nextBtn.addEventListener("click", () => {
      if (!validateStep1()) return;
      showStep(2);
    });

  sendBtn &&
    sendBtn.addEventListener("click", async () => {
      if (!validateStep2()) return;

      if (!step2Form || !step1Textarea) {
        showStep(3);
        return;
      }

      if (!supabase) {
        window.alert(
          "Supabase nije konfigurisan. Dodajte SUPABASE_URL i SUPABASE_ANON_KEY."
        );
        return;
      }

      const payload = {
        message: step1Textarea.value.trim(),
        fullName: step2Fields.fullName ? step2Fields.fullName.value.trim() : "",
        address: step2Fields.address ? step2Fields.address.value.trim() : "",
        city: step2Fields.city ? step2Fields.city.value.trim() : "",
        postalCode: step2Fields.postalCode ? step2Fields.postalCode.value.trim() : "",
        phone: step2Fields.phone ? step2Fields.phone.value.trim() : "",
        email: step2Fields.email ? step2Fields.email.value.trim() : "",
        rulesAccepted: !!(step2Fields.rulesAccepted && step2Fields.rulesAccepted.checked),
        viewerToken,
      };

      try {
        setSubmitStatus("Saljem prijavu... Molimo pricekajte.");
        if (sendBtn) {
          sendBtn.disabled = true;
          sendBtn.classList.add("is-loading");
        }
        await submitApplication(payload);

        const aiReply = getAiReply(payload.message);
        if (aiTextEl) {
          aiTextEl.textContent = aiReply;
          if (shareAiBtn) shareAiBtn.setAttribute("data-ai-text", aiReply);
        }

        loadStories();
        setSubmitStatus("");
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.classList.remove("is-loading");
        }
        showStep(3);
      } catch (error) {
        if (sendBtn) {
          sendBtn.disabled = false;
          sendBtn.classList.remove("is-loading");
        }
        setSubmitStatus("Prijava nije poslana. Pokusajte ponovo.");
        const message =
          error && error.message
            ? error.message
            : "Nije moguće povezati se sa serverom. Pokušajte ponovo.";

        if (isLimitError(message)) {
          if (limitTextEl) limitTextEl.textContent = message;
          showStep(5);
          return;
        }

        window.alert(message);
      }
    });

  if (step1Textarea) {
    step1Textarea.addEventListener("input", () => clearValidity(step1Textarea));
  }

  Object.values(step2Fields).forEach((field) => {
    if (!field) return;
    const eventName = field.type === "checkbox" ? "change" : "input";
    field.addEventListener(eventName, () => clearValidity(field));
  });

  closeBtns.forEach((btn) => btn.addEventListener("click", closePopup));

  if (shareAiBtn) {
    shareAiBtn.addEventListener("click", async () => {
      const text = shareAiBtn.getAttribute("data-ai-text") || "";
      const message = `${text}\n\n${window.location.href}`;

      try {
        if (navigator.share) {
          await navigator.share({
            title: "Moj AI rezultat",
            text,
            url: window.location.href,
          });
        } else {
          await navigator.clipboard.writeText(message);
          window.alert("AI rezultat je kopiran.");
        }
      } catch (_e) {
        // Ignore cancelled share.
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !popup.hidden) closePopup();
  });
})();