const requestForm = document.querySelector(".request-form");
const fieldset = requestForm.querySelector("fieldset");
const formHelp = requestForm.querySelector("#form-help");
const formStatus = requestForm.querySelector(".form-status");
const nameField = requestForm.elements.namedItem("name");
const contactField = requestForm.elements.namedItem("contact");
const objectField = requestForm.elements.namedItem("object");

const whatsappNumber = requestForm.dataset.whatsappNumber.trim();
const hasWhatsApp = /^[1-9]\d{6,14}$/.test(whatsappNumber);

if (hasWhatsApp) {
  requestForm.querySelector(".button-label").textContent = "Открыть WhatsApp";
  formHelp.textContent = "Сообщение будет готово к отправке в чате WhatsApp.";
}

requestForm.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  formStatus.textContent = "";
});

requestForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = nameField.value.trim();
  const contact = contactField.value.trim();
  const object = objectField.value.trim();
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const phoneDigits = contact.replace(/\D/g, "");
  const looksLikePhone = /^\+?[\d ().-]+$/.test(contact) && /^\d{7,15}$/.test(phoneDigits);

  nameField.setCustomValidity(name ? "" : "Укажите имя.");
  contactField.setCustomValidity(
    looksLikeEmail || looksLikePhone ? "" : "Укажите телефон или e-mail.",
  );
  objectField.setCustomValidity(object ? "" : "Опишите объект.");
  if (!requestForm.reportValidity()) return;

  if (!hasWhatsApp) {
    formStatus.textContent = "Поля заполнены. Заявка не отправлена.";
    return;
  }

  const message = [
    "Здравствуйте! Хочу запросить предложение на светильники Belintegra.",
    "",
    `Имя: ${name}`,
    `Контакт: ${contact}`,
    `Описание объекта: ${object}`,
  ].join("\n");

  window.location.assign(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`);
});

fieldset.disabled = false;
