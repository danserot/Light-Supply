const requestForm = document.querySelector(".request-form");
const fieldset = requestForm.querySelector("fieldset");
const formHelp = requestForm.querySelector("#form-help");
const formStatus = requestForm.querySelector(".form-status");
const whatsappFallback = requestForm.querySelector("#whatsapp-fallback");
const nameField = requestForm.elements.namedItem("name");
const companyField = requestForm.elements.namedItem("company");
const emailField = requestForm.elements.namedItem("email");
const objectField = requestForm.elements.namedItem("object");

const whatsappNumber = requestForm.dataset.whatsappNumber.trim();
const hasWhatsApp = /^[1-9]\d{6,14}$/.test(whatsappNumber);
const sheetsEndpoint = requestForm.dataset.sheetsEndpoint.trim();
let submissionId = null;
let saving = false;

if (hasWhatsApp) {
  requestForm.querySelector(".button-label").textContent = "Открыть WhatsApp";
  formHelp.textContent = "Имя, компания и описание объекта добавятся в сообщение WhatsApp. В чате нажмите «Отправить».";
}

requestForm.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  formStatus.textContent = "";
  whatsappFallback.hidden = true;
  submissionId = null;
});

requestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving) return;

  const name = nameField.value.trim();
  const company = companyField.value.trim();
  const email = emailField.value.trim();
  const object = objectField.value.trim();

  nameField.setCustomValidity(name ? "" : "Укажите имя.");
  companyField.setCustomValidity(company ? "" : "Укажите название компании.");
  objectField.setCustomValidity(object ? "" : "Опишите объект.");
  if (!requestForm.reportValidity()) return;

  if (!hasWhatsApp) {
    formStatus.textContent = "Поля заполнены. Заявка не отправлена.";
    return;
  }

  const message = [
    "Здравствуйте! Пишу с сайта Light Supply. Хотелось бы получить предложение по освещению для моего объекта.",
    "",
    `Имя: ${name}`,
    `Компания: ${company}`,
    `Описание объекта: ${object}`,
  ].join("\n");

  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  if (!sheetsEndpoint) {
    window.location.assign(whatsappUrl);
    return;
  }

  submissionId ??= crypto.randomUUID();
  saving = true;
  fieldset.disabled = true;
  whatsappFallback.hidden = true;
  formStatus.textContent = "Сохраняем заявку…";

  try {
    const response = await fetch(sheetsEndpoint, {
      method: "POST",
      body: new URLSearchParams({ submissionId, name, company, email, object }),
      credentials: "omit",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok || (await response.json()).ok !== true) throw new Error("Save failed");
    formStatus.textContent = "Заявка сохранена. Открываем WhatsApp…";
    window.location.assign(whatsappUrl);
  } catch {
    formStatus.textContent = "Не удалось подтвердить запись заявки. Повторите попытку или продолжите в WhatsApp.";
    whatsappFallback.href = whatsappUrl;
    whatsappFallback.hidden = false;
  } finally {
    saving = false;
    fieldset.disabled = false;
  }
});

fieldset.disabled = false;

function initializePhotoCarousel(carousel) {
  const rail = carousel.querySelector(".works-rail");
  const controls = carousel.querySelector(".works-controls");
  const [previous, next] = controls.querySelectorAll("button");
  const status = carousel.querySelector(".works-status");
  const projects = [...rail.children];
  const lastProject = projects.length;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // The end copies keep both neighbouring photos visible on the first and last projects.
  for (const project of [projects[0], projects.at(-1)]) {
    const copy = project.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    if (project === projects[0]) rail.append(copy);
    else rail.prepend(copy);
  }

  const slides = [...rail.children];
  let visibleSlide = null;
  let target = null;
  let settleTimer;
  let paintFrame = 0;

  for (const slide of projects) {
    slide.inert = true;
    slide.setAttribute("aria-hidden", "true");
  }

  function center(element) {
    const bounds = element.getBoundingClientRect();
    return bounds.left + bounds.width / 2;
  }

  function centerSlide(index, behavior = "auto") {
    rail.scrollTo({
      left: rail.scrollLeft + center(slides[index]) - center(rail),
      behavior,
    });
  }

  function nearestSlide() {
    const origin = center(slides[0]);
    const pitch = center(slides[1]) - origin;
    if (pitch === 0) return visibleSlide ?? 1;
    const index = Math.round((center(rail) - origin) / pitch);
    return Math.max(0, Math.min(lastProject + 1, index));
  }

  function showSlide(index) {
    if (visibleSlide === index) return;

    if (visibleSlide !== null) {
      const outgoingSlide = slides[visibleSlide];
      if (outgoingSlide.contains(document.activeElement)) rail.focus({ preventScroll: true });
      outgoingSlide.classList.remove("is-current");
      outgoingSlide.inert = true;
      outgoingSlide.setAttribute("aria-hidden", "true");
    }

    const incomingSlide = slides[index];
    incomingSlide.classList.add("is-current");
    if (index >= 1 && index <= lastProject) {
      incomingSlide.inert = false;
      incomingSlide.removeAttribute("aria-hidden");
    }
    visibleSlide = index;
  }

  function announce(index) {
    const title = slides[index].querySelector("h3").textContent.trim();
    const description = `${index} из ${lastProject}. ${title}`;
    if (status.textContent !== description) status.textContent = description;
  }

  function projectIndex(index) {
    if (index === 0) return lastProject;
    if (index > lastProject) return 1;
    return index;
  }

  function settle() {
    target = null;
    const index = nearestSlide();
    const project = projectIndex(index);
    if (index !== project) centerSlide(project);
    showSlide(project);
    announce(project);
  }

  function scheduleSettle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 120);
  }

  function updateOnScroll() {
    if (!paintFrame) {
      paintFrame = requestAnimationFrame(() => {
        paintFrame = 0;
        showSlide(nearestSlide());
      });
    }
    scheduleSettle();
  }

  function step(direction) {
    const index = target ?? nearestSlide();
    target = Math.max(0, Math.min(lastProject + 1, index + direction));
    centerSlide(target, reducedMotion.matches ? "auto" : "smooth");
    scheduleSettle();
  }

  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  rail.addEventListener("scroll", updateOnScroll, { passive: true });
  rail.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  });
  window.addEventListener("resize", () => {
    target = null;
    const project = projectIndex(visibleSlide);
    centerSlide(project);
    showSlide(project);
    announce(project);
  });

  showSlide(1);
  announce(1);
  carousel.classList.add("is-enhanced");
  centerSlide(1);
  controls.hidden = false;
}

