
/* Light Learn survey
 * Sends survey responses to the Google Apps Script backend.
 */

const SURVEY_BACKEND_URL = "https://script.google.com/macros/s/AKfycbxvMdliRy6RHa4vgntJ-W-dpZA_fDqndQpLtdg7sEhXnOSbdNx8qmi8Z2mq0NeH1aEQeA/exec";

class SurveySubmissionError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "SurveySubmissionError";
    this.code = code;
  }
}

function mountSurvey() {
  const form = document.getElementById("lightlearn-survey");
  if (!form) return;

  let currentStep = 1;
  let reviewing = false;
  let isSubmitting = false;

  const submissionId = window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const stepOne = form.querySelector('[data-step="1"]');
  const stepTwo = form.querySelector('[data-step="2"]');
  const review = document.getElementById("survey-review");
  const back = document.getElementById("survey-back");
  const next = document.getElementById("survey-next");
  const alert = document.getElementById("survey-alert");

  const successScreen = document.getElementById("survey-success");
  const progress = document.querySelector(".survey-progress");
  const surveyHeader = document.querySelector(".survey-header");

  function setModalCloseBehavior() {
    document.querySelectorAll(".modal-close").forEach(button => {
      button.onclick = () => {
        const modal = document.getElementById("survey-modal");

        if (modal?.close) modal.close();
        else modal?.removeAttribute("open");

        document.body.classList.remove("modal-open");
      };
    });
  }

  setModalCloseBehavior();

  function showOtherFields() {
    form.querySelectorAll(".other-choice input").forEach(input => {
      input.addEventListener("change", () => {
        const fieldName = input.name;

        const container = form.querySelector(
          `.other-field[data-for="${fieldName}"]`
        );

        if (!container) return;

        const selected = [
          ...form.querySelectorAll(`input[name="${fieldName}"]:checked`)
        ].some(option => option.value === "Other");

        container.hidden = !selected;

        if (!selected) {
          container.querySelector("input").value = "";
        }
      });
    });
  }

  showOtherFields();

  function clearError(field) {
    const wrapper = field.closest(".survey-field");

    wrapper?.classList.remove("invalid");

    wrapper?.querySelector(".field-error")?.replaceChildren(
      document.createTextNode("")
    );
  }

  form.querySelectorAll("input, select").forEach(field => {
    field.addEventListener("input", () => clearError(field));
    field.addEventListener("change", () => clearError(field));
  });

  function setError(key, message) {
    const wrapper = form.querySelector(
      `[data-error-for="${key}"]`
    );

    if (!wrapper) return;

    wrapper.classList.add("invalid");

    const error = wrapper.querySelector(".field-error");

    if (error) error.textContent = message;
  }

  function validateStepOne() {
    let valid = true;

    const email = document.getElementById("survey-email");

    email.closest(".survey-field")?.classList.remove("invalid");

    email.closest(".survey-field")
      ?.querySelector(".field-error")
      ?.replaceChildren();

    if (!email.value.trim()) {
      setError("email", "Please enter your email address.");
      valid = false;
    } else if (!email.validity.valid) {
      setError("email", "Please enter a valid email address.");
      valid = false;
    }

    const courses = [
      ...form.querySelectorAll('input[name="courses"]:checked')
    ];

    if (courses.length < 2) {
      setError("courses", "Please select at least two courses.");
      valid = false;
    }

    const language = form.querySelector(
      'input[name="language"]:checked'
    );

    if (!language) {
      setError("language", "Please choose a preferred language.");
      valid = false;
    }

    if (!valid) {
      form.querySelector(".invalid input, .invalid select")?.focus();
    }

    return valid;
  }

  function updateStep() {
    stepOne.hidden = currentStep !== 1;
    stepTwo.hidden = currentStep !== 2;
    review.hidden = !reviewing;

    document.getElementById("survey-step-label").textContent =
      `Step ${currentStep} of 2${reviewing ? " — Review" : ""}`;

    document.getElementById("survey-progress-title").textContent =
      currentStep === 1
        ? "Tech Course Interests"
        : "Background and Demographic Information";

    document.getElementById("survey-progress-bar").style.width =
      reviewing ? "100%" : `${currentStep * 50}%`;

    back.hidden = currentStep === 1 && !reviewing;

    next.textContent = reviewing
      ? "Submit Survey"
      : (currentStep === 2 ? "Review Answers" : "Next");

    alert.hidden = true;

    if (reviewing) renderReview();

    form.closest(".survey-dialog, .standalone-survey")
      ?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function checkedValues(name) {
    return [
      ...form.querySelectorAll(`input[name="${name}"]:checked`)
    ].map(input => input.value);
  }

  function getPayload() {
    return {
      submissionId,
      submittedAt: new Date().toISOString(),
      email: form.elements.email.value.trim().toLowerCase(),

      courses: checkedValues("courses"),
      coursesOther: form.elements.coursesOther.value.trim(),

      learningStyle: checkedValues("learningStyles"),
      learningStyleOther: form.elements.learningStyleOther.value.trim(),

      weeklyTime:
        form.querySelector('input[name="weeklyTime"]:checked')?.value || "",

      preferredLanguage:
        form.querySelector('input[name="language"]:checked')?.value || "",

      preferredLanguageOther: form.elements.languageOther.value.trim(),

      challenges: checkedValues("challenges"),
      challengeOther: form.elements.challengeOther.value.trim(),

      fieldOfStudy: form.elements.fieldOfStudy.value,

      perceivedHelpfulness:
        form.querySelector('input[name="helpfulness"]:checked')?.value || "",

      platforms: checkedValues("platforms"),
      platformOther: form.elements.platformOther.value.trim(),

      nationality: form.elements.nationality.value,

      gender:
        form.querySelector('input[name="gender"]:checked')?.value || ""
    };
  }

  function renderReview() {
    const p = getPayload();

    const rows = [
      [
        "Email",
        p.email
      ],
      [
        "Technology courses",
        p.courses.join(", ") +
          (p.courses.includes("Other") ? ` — ${p.coursesOther}` : "")
      ],
      [
        "Learning style",
        p.learningStyle.join(", ") +
          (p.learningStyle.includes("Other") ? ` — ${p.learningStyleOther}` : "")
      ],
      [
        "Weekly course time",
        p.weeklyTime
      ],
      [
        "Preferred language",
        p.preferredLanguage +
          (p.preferredLanguage === "Other"
            ? ` — ${p.preferredLanguageOther}`
            : "")
      ],
      [
        "Challenges",
        p.challenges.join(", ") +
          (p.challenges.includes("Other") ? ` — ${p.challengeOther}` : "")
      ],
      [
        "Field of Study or Profession",
        p.fieldOfStudy
      ],
      [
        "Helpfulness of online study",
        p.perceivedHelpfulness
      ],
      [
        "Previously used platforms",
        p.platforms.join(", ") +
          (p.platforms.includes("Other") ? ` — ${p.platformOther}` : "")
      ],
      [
        "Nationality",
        p.nationality
      ],
      [
        "Gender",
        p.gender
      ]
    ];

    document.getElementById("review-content").innerHTML =
      rows.map(([label, value]) =>
        `<div class="review-row">
          <strong>${escapeHtml(label)}</strong>
          <span>${escapeHtml(value || "Not answered")}</span>
        </div>`
      ).join("");
  }

  function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
  }

  back.addEventListener("click", () => {
    if (reviewing) {
      reviewing = false;
      currentStep = 2;
    } else if (currentStep === 2) {
      currentStep = 1;
    }

    updateStep();
  });

  next.addEventListener("click", async () => {
    if (currentStep === 1) {
      if (!validateStepOne()) return;

      currentStep = 2;
      updateStep();
      return;
    }

    if (!reviewing) {
      reviewing = true;
      updateStep();
      return;
    }

    if (!SURVEY_BACKEND_URL) {
      alert.hidden = false;
      alert.textContent =
        "Submission is not available yet. A secure backend endpoint must be configured before responses can be stored.";
      return;
    }

    if (isSubmitting) return;

    isSubmitting = true;
    next.disabled = true;
    next.textContent = "Submitting…";
    alert.hidden = true;

    let timeoutId;

    try {
      const controller = new AbortController();

      timeoutId = window.setTimeout(
        () => controller.abort(),
        30000
      );

      const response = await fetch(SURVEY_BACKEND_URL, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(getPayload()),
        redirect: "follow",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`Submission failed (${response.status})`);
      }

      const json = await response.json();

      if (json?.success !== true) {
        if (json?.code === "EMAIL_ALREADY_SUBMITTED") {
          throw new SurveySubmissionError(
            "This email address has already submitted a response. Each person can submit only once.",
            "EMAIL_ALREADY_SUBMITTED"
          );
        }

        throw new SurveySubmissionError(
          json?.error ||
            "The spreadsheet server did not confirm the submission.",
          json?.code || "SUBMISSION_FAILED"
        );
      }

      if (
        !json.submissionId ||
        json.submissionId !== submissionId
      ) {
        throw new SurveySubmissionError(
          "The server response did not match this submission.",
          "INVALID_CONFIRMATION"
        );
      }

      // Show the thank-you screen only after confirmed backend success.
      form.hidden = true;

      if (progress) progress.hidden = true;
      if (surveyHeader) surveyHeader.hidden = true;

      if (successScreen) {
        successScreen.hidden = false;
      }

      document.querySelector(".survey-actions")
        ?.setAttribute("hidden", "");

      form.closest(".survey-dialog, .standalone-survey")
        ?.scrollTo({ top: 0, behavior: "smooth" });

    } catch (error) {
      alert.hidden = false;

      if (error?.code === "EMAIL_ALREADY_SUBMITTED") {
        alert.textContent =
          "This email address has already submitted a response. Each person can submit only once.";

      } else if (error?.name === "AbortError") {
        alert.textContent =
          "We couldn't confirm the submission because the server took too long to respond. Your answers are preserved; please try again.";

      } else if (error instanceof TypeError) {
        alert.textContent =
          "We couldn't confirm the spreadsheet submission because the browser could not read Google's response. Your answers are preserved; please try again. If this continues, the site needs a same-origin backend proxy for reliable CORS handling.";

      } else {
        alert.textContent =
          `We couldn't confirm your submission. ${error.message} Your answers are preserved, so you can try again.`;
      }

      next.disabled = false;
      next.textContent = "Submit Survey";

    } finally {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }

      isSubmitting = false;
    }
  });

  updateStep();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountSurvey);
} else {
  mountSurvey();
}
