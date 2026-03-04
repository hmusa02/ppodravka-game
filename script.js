(function () {
  const API_BASE_URL = (window.API_BASE_URL || "").replace(/\/+$/, "");
  const apiUrl = (path) => `${API_BASE_URL}${path}`;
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
  const AI_RESPONSES = {
    kokosja:
      "Postoje mirisi koji znace dom, a kokosja juha je jedan od njih. Tvoj juhuuu trenutak podsjeca da su najvrijednije stvari upravo oni trenuci kad smo svi zajedno za istim stolom.",
    gljiva:
      "Ponekad je juhuuu trenutak upravo ona tisina nakon napornog dana. Krem juha od gljiva savrseno prati takve pauze koje su jednostavne, ali potrebne.",
    proljetna:
      "Tvoj juhuuu trenutak mirise na proljece i novi pocetak. Proljetna juha u takvim trenucima donosi onu laganu toplinu koja budi energiju i vraca osmijeh.",
    alpska:
      "Nakon svake avanture najljepse je vratiti se toplini doma. Alpska juha u tvom juhuuu trenutku prica pricu o zajednistvu i zasluzenom odmoru.",
    begova:
      "Begova juha nosi vise od okusa - nosi uspomene. Tvoj juhuuu trenutak podsjeca koliko su tradicija i obitelj neraskidivo povezani.",
    generic:
      "Svaki juhuuu trenutak ima svoju posebnu toplinu. Tvoja prica pokazuje koliko mali trenuci uz Podravka juhu mogu znaciti.",
  };
  const detectSoupCategory = (text) => {
    const input = normalizeForMatch(text);
    if (input.includes("kokosj")) return "kokosja";
    if (input.includes("gljiv")) return "gljiva";
    if (input.includes("proljetn")) return "proljetna";
    if (input.includes("alpsk")) return "alpska";
    if (input.includes("begov")) return "begova";
    return "generic";
  };
  const getAiReply = (text) => {
    const category = detectSoupCategory(text);
    return AI_RESPONSES[category] || AI_RESPONSES.generic;
  };

  const storiesSection = document.querySelector(".stories-section");
  const mapSubmissionErrorMessage = (dbMessage = "") =>
    dbMessage.includes("Vec ste poslali prijavu danas")
      ? "Vec ste poslali prijavu danas. Pokusajte ponovo sutra."
      : dbMessage.includes("Dosegli ste maksimalan broj prijava")
        ? "Dosegli ste maksimalan broj prijava za ovu nagradnu igru."
        : `Doslo je do greske pri slanju prijave. (${dbMessage || "Nepoznata greska"})`;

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
      const message = result.message || "Doslo je do greske pri slanju prijave. Pokusajte ponovo.";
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
      if (looksLikeNoBackend || window.location.hostname.includes("collab71.com")) {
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
        const date = formatDateTime(item.approved_at || item.created_at);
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
      errorCard.innerHTML = `<p class="story-card__text">Nije moguce ucitati odobrene prijave${reason}.</p>`;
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
  const aiNextBtn = popup.querySelector("[data-popup13-ai-next]");
  const shareAiBtn = popup.querySelector("[data-popup13-share-ai]");
  const closeBtns = popup.querySelectorAll("[data-popup13-close]");
  const step1Textarea = popup.querySelector(".popup13__textarea");
  const step2Form = popup.querySelector(".popup13__form");
  const aiTextEl = popup.querySelector("[data-popup13-ai-text]");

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
        message: "Molimo vas unesite vase ime i prezime.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.address,
        message: "Molimo vas unesite vasu adresu.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.city,
        message: "Molimo vas unesite vas grad.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.postalCode,
        message: "Molimo vas unesite vas postanski broj.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.phone,
        message: "Molimo vas unesite vas broj telefona.",
        invalid: (value) => !value.trim(),
      },
      {
        field: step2Fields.email,
        message: "Molimo vas unesite vas e-mail.",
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
        await submitApplication(payload);

        const aiReply = getAiReply(payload.message);
        if (aiTextEl) {
          aiTextEl.textContent = aiReply;
          if (shareAiBtn) shareAiBtn.setAttribute("data-ai-text", aiReply);
        }

        loadStories();
        showStep(3);
      } catch (error) {
        const message =
          error && error.message
            ? error.message
            : "Nije moguce povezati se sa serverom. Pokusajte ponovo.";
        window.alert(message);
      }
    });

  aiNextBtn &&
    aiNextBtn.addEventListener("click", () => {
      showStep(4);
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