document.querySelectorAll(".works-carousel").forEach(initializePhotoCarousel);

function initializeBrandsCarousel(rail) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const firstLogo = rail.firstElementChild;
  // Repeat enough items to cover the widest viewport at the wrap point.
  const copies = [...rail.children].slice(0, 10).map((logo) => {
    const copy = logo.cloneNode(true);
    copy.classList.add("brand-repeat");
    copy.setAttribute("aria-hidden", "true");
    return copy;
  });
  rail.append(...copies);

  let visible = false;
  let frameId = 0;
  let lastTime = null;
  let position = rail.scrollLeft;
  let lastWritten = rail.scrollLeft;
  let resumeAt = 0;
  let cycleWidth = 0;
  let drag = null;

  function measure() {
    cycleWidth = copies[0].offsetLeft - firstLogo.offsetLeft;
  }

  function animate(now) {
    if (rail.scrollLeft !== lastWritten) {
      position = rail.scrollLeft;
      resumeAt = now + 1400;
    }

    const paused = drag !== null || now < resumeAt || rail.matches(":focus-visible");

    if (!paused && lastTime !== null && cycleWidth > 0) {
      const distance = Math.min(now - lastTime, 50) * 0.018;
      position = (position + distance) % cycleWidth;
      rail.scrollLeft = position;
    }

    lastWritten = rail.scrollLeft;
    lastTime = now;
    frameId = requestAnimationFrame(animate);
  }

  function updateAnimation() {
    if (visible && !reducedMotion.matches) {
      measure();
      if (!frameId) frameId = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(frameId);
      frameId = 0;
      lastTime = null;
    }
  }

  function finishDrag(event) {
    if (event.pointerId !== drag?.pointerId) return;

    drag = null;
    rail.classList.remove("is-dragging");
    if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
    position = rail.scrollLeft;
    lastWritten = position;
    lastTime = null;
    resumeAt = 0;
  }

  rail.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;

    event.preventDefault();
    drag = { pointerId: event.pointerId, x: event.clientX, left: rail.scrollLeft };
    rail.setPointerCapture(event.pointerId);
    rail.classList.add("is-dragging");
  });

  rail.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    if (!(event.buttons & 1)) {
      finishDrag(event);
      return;
    }

    const offset = drag.left + drag.x - event.clientX;
    const canWrap = !reducedMotion.matches && cycleWidth > 0;
    rail.scrollLeft = canWrap ? ((offset % cycleWidth) + cycleWidth) % cycleWidth : offset;
    position = rail.scrollLeft;
    lastWritten = position;
  });

  rail.addEventListener("pointerup", finishDrag);
  rail.addEventListener("pointercancel", finishDrag);
  rail.addEventListener("lostpointercapture", finishDrag);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateAnimation();
  }).observe(rail);
  window.addEventListener("resize", measure);
  reducedMotion.addEventListener("change", updateAnimation);
}

const brandsStrip = document.querySelector(".brands-strip");
if (brandsStrip) initializeBrandsCarousel(brandsStrip);

function initializeCompanyStats(grid) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;

  const formatter = new Intl.NumberFormat("ru-RU");
  const counters = [...grid.querySelectorAll("[data-count]")].map((element) => {
    const end = Number(element.dataset.count);
    return { element, start: Math.floor(end * 0.9), end };
  });
  const duration = 2200;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < 0.2) return;
    observer.disconnect();

    const started = performance.now();
    function tick(now) {
      const progress = reducedMotion.matches ? 1 : Math.min((now - started) / duration, 1);
      const eased = 1 - (1 - progress) ** 2;
      for (const { element, start, end } of counters) {
        element.textContent = formatter.format(Math.floor(start + (end - start) * eased));
      }
      if (progress < 1) requestAnimationFrame(tick);
    }
    tick(started);
  }, { threshold: 0.2 });
  observer.observe(grid);
}

const companyStats = document.querySelector(".company-stats-grid");
if (companyStats) initializeCompanyStats(companyStats);
